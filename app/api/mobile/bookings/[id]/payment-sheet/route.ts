import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { mobileUser } from "@/lib/mobile-auth";
import { platformFee, stripeClient, stripeCurrency } from "@/lib/stripe";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await mobileUser(request);
  if (!user) return json({ error: "Sign in again to continue." }, 401);
  const { id } = await context.params;
  const db = adminClient();
  const { data: booking, error } = await db
    .from("bookings")
    .select("id,runner_id,athlete_id,title,price_pence,starts_at,status,payment_status,stripe_checkout_session_id,stripe_payment_intent_id")
    .eq("id", id)
    .eq("runner_id", user.id)
    .maybeSingle();
  if (error || !booking) return json({ error: "Reservation not found." }, 404);
  if (booking.payment_status === "paid") return json({ error: "This reservation is already paid." }, 409);
  if (booking.status !== "confirmed" || Date.parse(booking.starts_at) <= Date.now())
    return json({ error: "This reservation can no longer be paid." }, 409);
  if (!["unpaid", "failed"].includes(booking.payment_status))
    return json({ error: "This reservation cannot accept payment right now." }, 409);

  const stripe = stripeClient();
  if (booking.stripe_checkout_session_id) {
    try {
      const checkout = await stripe.checkout.sessions.retrieve(booking.stripe_checkout_session_id);
      if (checkout.status === "open")
        return json({ error: "A secure payment is already open. Finish it on the REPPD website first." }, 409);
      if (checkout.status === "complete")
        return json({ error: "Payment is processing. Refresh your bookings in a moment." }, 409);
      if (checkout.status === "expired") {
        await db.from("booking_payment_attempts").update({ state: "expired", updated_at: new Date().toISOString() })
          .eq("stripe_checkout_session_id", checkout.id).in("state", ["creating", "open"]);
      }
    } catch {
      return json({ error: "Could not verify the existing payment attempt." }, 503);
    }
  }

  const { data: connected, error: connectedError } = await db
    .from("stripe_connected_accounts")
    .select("stripe_account_id,transfers_status")
    .eq("athlete_id", booking.athlete_id)
    .maybeSingle();
  if (connectedError || !connected)
    return json({ error: "This athlete is not ready to receive payments yet." }, 409);
  const account = await stripe.v2.core.accounts.retrieve(connected.stripe_account_id, { include: ["configuration.recipient"] });
  const transferStatus = account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
  if (transferStatus !== "active")
    return json({ error: "This athlete is not ready to receive payments yet." }, 409);

  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  if (!publishableKey) return json({ error: "Native payments are not configured yet." }, 503);

  const { data: claimData, error: claimError } = await db.rpc("claim_booking_payment_attempt", {
    p_booking: booking.id,
    p_actor: user.id,
    p_channel: "native",
  }).single();
  const claim = claimData as { claimed: boolean; attempt_id: string | null; state: string; checkout_session_id: string | null; payment_intent_id: string | null; attempt_expires_at: string | null } | null;
  if (claimError || !claim?.claimed || !claim.attempt_id)
    return json({ error: "Another payment attempt is active for this reservation." }, 409);

  const amount = booking.price_pence;
  const fee = platformFee(amount);
  if (!claim.payment_intent_id) {
    const { data: prepared, error: prepareError } = await db.rpc("prepare_native_payment_attempt", {
      p_attempt: claim.attempt_id,
      p_amount: amount,
      p_fee: fee,
      p_destination: connected.stripe_account_id,
      p_product: booking.title,
      p_currency: stripeCurrency(),
    });
    if (prepareError || prepared !== true)
      return json({ error: "This payment attempt expired. Refresh your reservations and try again." }, 409);
  }
  let intent;
  try {
    intent = claim.payment_intent_id
      ? await stripe.paymentIntents.retrieve(claim.payment_intent_id)
      : await stripe.paymentIntents.create({
          amount,
          currency: stripeCurrency(),
          application_fee_amount: fee,
          transfer_data: { destination: connected.stripe_account_id },
          description: booking.title,
          metadata: { booking_id: booking.id, payment_attempt_id: claim.attempt_id },
        }, { idempotencyKey: `booking-payment-attempt-${claim.attempt_id}` });
  } catch {
    return json({ error: "Stripe could not prepare this payment. Please try again." }, 502);
  }
  if (!intent.client_secret || !["requires_payment_method", "requires_confirmation", "requires_action"].includes(intent.status))
    return json({ error: "This payment attempt needs support before it can continue." }, 409);

  const { data: attached, error: attachError } = await db.rpc("attach_native_payment_intent", {
    p_attempt: claim.attempt_id,
    p_intent: intent.id,
    p_fee: fee,
  });
  if (attachError || attached !== true) {
    // The expiry worker may have taken ownership while Stripe was creating the
    // intent. Never return a client secret unless the database accepted it.
    try {
      const latest = await stripe.paymentIntents.retrieve(intent.id);
      if (["requires_payment_method", "requires_confirmation", "requires_action"].includes(latest.status))
        await stripe.paymentIntents.cancel(latest.id);
    } catch {}
    return json({ error: "This payment attempt expired. Refresh your reservations and try again." }, 409);
  }
  return json({
    paymentIntentClientSecret: intent.client_secret,
    publishableKey,
    amountPence: amount,
    currency: stripeCurrency(),
  });
}
