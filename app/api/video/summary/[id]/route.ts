import { NextResponse } from "next/server";
import { accountClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { mobileUser } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return json({ error: "Session not found." }, 404);
  try {
    let user = await mobileUser(request);
    if (!user) {
      const client = await accountClient();
      const { data } = await client.auth.getUser();
      user = data.user;
    }
    if (!user) return json({ error: "Sign in again to view your call summary." }, 401);

    const db = adminClient();
    const { data: booking, error } = await db.from("bookings")
      .select("id,title,starts_at,ends_at,athlete_id,runner_id,athlete_name,runner_name,athlete_transcription_consent,runner_transcription_consent,summary_notes,summary_status")
      .eq("id", id).maybeSingle();
    if (error) return json({ error: "Your call summary is temporarily unavailable." }, 503);
    if (!booking || ![booking.athlete_id, booking.runner_id].includes(user.id)) return json({ error: "This session is unavailable for your account." }, 404);

    const { data: athlete } = await db.from("athlete_profiles").select("slug").eq("athlete_id", booking.athlete_id).maybeSingle();
    return json({
      id: booking.id,
      title: booking.title || "REPPD session",
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
      athleteId: booking.athlete_id,
      athleteSlug: athlete?.slug || null,
      athleteName: booking.athlete_name || "your athlete",
      runnerName: booking.runner_name || "Runner",
      isRunner: booking.runner_id === user.id,
      bothConsented: booking.athlete_transcription_consent === true && booking.runner_transcription_consent === true,
      summary: booking.summary_notes,
      summaryStatus: booking.summary_status,
    });
  } catch {
    return json({ error: "Your call summary is temporarily unavailable." }, 503);
  }
}
