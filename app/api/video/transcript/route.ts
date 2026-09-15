import { requireAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const { client, user } = await requireAccount();
  const body = (await request.json()) as { bookingId?: string; text?: string };
  if (!body.bookingId || !body.text || body.text.length > 2000) return new Response("Invalid transcript segment", { status: 400 });
  const { data: booking } = await client.from("bookings").select("id,summary_transcript,status,athlete_id,runner_id").eq("id", body.bookingId).maybeSingle();
  if (!booking || booking.status !== "confirmed" || ![booking.athlete_id, booking.runner_id].includes(user.id)) return new Response("Not found", { status: 404 });
  const next = `${booking.summary_transcript || ""}${body.text.trim()}\n`.slice(-100000);
  await adminClient().from("bookings").update({ summary_transcript: next, summary_status: "processing" }).eq("id", booking.id);
  return Response.json({ received: true });
}
