"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient, stripeCurrency, platformFee, integrationIdentifier } from "@/lib/stripe";
import { paymentStatusForRefund } from "@/lib/payment-status";
import type { FormResult } from "@/app/auth/actions";
import { recordAuditEvent } from "@/lib/audit";
import { cancellationRefund } from "@/lib/refund-policy";
import { notifyBookingCancellation } from "@/lib/booking-notifications";
import { money } from "@/lib/athletes";
import { notifyReschedule } from "@/lib/booking-notifications";
import { updateDailyRoomExpiry } from "@/lib/daily";

function siteUrl() {
  return process.env.REPPD_SITE_URL || "http://127.0.0.1:3000";
}

export async function createCheckoutSession(bookingId: string) {
  const { user } = await requireAccount();
  const db = adminClient();
  const { data: booking, error } = await db
    .from("bookings")
    .select("id,runner_id,athlete_id,title,price_pence,starts_at,status,payment_status,stripe_checkout_session_id")
    .eq("id", bookingId)
    .eq("runner_id", user.id)
    .single();
  if (error || !booking) throw new Error("Reservation could not be loaded.");
  if (booking.payment_status === "paid") return `${siteUrl()}/dashboard?paid=1`;
  if (booking.price_pence <= 0 || booking.payment_status === "not_required")
    throw new Error("No payment is due for this reservation.");
  if (["refund_pending", "refunded", "refund_failed"].includes(booking.payment_status))
    throw new Error("This reservation has a refund in progress or needs support. It cannot be paid again.");
  if (booking.stripe_checkout_session_id) {
    let existing;
    try { existing = await stripeClient().checkout.sessions.retrieve(booking.stripe_checkout_session_id); }
    catch { throw new Error("Could not verify the existing payment attempt."); }
    if (existing.status === "complete")
      throw new Error("Payment is processing. Refresh your bookings in a moment.");
    if (existing.status === "open") {
      const { data: attachedAttempt } = await db.from("booking_payment_attempts")
        .select("id,channel,state")
        .eq("booking_id", booking.id).eq("stripe_checkout_session_id", existing.id)
        .eq("channel", "web").eq("state", "open").maybeSingle();
      const attached = !!existing.url && booking.status === "confirmed"
        && Date.parse(booking.starts_at) > Date.now()
        && ["unpaid", "failed"].includes(booking.payment_status)
        && !!attachedAttempt && existing.metadata?.booking_id === booking.id
        && existing.metadata?.payment_attempt_id === attachedAttempt.id
        && existing.client_reference_id === booking.id;
      if (!attached) {
        try { await stripeClient().checkout.sessions.expire(existing.id); } catch {}
        try { existing = await stripeClient().checkout.sessions.retrieve(existing.id); }
        catch { throw new Error("Could not verify the existing payment attempt."); }
        if (existing.status !== "expired")
          throw new Error("An existing payment attempt is still active. Please refresh and try again.");
      }
    }
  }
  const { data: paymentClaimData, error: paymentClaimError } = await db.rpc(
    "claim_booking_payment_attempt",
    { p_booking: booking.id, p_actor: user.id, p_channel: "web" },
  ).single();
  const paymentClaim = paymentClaimData as { claimed: boolean; attempt_id: string | null; state: string; checkout_session_id: string | null; payment_intent_id: string | null; attempt_expires_at: string | null } | null;
  if (paymentClaimError || !paymentClaim?.claimed || !paymentClaim.attempt_id)
    throw new Error("Another payment attempt is active for this reservation. Finish it before trying again.");
  if (paymentClaim.checkout_session_id) {
    const existing = await stripeClient().checkout.sessions.retrieve(paymentClaim.checkout_session_id);
    if (existing.status === "open" && existing.url
        && existing.metadata?.booking_id === booking.id
        && existing.metadata?.payment_attempt_id === paymentClaim.attempt_id
        && existing.client_reference_id === booking.id) return existing.url;
    if (existing.status === "complete")
      throw new Error("Payment is processing. Refresh your bookings in a moment.");
    await db.from("booking_payment_attempts").update({ state: "expired", updated_at: new Date().toISOString() }).eq("id", paymentClaim.attempt_id).eq("state", "open");
    throw new Error("That payment link expired. Refresh your bookings and try again.");
  }
  const { data: connected, error: connectedError } = await db
    .from("stripe_connected_accounts")
    .select("stripe_account_id,transfers_status")
    .eq("athlete_id", booking.athlete_id)
    .single();
  if (connectedError || !connected)
    throw new Error("This athlete is not ready to receive payments yet.");
  const stripe = stripeClient();
  const connectedAccount = await stripe.v2.core.accounts.retrieve(
    connected.stripe_account_id,
    { include: ["configuration.recipient"] },
  );
  const transferStatus =
    connectedAccount.configuration?.recipient?.capabilities?.stripe_balance
      ?.stripe_transfers?.status;
  if (transferStatus !== "active")
    throw new Error("This athlete is not ready to receive payments yet.");
  if (transferStatus !== connected.transfers_status)
    await db
      .from("stripe_connected_accounts")
      .update({ transfers_status: transferStatus })
      .eq("athlete_id", booking.athlete_id);
  const amount = booking.price_pence;
  const fee = platformFee(amount);
  const currency = stripeCurrency();
  const successUrl = `${siteUrl()}/payment/success?session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = `${siteUrl()}/dashboard?payment=cancelled`;
  const { data: prepared, error: prepareError } = await db.rpc("prepare_web_checkout_attempt", {
    p_attempt: paymentClaim.attempt_id,
    p_amount: amount,
    p_fee: fee,
    p_destination: connected.stripe_account_id,
    p_product: booking.title,
    p_currency: currency,
    p_success_url: successUrl,
    p_cancel_url: cancelUrl,
  });
  if (prepareError || prepared !== true)
    throw new Error("This payment attempt expired. Refresh your reservations and try again.");
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{ price_data: { currency, product_data: { name: booking.title }, unit_amount: amount }, quantity: 1 }],
    client_reference_id: booking.id,
    adaptive_pricing: { enabled: false },
    success_url: successUrl,
    cancel_url: cancelUrl,
    integration_identifier: integrationIdentifier(paymentClaim.attempt_id),
    payment_intent_data: {
      application_fee_amount: fee,
      transfer_data: { destination: connected.stripe_account_id },
      metadata: { booking_id: booking.id, payment_attempt_id: paymentClaim.attempt_id },
    },
    metadata: { booking_id: booking.id, payment_attempt_id: paymentClaim.attempt_id },
  }, { idempotencyKey: `booking-payment-attempt-${paymentClaim.attempt_id}` });
  const { data: attached, error: attachError } = await db.rpc("attach_web_checkout_session", {
    p_attempt: paymentClaim.attempt_id,
    p_session: session.id,
  });
  if (attachError || attached !== true) {
    if (session.status === "open") {
      try { await stripe.checkout.sessions.expire(session.id); } catch {}
    }
    throw new Error("This payment attempt expired. Refresh your reservations and try again.");
  }
  if (!session.url) throw new Error("Stripe did not return a checkout URL.");
  return session.url;
}

export async function payForBooking(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const checkoutUrl = await createCheckoutSession(String(form.get("id")));
  redirect(checkoutUrl);
}

export async function startAthleteStripeOnboarding(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { user, profile } = await requireAccount();
  if (profile.role !== "athlete") return { error: "Only athlete accounts can receive payments." };
  const db = adminClient();
  let { data: row } = await db.from("stripe_connected_accounts").select("stripe_account_id").eq("athlete_id", user.id).maybeSingle();
  const stripe = stripeClient();
  if (!row) {
    const account = await stripe.v2.core.accounts.create({
      display_name: profile.full_name || "REPPD athlete",
      contact_email: user.email ?? undefined,
      identity: { country: "GB" },
      dashboard: "express",
      configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
      defaults: { responsibilities: { fees_collector: "application", losses_collector: "application" } },
      include: ["configuration.recipient", "requirements"],
    });
    await db.from("stripe_connected_accounts").insert({ athlete_id: user.id, stripe_account_id: account.id });
    row = { stripe_account_id: account.id };
  }
  const link = await stripe.v2.core.accountLinks.create({
    account: row.stripe_account_id,
    use_case: {
      type: "account_onboarding",
      account_onboarding: {
        configurations: ["recipient"],
        refresh_url: `${siteUrl()}/dashboard?stripe=refresh`,
        return_url: `${siteUrl()}/dashboard?stripe=complete`,
      },
    },
  });
  redirect(link.url);
}

export async function cancelPaidBooking(
  bookingId: string,
  status: "cancelled" | "declined",
) {
  const { client, user } = await requireAccount();
  if (status !== "cancelled" && status !== "declined")
    return { error: "That reservation change is not supported." };
  const db = adminClient();
  const { data: booking } = await db.from("bookings").select("id,title,starts_at,ends_at,created_at,runner_id,athlete_id,status,payment_status,stripe_payment_intent_id,price_pence,athlete_name,runner_name,refunded_amount_pence,cancellation_email_sent_at").eq("id", bookingId).or(`runner_id.eq.${user.id},athlete_id.eq.${user.id}`).single();
  if (!booking) return { error: "This reservation could not be loaded." };
  if (!["requested", "confirmed"].includes(booking.status))
    return { error: "This reservation has already been changed." };
  if (Date.parse(booking.starts_at) <= Date.now())
    return { error: "This reservation can no longer be cancelled." };

  const refundDecision = cancellationRefund({
    initiatedByAthlete: user.id === booking.athlete_id || status === "declined",
    startsAt: booking.starts_at,
    bookedAt: booking.created_at,
    pricePence: booking.price_pence,
  });

  let paymentStatus = booking.payment_status;
  if (paymentStatus === "paid") {
    if (!booking.stripe_payment_intent_id)
      return { error: "We couldn’t confirm the payment. Please contact REPPD support." };
    try {
      const stripe = stripeClient();
      if (refundDecision.reason === "runner_cancelled_late") {
        const paymentIntent = await stripe.paymentIntents.retrieve(
          booking.stripe_payment_intent_id,
          { expand: ["latest_charge"] },
        );
        const fee = paymentIntent.application_fee_amount ?? 0;
        if (refundDecision.amountPence > 0) {
          const refund = await stripe.refunds.create({
            payment_intent: booking.stripe_payment_intent_id,
            amount: refundDecision.amountPence,
            metadata: { booking_id: booking.id, refund_reason: refundDecision.reason },
          }, { idempotencyKey: `booking-refund-${booking.id}` });
          paymentStatus = paymentStatusForRefund(refund.status);
        }

        // The original athlete transfer was price minus platform fee. Adjust it
        // by platform fee minus customer refund so the athlete retains exactly
        // the cancellation fee and REPPD retains 0.
        const adjustment = fee - refundDecision.amountPence;
        if (adjustment > 0) {
          const { data: connected } = await db.from("stripe_connected_accounts")
            .select("stripe_account_id").eq("athlete_id", booking.athlete_id).single();
          if (!connected) throw new Error("Athlete payout account is unavailable.");
          await stripe.transfers.create({
            amount: adjustment,
            currency: stripeCurrency(),
            destination: connected.stripe_account_id,
            metadata: { booking_id: booking.id, reason: "late_cancellation_fee" },
          }, { idempotencyKey: `booking-cancel-compensation-${booking.id}` });
        } else if (adjustment < 0) {
          const chargeId = typeof paymentIntent.latest_charge === "string"
            ? paymentIntent.latest_charge
            : paymentIntent.latest_charge?.id;
          if (!chargeId) throw new Error("Original athlete transfer could not be found.");
          const charge = await stripe.charges.retrieve(chargeId, { expand: ["transfer"] });
          const transferId = typeof charge.transfer === "string" ? charge.transfer : charge.transfer?.id;
          if (!transferId) throw new Error("Original athlete transfer could not be found.");
          await stripe.transfers.createReversal(transferId, {
            amount: -adjustment,
            metadata: { booking_id: booking.id, reason: "late_cancellation_fee_adjustment" },
          }, { idempotencyKey: `booking-cancel-adjustment-${booking.id}` });
        }
      } else {
        const refund = await stripe.refunds.create({
          payment_intent: booking.stripe_payment_intent_id,
          reverse_transfer: true,
          refund_application_fee: true,
          metadata: {
            booking_id: booking.id,
            refund_reason: refundDecision.reason,
          },
          ...(refundDecision.amountPence < booking.price_pence
            ? { amount: refundDecision.amountPence }
            : {}),
        }, { idempotencyKey: `booking-refund-${booking.id}` });
        paymentStatus = paymentStatusForRefund(refund.status);
      }
    } catch {
      return { error: "Stripe couldn’t start the refund. Your reservation has not been changed. Please try again or contact REPPD support." };
    }
    const { error: paymentError } = await db
      .from("bookings")
      .update({ payment_status: paymentStatus, refunded_amount_pence: refundDecision.amountPence })
      .eq("id", booking.id)
      .eq("payment_status", "paid");
    if (paymentError)
      return { error: "The refund was requested, but its status could not be saved. Please refresh or contact REPPD support." };
  } else if (paymentStatus === "refund_failed") {
    return { error: "Stripe could not complete the refund. Please contact REPPD support before changing this reservation." };
  } else if (!["refund_pending", "refunded"].includes(paymentStatus)) {
    return { error: "This reservation does not have a confirmed payment to refund." };
  }

  const { error } = await client.rpc("change_booking", { p_booking: booking.id, p_status: status });
  if (error) return { error: "The reservation could not be cancelled." };
  await recordAuditEvent({
    eventType: status === "declined" ? "booking_declined_refunded" : "booking_cancelled_refunded",
    actorId: user.id,
    bookingId: booking.id,
    metadata: {
      payment_status: paymentStatus,
      refund_amount_pence: refundDecision.amountPence,
      cancellation_fee_pence: refundDecision.cancellationFeePence,
      refund_reason: refundDecision.reason,
    },
  });
  await notifyBookingCancellation(
    { ...booking, refunded_amount_pence: refundDecision.amountPence },
    status,
    user.id === booking.athlete_id ? "athlete" : "buyer",
  );
  revalidatePath("/dashboard");
  const action = status === "declined" ? "Request declined." : "Reservation cancelled.";
  if (paymentStatus === "refunded" || (refundDecision.amountPence === 0 && refundDecision.cancellationFeePence > 0))
    return {
      message: `${action} ${refundDecision.cancellationFeePence > 0 ? `A ${money(refundDecision.cancellationFeePence)} cancellation fee was paid to the athlete. ` : ""}${refundDecision.amountPence > 0 ? `${money(refundDecision.amountPence)} was refunded.` : "No refund was due."}`,
    };
  return { message: `${action} The refund is in progress. We’ll update its status here.` };
}

export async function requestBookingReschedule(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user } = await requireAccount();
  const bookingId = String(form.get("id") || "");
  const startsAt = String(form.get("starts_at") || "");
  if (!/^[0-9a-f-]{36}$/i.test(bookingId) || !Number.isFinite(Date.parse(startsAt)))
    return { error: "Choose a valid date and time." };
  const { data: booking } = await client.from("bookings")
    .select("id,title,starts_at,ends_at,runner_id,athlete_id,athlete_name,runner_name,price_pence,payment_status,status,reschedule_requested_by")
    .eq("id", bookingId).maybeSingle();
  if (!booking || ![booking.runner_id, booking.athlete_id].includes(user.id))
    return { error: "This booking could not be loaded." };
  const { error } = await client.rpc("request_booking_reschedule", {
    p_booking: bookingId,
    p_start: startsAt,
  });
  if (error) return { error: error.message.includes("unavailable") || error.message.includes("Choose another")
    ? "That time is not available. Choose a time in the athlete’s availability and try again."
    : error.message.includes("awaiting")
      ? "A time change is already awaiting a response."
      : "We couldn’t request that time change. Refresh the page and try again." };
  const otherId = user.id === booking.runner_id ? booking.athlete_id : booking.runner_id;
  try { await notifyReschedule(booking, otherId, user.id, startsAt, "request"); } catch {
    // The request remains available in the dashboard if email delivery is down.
  }
  revalidatePath("/dashboard");
  return { message: "Time change requested. Your current booking stays in place until the other participant responds." };
}

export async function respondBookingReschedule(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client, user } = await requireAccount();
  const bookingId = String(form.get("id") || "");
  const accept = form.get("accept") === "yes";
  if (!/^[0-9a-f-]{36}$/i.test(bookingId)) return { error: "This booking could not be loaded." };
  const { data: booking } = await client.from("bookings")
    .select("id,title,starts_at,ends_at,runner_id,athlete_id,athlete_name,runner_name,price_pence,payment_status,status,reschedule_starts_at,reschedule_ends_at,reschedule_requested_by,video_room_name")
    .eq("id", bookingId).maybeSingle();
  if (!booking || !booking.reschedule_starts_at || !booking.reschedule_ends_at
    || booking.reschedule_requested_by === user.id)
    return { error: "There is no time change awaiting your response." };
  if (accept && booking.video_room_name) {
    try {
      await updateDailyRoomExpiry(booking.video_room_name, booking.reschedule_ends_at);
    } catch {
      return { error: "The video call could not be updated for that time. The booking has not changed; please try again or contact REPPD support." };
    }
  }
  const { error } = await client.rpc("respond_booking_reschedule", {
    p_booking: bookingId,
    p_accept: accept,
  });
  if (error) return { error: error.code === "23P01"
    ? "That time has just been taken. The booking time is unchanged; ask for another time."
    : "We couldn’t update this booking. Refresh the page and try again." };
  const requesterId = booking.reschedule_requested_by;
  const responderId = user.id;
  const outcome = accept ? "accepted" : "declined";
  try {
    await Promise.all([
      notifyReschedule(booking, requesterId, responderId, booking.reschedule_starts_at, outcome),
      ...(accept ? [notifyReschedule(booking, responderId, requesterId, booking.reschedule_starts_at, outcome)] : []),
    ]);
  } catch {
    // The updated booking remains visible in the dashboard if email delivery is down.
  }
  revalidatePath("/dashboard");
  return { message: accept
    ? "Time change accepted. The booking and calendar now use the new time; the payment is unchanged."
    : "Time change declined. The original booking is still in place." };
}
