import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient } from "@/lib/stripe";
import type Stripe from "stripe";
import { paymentStatusForRefund } from "@/lib/payment-status";
import { ensureBookingVideoRoom } from "@/lib/booking-video";
import { ensureBookingConfirmationEmail } from "@/lib/booking-video";
import { notifyPaymentIssue, notifyRefundUpdate } from "@/lib/booking-notifications";
import { notifyNewBooking } from "@/lib/push-notifications";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !secret) return new NextResponse("Webhook is not configured", { status: 400 });
  let event: Stripe.Event;
  try { event = stripeClient().webhooks.constructEvent(await request.text(), signature, secret); }
  catch { return new NextResponse("Invalid signature", { status: 400 }); }
  const db = adminClient();
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status !== "paid" || !session.metadata?.booking_id) return NextResponse.json({ received: true });
    const intent = typeof session.payment_intent === "string" ? session.payment_intent : null;
    const { data: booking } = await db
      .from("bookings")
      .select("id,runner_id,athlete_id,title,starts_at,ends_at,status,price_pence,athlete_name,runner_name,video_room_name,video_room_url,confirmation_email_sent_at")
      .eq("id", session.metadata.booking_id)
      .eq("stripe_checkout_session_id", session.id)
      .single();
    if (!booking) return new NextResponse("Booking not found", { status: 500 });
    const attemptId = session.metadata?.payment_attempt_id;
    if (!intent) return new NextResponse("Paid session has no PaymentIntent", { status: 500 });
    if (attemptId) {
      const { data: attempt } = await db.from("booking_payment_attempts")
        .select("id,booking_id,channel,stripe_checkout_session_id,amount_pence,currency,platform_fee_pence,destination_account_id")
        .eq("id", attemptId).eq("booking_id", booking.id).maybeSingle();
      if (!attempt || attempt.channel !== "web" || attempt.stripe_checkout_session_id !== session.id
          || attempt.amount_pence !== booking.price_pence || !attempt.currency
          || attempt.platform_fee_pence === null || !attempt.destination_account_id) {
        return new NextResponse("Checkout session does not match its payment attempt", { status: 500 });
      }
      let paymentIntent: Stripe.PaymentIntent;
      try { paymentIntent = await stripeClient().paymentIntents.retrieve(intent); }
      catch { return new NextResponse("Could not verify Checkout PaymentIntent", { status: 500 }); }
      const destination = typeof paymentIntent.transfer_data?.destination === "string"
        ? paymentIntent.transfer_data.destination : paymentIntent.transfer_data?.destination?.id;
      if (session.amount_total !== attempt.amount_pence || session.currency !== attempt.currency
          || paymentIntent.status !== "succeeded" || paymentIntent.amount_received !== attempt.amount_pence
          || paymentIntent.currency !== attempt.currency
          || paymentIntent.application_fee_amount !== attempt.platform_fee_pence
          || destination !== attempt.destination_account_id
          || paymentIntent.metadata?.booking_id !== booking.id
          || paymentIntent.metadata?.payment_attempt_id !== attempt.id) {
        return new NextResponse("Checkout PaymentIntent does not match its saved payment attempt", { status: 500 });
      }
      const { data: disposition, error: settleError } = await db.rpc("settle_checkout_payment_attempt", {
        p_attempt: attemptId,
        p_session: session.id,
        p_intent: intent,
        p_provider_created_at: new Date(event.created * 1000).toISOString(),
      });
      if (settleError) return new NextResponse("Could not settle checkout payment", { status: 500 });
      if (disposition === "done") {
        try { await notifyNewBooking(booking.id); } catch { /* Push must not affect payment settlement. */ }
        return NextResponse.json({ received: true });
      }
      if (disposition === "ignored") return NextResponse.json({ received: true });
      if (disposition === "refund") {
      let refund: Stripe.Refund;
      try {
        refund = await stripeClient().refunds.create({
          payment_intent: intent,
          reverse_transfer: true,
          refund_application_fee: true,
          metadata: { booking_id: booking.id, reason: "reservation_cancelled_or_duplicate_payment" },
        }, { idempotencyKey: `checkout-payment-refund-${intent}` });
      } catch {
        return new NextResponse("Could not refund payment for the cancelled reservation", { status: 500 });
      }
      const { error: refundSaveError } = await db.from("bookings").update({
        payment_status: paymentStatusForRefund(refund.status), stripe_payment_intent_id: intent,
        paid_at: new Date().toISOString(), refunded_amount_pence: booking.price_pence,
      }).eq("id", booking.id).in("status", ["cancelled", "declined"])
        .in("payment_status", ["unpaid", "failed"]);
      if (refundSaveError) return new NextResponse("Could not save refund status", { status: 500 });
      return NextResponse.json({ received: true });
      }
      if (disposition !== "paid") return new NextResponse("Payment attempt could not be reconciled", { status: 500 });
    } else {
      // Compatibility for Checkout sessions created before payment attempts were deployed.
      const { error: legacyError } = await db.from("bookings").update({ payment_status: "paid", stripe_payment_intent_id: intent, paid_at: new Date().toISOString() })
        .eq("id", booking.id).eq("stripe_checkout_session_id", session.id).eq("status", "confirmed").in("payment_status", ["unpaid", "failed"]);
      if (legacyError) return new NextResponse("Could not save legacy checkout payment", { status: 500 });
    }
    const video = await ensureBookingVideoRoom(booking);
    const roomUrl = video?.video_room_url || booking.video_room_url;
    await ensureBookingConfirmationEmail(
      { ...booking, ...video },
      roomUrl,
    );
    try { await notifyNewBooking(booking.id); } catch { /* Push must not affect payment settlement. */ }
  }
  if (event.type === "payment_intent.succeeded") {
    const intent = event.data.object as Stripe.PaymentIntent;
    const attemptId = intent.metadata?.payment_attempt_id;
    const bookingId = intent.metadata?.booking_id;
    if (!attemptId || !bookingId) return NextResponse.json({ received: true });
    const { data: attempt } = await db.from("booking_payment_attempts")
      .select("id,booking_id,channel,state,stripe_payment_intent_id,amount_pence,currency,platform_fee_pence,destination_account_id")
      .eq("id", attemptId).eq("booking_id", bookingId).maybeSingle();
    if (!attempt || attempt.channel !== "native")
      return NextResponse.json({ received: true });
    const { data: booking } = await db.from("bookings")
      .select("id,runner_id,athlete_id,title,starts_at,ends_at,status,price_pence,athlete_name,runner_name,video_room_name,video_room_url,confirmation_email_sent_at,stripe_payment_intent_id,payment_status")
      .eq("id", bookingId).maybeSingle();
    if (!booking) return new NextResponse("Booking not found", { status: 500 });
    const destination = typeof intent.transfer_data?.destination === "string"
      ? intent.transfer_data.destination : intent.transfer_data?.destination?.id;
    const valid = attempt.amount_pence === booking.price_pence
      && !!attempt.currency && intent.status === "succeeded"
      && intent.amount_received === attempt.amount_pence
      && intent.currency === attempt.currency
      && intent.application_fee_amount === attempt.platform_fee_pence
      && !!attempt.destination_account_id && destination === attempt.destination_account_id;
    if (!valid) return new NextResponse("Payment does not match the reservation", { status: 500 });
    const { data: disposition, error: settleError } = await db.rpc("settle_native_payment_attempt", {
      p_attempt: attemptId,
      p_intent: intent.id,
      p_provider_created_at: new Date(event.created * 1000).toISOString(),
    });
    if (settleError) return new NextResponse("Could not settle native payment", { status: 500 });
    if (disposition === "done") {
      try { await notifyNewBooking(booking.id); } catch { /* Push must not affect payment settlement. */ }
      return NextResponse.json({ received: true });
    }
    if (disposition === "ignored") return NextResponse.json({ received: true });
    if (disposition === "refund") {
      let refund: Stripe.Refund;
      try {
        refund = await stripeClient().refunds.create({
          payment_intent: intent.id,
          reverse_transfer: true,
          refund_application_fee: true,
          metadata: { booking_id: booking.id, reason: "reservation_cancelled_or_duplicate_payment" },
        }, { idempotencyKey: `native-payment-refund-${intent.id}` });
      } catch {
        return new NextResponse("Could not refund payment for the cancelled reservation", { status: 500 });
      }
      const { error: refundSaveError } = await db.from("bookings").update({
        payment_status: paymentStatusForRefund(refund.status), stripe_payment_intent_id: intent.id,
        paid_at: new Date().toISOString(), refunded_amount_pence: booking.price_pence,
      }).eq("id", booking.id).in("status", ["cancelled", "declined"])
        .in("payment_status", ["unpaid", "failed"]);
      if (refundSaveError) return new NextResponse("Could not save refund status", { status: 500 });
      return NextResponse.json({ received: true });
    }
    const video = await ensureBookingVideoRoom(booking);
    await ensureBookingConfirmationEmail({ ...booking, ...video }, video?.video_room_url || booking.video_room_url);
    try { await notifyNewBooking(booking.id); } catch { /* Push must not affect payment settlement. */ }
  }
  if (event.type === "payment_intent.payment_failed") {
    const intent = event.data.object as Stripe.PaymentIntent;
    const attemptId = intent.metadata?.payment_attempt_id;
    const bookingId = intent.metadata?.booking_id;
    if (attemptId && bookingId) {
      const { data: failed } = await db.rpc("fail_native_payment_attempt", {
        p_attempt: attemptId,
        p_intent: intent.id,
      });
      if (!failed) return NextResponse.json({ received: true });
      const { data: booking } = await db.from("bookings").select("id,title,starts_at,ends_at,price_pence,athlete_name,runner_name,runner_id,athlete_id,payment_issue_email_sent_at")
        .eq("id", bookingId).eq("stripe_payment_intent_id", intent.id).eq("payment_status", "failed").maybeSingle();
      if (booking) await notifyPaymentIssue(booking, "failed");
    }
  }
  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.booking_id) {
      await db.from("bookings").update({ payment_status: "failed" }).eq("id", session.metadata.booking_id).eq("stripe_checkout_session_id", session.id).neq("payment_status", "paid");
      const attemptId = session.metadata.payment_attempt_id;
      if (attemptId) await db.from("booking_payment_attempts").update({ state: "expired", updated_at: new Date().toISOString() }).eq("id", attemptId).eq("booking_id", session.metadata.booking_id).eq("stripe_checkout_session_id", session.id);
      const { data: booking } = await db.from("bookings").select("id,title,starts_at,ends_at,price_pence,athlete_name,runner_name,runner_id,athlete_id,payment_issue_email_sent_at").eq("id", session.metadata.booking_id).single();
      if (booking) await notifyPaymentIssue(booking, "expired");
    }
  }
  if (
    event.type === "refund.created" ||
    event.type === "refund.updated" ||
    event.type === "refund.failed"
  ) {
    const refund = event.data.object as Stripe.Refund;
    const paymentIntent =
      typeof refund.payment_intent === "string"
        ? refund.payment_intent
        : refund.payment_intent?.id;
    if (paymentIntent) {
      let currentRefund: Stripe.Refund;
      try {
        currentRefund = await stripeClient().refunds.retrieve(refund.id);
      } catch {
        return new NextResponse("Could not verify refund status", { status: 500 });
      }
      const { error } = await db
        .from("bookings")
        .update({ payment_status: paymentStatusForRefund(currentRefund.status) })
        .eq("stripe_payment_intent_id", paymentIntent);
      if (error) return new NextResponse("Could not save refund status", { status: 500 });
      if (currentRefund.status === "succeeded" || currentRefund.status === "failed") {
        const { data: booking } = await db
          .from("bookings")
          .select("id,title,starts_at,ends_at,price_pence,athlete_name,runner_name,runner_id,athlete_id,refunded_amount_pence,refund_email_sent_at")
          .eq("stripe_payment_intent_id", paymentIntent)
          .single();
        if (booking) await notifyRefundUpdate(booking, currentRefund.status === "succeeded" ? "refunded" : "refund_failed");
      }
    }
  }
  if (
    event.type === "account.updated" ||
    String(event.type).startsWith("v2.core.account")
  ) {
    const candidate = event as unknown as {
      data?: { object?: { id?: string } };
      fetchRelatedObject?: () => Promise<{
        id: string;
        configuration?: {
          recipient?: {
            capabilities?: {
              stripe_balance?: {
                stripe_transfers?: { status?: string };
              };
            };
          };
        };
      }>;
    };
    const account = candidate.fetchRelatedObject
      ? await candidate.fetchRelatedObject()
      : null;
    const id = account?.id ?? candidate.data?.object?.id;
    const status = account?.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
    if (id && status)
      await db.from("stripe_connected_accounts").update({ transfers_status: status, updated_at: new Date().toISOString() }).eq("stripe_account_id", id);
  }
  return NextResponse.json({ received: true });
}
