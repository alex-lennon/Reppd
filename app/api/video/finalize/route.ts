import { NextResponse } from "next/server";
import { mobileUser } from "@/lib/mobile-auth";
import { adminClient } from "@/lib/supabase/admin";
import { summariseTranscript } from "@/lib/ai-summary";
import { accountClient } from "@/lib/supabase/server";
import { recordAuditEvent } from "@/lib/audit";
import { sendCallSummaryEmail } from "@/lib/booking-email";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  try {
    let user = await mobileUser(request);
    if (!user) {
      const client = await accountClient();
      const { data } = await client.auth.getUser();
      user = data.user;
    }
    if (!user) return json({ error: "Sign in again to save your meeting notes." }, 401);
    const input = await request.json().catch(() => null);
    if (!input || typeof input !== "object") return json({ error: "The meeting notes could not be prepared." }, 400);
    const { bookingId, transcript, transcriptUnavailable } = input as { bookingId?: unknown; transcript?: unknown; transcriptUnavailable?: unknown };
    if (typeof bookingId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId)
      || (typeof transcript !== "string" && transcriptUnavailable !== true)
      || (typeof transcript === "string" && transcript.length > 200_000)) return json({ error: "The meeting notes could not be prepared." }, 400);

    const db = adminClient();
    const { data: booking, error } = await db.from("bookings")
      .select("id,status,payment_status,athlete_id,runner_id,athlete_name,runner_name,title,athlete_transcription_consent,runner_transcription_consent,summary_status")
      .eq("id", bookingId).maybeSingle();
    if (error) return json({ error: "Meeting notes are temporarily unavailable." }, 503);
    if (!booking || ![booking.athlete_id, booking.runner_id].includes(user.id)) return json({ error: "This session is unavailable for your account." }, 404);
    if (booking.status !== "confirmed" || booking.payment_status !== "paid" || booking.athlete_transcription_consent !== true || booking.runner_transcription_consent !== true)
      return json({ error: "Both participants must agree before meeting notes can be created." }, 403);
    if (booking.summary_status === "ready") return json({ ready: true });
    if (transcriptUnavailable === true || typeof transcript !== "string" || transcript.trim().length < 20) {
      console.warn("[video-finalize] transcript unavailable; AI notes skipped");
      if (booking.summary_status === "processing") return json({ processing: true });
      const { error: unavailableError } = await db.from("bookings").update({ summary_status: "failed" })
        .eq("id", bookingId).in("summary_status", ["not_started", "failed"]);
      if (unavailableError) return json({ error: "Meeting notes are temporarily unavailable." }, 503);
      return json({ error: "A call transcript was not available to create notes." }, 422);
    }
    const { data: claimed, error: claimError } = await db.from("bookings").update({ summary_status: "processing" })
      .eq("id", bookingId).in("summary_status", ["not_started", "failed"]).select("id").maybeSingle();
    if (claimError) return json({ error: "Meeting notes are temporarily unavailable." }, 503);
    if (!claimed) return json({ processing: true });

    try {
      const notes = await summariseTranscript(transcript.trim());
      const { error: saveError } = await db.from("bookings").update({ summary_notes: notes, summary_status: "ready", summary_generated_at: new Date().toISOString(), summary_transcript: null }).eq("id", bookingId);
      if (saveError) throw new Error("Could not save AI notes.");
      try {
        const recipients = await Promise.all([
          db.auth.admin.getUserById(booking.runner_id),
          db.auth.admin.getUserById(booking.athlete_id),
        ]);
        const emailTargets = [
          { email: recipients[0].data.user?.email, name: booking.runner_name || "there", isAthlete: false },
          { email: recipients[1].data.user?.email, name: booking.athlete_name || "there", isAthlete: true },
        ];
        await Promise.allSettled(
          emailTargets
            .filter((target): target is { email: string; name: string; isAthlete: boolean } => Boolean(target.email))
            .map((target) => sendCallSummaryEmail({
              to: target.email,
              recipientName: target.name,
              runnerName: booking.runner_name || "the runner",
              athleteName: booking.athlete_name || "your REPPD athlete",
              recipientIsAthlete: target.isAthlete,
              title: booking.title || "your REPPD session",
              summary: notes,
            })),
        );
      } catch {
        // Keep saved notes available in REPPD if recipient lookup is unavailable.
      }
      try { await recordAuditEvent({ eventType: "summary_ready", actorId: user.id, bookingId }); } catch { /* Notes remain available if audit logging is temporarily unavailable. */ }
      return json({ ready: true });
    } catch (cause) {
      console.error("[video-finalize] AI notes generation or save failed", cause instanceof Error ? cause.message : "Unknown error");
      await db.from("bookings").update({ summary_status: "failed", summary_transcript: null }).eq("id", bookingId);
      return json({ error: "The AI notes could not be created. You can try again later." }, 503);
    }
  } catch {
    return json({ error: "Meeting notes are temporarily unavailable." }, 503);
  }
}
