import { NextResponse } from "next/server";
import { mobileUser } from "@/lib/mobile-auth";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "Session not found." }, 404);
  try {
    const user = await mobileUser(request);
    if (!user) return json({ error: "Sign in again to join your call." }, 401);
    const input = await request.json().catch(() => null);
    if (!input || typeof input !== "object" || typeof (input as { consent?: unknown }).consent !== "boolean") return json({ error: "Choose whether to enable AI notes." }, 400);

    const db = adminClient();
    const { data: booking, error } = await db.from("bookings")
      .select("id,status,payment_status,athlete_id,runner_id,athlete_transcription_consent,runner_transcription_consent")
      .eq("id", id).maybeSingle();
    if (error) return json({ error: "Your session could not be loaded." }, 503);
    if (!booking || ![booking.athlete_id, booking.runner_id].includes(user.id)) return json({ error: "This session is unavailable for your account." }, 404);
    if (booking.status !== "confirmed" || booking.payment_status !== "paid") return json({ error: "AI notes are available for confirmed, paid sessions." }, 409);

    const column = booking.athlete_id === user.id ? "athlete_transcription_consent" : "runner_transcription_consent";
    const { error: updateError } = await db.from("bookings").update({ [column]: (input as { consent: boolean }).consent }).eq("id", id);
    if (updateError) return json({ error: "Your choice could not be saved. Please try again." }, 503);
    const athlete = booking.athlete_id === user.id ? (input as { consent: boolean }).consent : booking.athlete_transcription_consent;
    const runner = booking.runner_id === user.id ? (input as { consent: boolean }).consent : booking.runner_transcription_consent;
    return json({ bothConsented: athlete === true && runner === true });
  } catch {
    return json({ error: "Your choice could not be saved. Please try again." }, 503);
  }
}
