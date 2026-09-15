import { requireAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import { summariseTranscript } from "@/lib/ai-summary";

export async function POST(request: Request) {
  const { client, user } = await requireAccount();
  const body = (await request.json()) as { bookingId?: string };
  if (!body.bookingId) return new Response("Invalid booking", { status: 400 });
  const { data: booking } = await client.from("bookings").select("id,summary_transcript,status,summary_notes,athlete_id,runner_id").eq("id", body.bookingId).maybeSingle();
  if (!booking || booking.status !== "confirmed" || ![booking.athlete_id, booking.runner_id].includes(user.id)) return new Response("Not found", { status: 404 });
  if (booking.summary_notes || !booking.summary_transcript?.trim()) return Response.json({ ready: Boolean(booking.summary_notes) });
  const notes = await summariseTranscript(booking.summary_transcript);
  await adminClient().from("bookings").update({ summary_notes: notes, summary_status: "ready", summary_generated_at: new Date().toISOString(), summary_transcript: null }).eq("id", booking.id);
  return Response.json({ ready: true });
}
