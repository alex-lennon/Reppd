import { NextResponse } from "next/server";
import { accountClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const client = await accountClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in again to continue." }, { status: 401 });
    const bookingId = new URL(request.url).searchParams.get("bookingId");
    if (!bookingId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId)) {
      return NextResponse.json({ error: "Your session could not be loaded." }, { status: 400 });
    }
    const { data: booking, error } = await adminClient().from("bookings")
      .select("athlete_id,runner_id,athlete_transcription_consent,runner_transcription_consent")
      .eq("id", bookingId).maybeSingle();
    if (error) return NextResponse.json({ error: "Your session could not be loaded." }, { status: 503 });
    if (!booking || ![booking.athlete_id, booking.runner_id].includes(user.id)) {
      return NextResponse.json({ error: "This session is unavailable." }, { status: 404 });
    }
    return NextResponse.json({ bothConsented: booking.athlete_transcription_consent === true && booking.runner_transcription_consent === true }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Your session could not be loaded." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const client = await accountClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in again to continue." }, { status: 401 });
    const input = await request.json().catch(() => null);
    if (!input || typeof input !== "object" || typeof (input as { bookingId?: unknown }).bookingId !== "string"
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test((input as { bookingId: string }).bookingId)
      || typeof (input as { consent?: unknown }).consent !== "boolean") return NextResponse.json({ error: "Your choice is invalid." }, { status: 400 });
    const bookingId = (input as { bookingId: string }).bookingId;
    const consent = (input as { consent: boolean }).consent;
    const db = adminClient();
    const { data: booking, error } = await db.from("bookings").select("id,status,payment_status,athlete_id,runner_id")
      .eq("id", bookingId).maybeSingle();
    if (error) return NextResponse.json({ error: "Your session could not be loaded." }, { status: 503 });
    if (!booking || ![booking.athlete_id, booking.runner_id].includes(user.id)) return NextResponse.json({ error: "This session is unavailable." }, { status: 404 });
    if (booking.status !== "confirmed") return NextResponse.json({ error: "Only confirmed sessions can be joined." }, { status: 409 });
    if (consent && booking.payment_status !== "paid") return NextResponse.json({ error: "AI notes are only available for confirmed, paid sessions." }, { status: 409 });
    const column = booking.athlete_id === user.id ? "athlete_transcription_consent" : "runner_transcription_consent";
    const { error: updateError } = await db.from("bookings").update({ [column]: consent }).eq("id", bookingId);
    if (updateError) return NextResponse.json({ error: "Your choice could not be saved." }, { status: 503 });
    return NextResponse.json({ saved: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Your choice could not be saved." }, { status: 503 });
  }
}
