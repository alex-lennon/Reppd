import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { mobileUser } from "@/lib/mobile-auth";
import { platformFee, stripeClient, stripeCurrency } from "@/lib/stripe";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const problem = (code: string, error: string, status: number) => json({ code, error }, status);

function providerProblem(cause: unknown) {
  const failure = cause as { type?: string; code?: string } | null;
  const message = cause instanceof Error ? cause.message.toLowerCase() : "";
  if (failure?.type === "StripePermissionError" && failure?.code === "forbidden" && message.includes("account"))
    return problem("athlete_payment_setup", "This athlete’s live payout setup is not complete yet. Please try again later.", 409);
  if (failure?.type === "StripeAuthenticationError" || failure?.type === "StripePermissionError")
    return problem("payment_configuration", "The payment service is not configured correctly. Contact REPPD support.", 503);
  if (message.includes("test account created with a testmode key"))
    return problem("athlete_payment_setup", "This athlete’s live payout setup is not complete yet. Please try again later.", 409);
  if (failure?.code === "resource_missing")
    return problem("payment_configuration", "The payment account or attempt is unavailable in this payment environment. Contact REPPD support.", 503);
  return problem("payment_unavailable", "The secure payment service could not be reached. Please try again later.", 502);
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    return await preparePaymentSheet(request, context);
  } catch {
    // Do not expose provider diagnostics, database details, or secrets to clients.
    return problem("payment_unavailable", "Payment could not be prepared. Please try again later.", 503);
  }
}

async function preparePaymentSheet(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
    return problem("booking_not_found", "This reservation could not be identified.", 400);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || !(process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY))
    return problem("payment_configuration", "Booking payments are not configured on this server yet.", 503);
  const user = await mobileUser(request);
  if (!user) return problem("authentication_required", "Sign in again to continue.", 401);
  const db = adminClient();
  const { data: booking, error } = await db
    .from("bookings")
    .select("id,runner_id,athlete_id,title,price_pence,starts_at,status,payment_status,stripe_checkout_session_id,stripe_payment_intent_id")
    .eq("id", id)
    .eq("runner_id", user.id)
    .maybeSingle();
  if (error) return problem("database_unavailable", "Your reservation could not be checked. Please try again later.", 503);
  if (!booking) return problem("booking_not_found", "Reservation not found in your account.", 404);
  if (booking.payment_status === "paid") return problem("already_paid", "This reservation is already paid. Refresh its status.", 409);
  if (booking.status !== "confirmed" || !(Date.parse(booking.starts_at) > Date.now()))
    return problem("booking_inactive", "This reservation can no longer be paid. Return to your bookings.", 409);
  if (booking.payment_status === "not_required" && booking.price_pence === 0)\n    return json({ free: true, amountPence: 0, currency: "gbp" });\n  if (booking.price_pence <= 0)\n    return problem("booking_inactive", "No payment is due for this reservation.", 409);\n  if (!["unpaid", "failed"].includes(booking.payment_status))
    return problem("booking_inactive", "This reservation cannot accept another payment. Refresh its status.", 409);

  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim();
  if (!publishableKey || !/^pk_(test|live)_\w+$/.test(publishableKey) || !process.env.STRIPE_SECRET_KEY)
    return problem("payment_configuration", "Native payments are not configured on this server yet.", 503);
  if (publishableKey.startsWith("pk_test_") !== /^(?:sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY))
    return problem("payment_configuration", "The payment service keys use different payment environments. Contact REPPD support.", 503);
  let stripe;
  let fee;
  const amount = booking.price_pence;
  try {
    stripe = stripeClient();
    fee = platformFee(amount);
    if (!Number.isInteger(amount) || amount <= 0) throw new Error("Invalid booking amount");
  } catch {
    return problem("payment_configuration", "Native payment pricing is not configured correctly. Contact REPPD support.", 503);
  }
  if (booking.stripe_checkout_session_id) {
    try {
      const checkout = await stripe.checkout.sessions.retrieve(booking.stripe_checkout_session_id);
      if (checkout.status === "open")
        return problem("payment_attempt_active", "A secure payment is already open on the REPPD website. Complete that payment before opening another.", 409);
      if (checkout.status === "complete")
        return problem("payment_processing", "Payment is processing. Refresh your bookings in a moment.", 409);
      if (checkout.status === "expired") {
        const { error: expiryError } = await db.from("booking_payment_attempts").update({ state: "expired", updated_at: new Date().toISOString() })
          .eq("stripe_checkout_session_id", checkout.id).in("state", ["creating", "open"]);
        if (expiryError) return problem("database_unavailable", "The previous payment attempt could not be refreshed. Please try again later.", 503);
      }
    } catch (cause) {
      return providerProblem(cause);
    }
  }

  const { data: connected, error: connectedError } = await db
    .from("stripe_connected_accounts")
    .select("stripe_account_id,transfers_status")
    .eq("athlete_id", booking.athlete_id)
    .maybeSingle();
  if (connectedError)
    return problem("database_unavailable", "The athlete’s payment setup could not be checked. Please try again later.", 503);
  if (!connected?.stripe_account_id)
    return problem("athlete_payment_setup", "This athlete’s payment setup is not complete yet. Please try again later.", 409);
  try {
    const account = await stripe.v2.core.accounts.retrieve(connected.stripe_account_id, { include: ["configuration.recipient"] });
    const transferStatus = account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
    if (transferStatus !== "active")
      return problem("athlete_payment_setup", "This athlete’s payment setup is not complete yet. Please try again later.", 409);
  } catch (cause) {
    return providerProblem(cause);
  }

  const { data: claimData, error: claimError } = await db.rpc("claim_booking_payment_attempt", {
    p_booking: booking.id,
    p_actor: user.id,
    p_channel: "native",
  }).single();
  const claim = claimData as { claimed: boolean; attempt_id: string | null; state: string; checkout_session_id: string | null; payment_intent_id: string | null; attempt_expires_at: string | null } | null;
  if (claimError)
    return problem(claimError.code === "PGRST202" ? "payment_configuration" : "database_unavailable",
      "Booking payment attempts could not be prepared on this server. Please try again later or contact REPPD support.", 503);
  if (claim?.state === "processing" || claim?.state === "succeeded")
    return problem("payment_processing", "Payment is processing. Refresh your booking status before paying again.", 409);
  if (!claim?.attempt_id || (claim.attempt_expires_at && !(Date.parse(claim.attempt_expires_at) > Date.now())))
    return problem("attempt_expired", "This reservation’s payment window has ended. Return to your bookings and choose a new session.", 409);
  if (!claim.claimed)
    return problem("payment_attempt_active", "Another payment attempt is being checked for this reservation. Refresh its status before trying again.", 409);
  if (!claim.payment_intent_id) {
    const { data: prepared, error: prepareError } = await db.rpc("prepare_native_payment_attempt", {
      p_attempt: claim.attempt_id,
      p_amount: amount,
      p_fee: fee,
      p_destination: connected.stripe_account_id,
      p_product: booking.title,
      p_currency: stripeCurrency(),
    });
    if (prepareError)
      return problem("database_unavailable", "The payment attempt could not be prepared. Please try again later.", 503);
    if (prepared !== true)
      return problem("attempt_expired", "This payment window is no longer available. Return to your bookings.", 409);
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
  } catch (cause) {
    return providerProblem(cause);
  }
  if (["processing", "succeeded", "requires_capture"].includes(intent.status))
    return problem("payment_processing", "Payment is processing. Refresh your booking status before paying again.", 409);
  if (intent.status === "canceled")
    return problem("attempt_expired", "This payment attempt was cancelled. Return to your bookings.", 409);
  if (!intent.client_secret || !["requires_payment_method", "requires_confirmation", "requires_action"].includes(intent.status))
    return problem("payment_unavailable", "This payment attempt needs REPPD support before it can continue.", 409);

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
    return attachError
      ? problem("database_unavailable", "The payment attempt could not be saved. Please try again later.", 503)
      : problem("attempt_expired", "This payment window is no longer available. Return to your bookings.", 409);
  }
  return json({
    paymentIntentClientSecret: intent.client_secret,
    publishableKey,
    amountPence: amount,
    currency: stripeCurrency(),
  });
}
