import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { integrationIdentifier, platformFee, stripeClient, stripeCurrency } from "@/lib/stripe";

function siteUrl() {
  return process.env.REPPD_SITE_URL || "https://www.reppd.xyz";
}

export class CheckoutSessionError extends Error {
  constructor(message: string, readonly status = 409, readonly code = "payment_unavailable") {
    super(message);
    this.name = "CheckoutSessionError";
  }
}

/** Create or resume the same server-owned Checkout attempt for an authenticated runner. */
export async function createCheckoutSessionForRunner(bookingId: string, runnerId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId))
    throw new CheckoutSessionError("This reservation could not be identified.", 400, "booking_not_found");

  const db = adminClient();
  const { data: booking, error } = await db
    .from("bookings")
    .select("id,runner_id,athlete_id,title,price_pence,starts_at,status,payment_status,stripe_checkout_session_id")
    .eq("id", bookingId)
    .eq("runner_id", runnerId)
    .maybeSingle();
  if (error) throw new CheckoutSessionError("Your reservation could not be checked. Try again later.", 503, "database_unavailable");
  if (!booking) throw new CheckoutSessionError("Reservation not found in your account.", 404, "booking_not_found");
  if (booking.payment_status === "paid") throw new CheckoutSessionError("This reservation is already paid. Refresh its status.", 409, "already_paid");
  if (["refund_pending", "refunded", "refund_failed"].includes(booking.payment_status))
    throw new CheckoutSessionError("This reservation cannot accept another payment. Contact REPPD support.", 409, "booking_inactive");
  if (booking.status !== "confirmed" || Date.parse(booking.starts_at) <= Date.now() || !["unpaid", "failed"].includes(booking.payment_status))
    throw new CheckoutSessionError("This reservation can no longer be paid.", 409, "booking_inactive");

  const stripe = stripeClient();
  if (booking.stripe_checkout_session_id) {
    let existing;
    try { existing = await stripe.checkout.sessions.retrieve(booking.stripe_checkout_session_id); }
    catch { throw new CheckoutSessionError("Could not verify the existing payment attempt. Try again later.", 503); }
    if (existing.status === "complete")
      throw new CheckoutSessionError("Payment is processing. Refresh your bookings in a moment.", 409, "payment_processing");
    if (existing.status === "open" && existing.url
      && existing.metadata?.booking_id === booking.id
      && existing.client_reference_id === booking.id) return existing.url;
    if (existing.status === "open") {
      try { await stripe.checkout.sessions.expire(existing.id); }
      catch { throw new CheckoutSessionError("An existing payment is still open. Complete it before trying again.", 409, "payment_attempt_active"); }
    }
  }

  const { data: connected, error: connectedError } = await db
    .from("stripe_connected_accounts")
    .select("stripe_account_id,transfers_status")
    .eq("athlete_id", booking.athlete_id)
    .maybeSingle();
  if (connectedError) throw new CheckoutSessionError("The athlete’s payment setup could not be checked. Try again later.", 503, "database_unavailable");
  if (!connected?.stripe_account_id)
    throw new CheckoutSessionError("This athlete is not ready to receive payments yet. Contact REPPD support.", 409, "athlete_payment_setup");

  let transferStatus: string | undefined;
  try {
    const account = await stripe.v2.core.accounts.retrieve(connected.stripe_account_id, { include: ["configuration.recipient"] });
    transferStatus = account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
  } catch {
    throw new CheckoutSessionError("The athlete’s payment setup could not be verified. Try again later.", 503, "payment_unavailable");
  }
  if (transferStatus !== "active")
    throw new CheckoutSessionError("This athlete is not ready to receive payments yet. Contact REPPD support.", 409, "athlete_payment_setup");
  if (transferStatus !== connected.transfers_status)
    await db.from("stripe_connected_accounts").update({ transfers_status: transferStatus }).eq("athlete_id", booking.athlete_id);

  const amount = booking.price_pence;
  let fee: number;
  try {
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("Invalid booking amount");
    fee = platformFee(amount);
  } catch {
    throw new CheckoutSessionError("Payment pricing is not configured correctly. Contact REPPD support.", 503, "payment_configuration");
  }
  const currency = stripeCurrency();
  const { data: claimData, error: claimError } = await db.rpc("claim_booking_payment_attempt", {
    p_booking: booking.id,
    p_actor: runnerId,
    p_channel: "web",
  }).single();
  const claim = claimData as { claimed: boolean; attempt_id: string | null; state: string; checkout_session_id: string | null } | null;
  if (claimError) throw new CheckoutSessionError("Payment attempts are not configured on this server yet. Contact REPPD support.", 503, "payment_configuration");
  if (claim?.state === "processing" || claim?.state === "succeeded")
    throw new CheckoutSessionError("Payment is processing. Refresh your booking status before paying again.", 409, "payment_processing");
  if (!claim?.claimed || !claim.attempt_id)
    throw new CheckoutSessionError("Another payment attempt is active for this reservation. Refresh its status before trying again.", 409, "payment_attempt_active");

  if (claim.checkout_session_id) {
    let existing;
    try { existing = await stripe.checkout.sessions.retrieve(claim.checkout_session_id); }
    catch { throw new CheckoutSessionError("Could not verify the existing payment attempt. Try again later.", 503); }
    if (existing.status === "open" && existing.url
      && existing.metadata?.booking_id === booking.id
      && existing.metadata?.payment_attempt_id === claim.attempt_id
      && existing.client_reference_id === booking.id) return existing.url;
    if (existing.status === "complete")
      throw new CheckoutSessionError("Payment is processing. Refresh your booking status before paying again.", 409, "payment_processing");
    await db.from("booking_payment_attempts").update({ state: "expired", updated_at: new Date().toISOString() })
      .eq("id", claim.attempt_id).eq("state", "open");
    throw new CheckoutSessionError("That payment link expired. Refresh your bookings and try again.", 409, "attempt_expired");
  }

  const successUrl = `${siteUrl()}/payment/success?session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = `${siteUrl()}/dashboard?payment=cancelled`;
  const { data: prepared, error: prepareError } = await db.rpc("prepare_web_checkout_attempt", {
    p_attempt: claim.attempt_id,
    p_amount: amount,
    p_fee: fee,
    p_destination: connected.stripe_account_id,
    p_product: booking.title,
    p_currency: currency,
    p_success_url: successUrl,
    p_cancel_url: cancelUrl,
  });
  if (prepareError || prepared !== true)
    throw new CheckoutSessionError("This payment attempt expired. Refresh your reservations and try again.", 409, "attempt_expired");

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price_data: { currency, product_data: { name: booking.title }, unit_amount: amount }, quantity: 1 }],
      client_reference_id: booking.id,
      adaptive_pricing: { enabled: false },
      success_url: successUrl,
      cancel_url: cancelUrl,
      integration_identifier: integrationIdentifier(claim.attempt_id),
      payment_intent_data: {
        application_fee_amount: fee,
        transfer_data: { destination: connected.stripe_account_id },
        metadata: { booking_id: booking.id, payment_attempt_id: claim.attempt_id },
      },
      metadata: { booking_id: booking.id, payment_attempt_id: claim.attempt_id },
    }, { idempotencyKey: `booking-payment-attempt-${claim.attempt_id}` });
  } catch {
    throw new CheckoutSessionError("The secure payment page could not be opened. Try again shortly.", 502);
  }
  const { data: attached, error: attachError } = await db.rpc("attach_web_checkout_session", {
    p_attempt: claim.attempt_id,
    p_session: session.id,
  });
  if (attachError || attached !== true) {
    if (session.status === "open") {
      try { await stripe.checkout.sessions.expire(session.id); } catch {}
    }
    throw new CheckoutSessionError("This payment attempt expired. Refresh your reservations and try again.", 409, "attempt_expired");
  }
  if (!session.url) throw new CheckoutSessionError("Stripe did not return a checkout URL.", 502);
  return session.url;
}
