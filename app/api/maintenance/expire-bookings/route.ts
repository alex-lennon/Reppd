import { adminClient } from "@/lib/supabase/admin";
import { stripeClient } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return new Response("Unauthorized", { status: 401 });
  const db = adminClient();
  const { data: bookings, error } = await db
    .from("bookings")
    .select("id,payment_status,stripe_payment_intent_id")
    .eq("status", "requested")
    .lt("athlete_response_deadline", new Date().toISOString())
    .limit(100);
  if (error) return Response.json({ error: "Could not load bookings." }, { status: 500 });
  let expired = 0;
  for (const booking of bookings || []) {
    if (booking.payment_status === "paid" && booking.stripe_payment_intent_id) {
      try {
        await stripeClient().refunds.create({
          payment_intent: booking.stripe_payment_intent_id,
          reverse_transfer: true,
          refund_application_fee: true,
          metadata: { booking_id: booking.id, reason: "athlete_response_timeout" },
        });
      } catch {
        continue;
      }
      await db.from("bookings").update({ payment_status: "refunded" }).eq("id", booking.id);
    }
    const { error: updateError } = await db
      .from("bookings")
      .update({ status: "cancelled" })
      .eq("id", booking.id)
      .eq("status", "requested");
    if (!updateError) expired++;
  }
  return Response.json({ expired });
}
