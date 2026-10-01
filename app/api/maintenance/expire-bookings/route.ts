import { adminClient } from "@/lib/supabase/admin";
import { integrationIdentifier, stripeClient } from "@/lib/stripe";
import { paymentStatusForRefund } from "@/lib/payment-status";
import { sendBookingReminderEmails } from "@/lib/booking-email";
import { notifyBookingExpired } from "@/lib/booking-notifications";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return new Response("Unauthorized", { status: 401 });
  const db = adminClient();
  const { data: nativeReleaseCount, error: nativeReleaseError } = await db.rpc(
    "expire_unpaid_native_reservations",
    { p_before: new Date(Date.now() - 30 * 60 * 1000).toISOString() },
  );
  if (nativeReleaseError) return Response.json({ error: "Could not expire unpaid native reservations." }, { status: 500 });
  const { data: duePayments, error: duePaymentError } = await db
    .from("booking_payment_attempts")
    .select("id,booking_id,channel,state,stripe_checkout_session_id,stripe_payment_intent_id,expires_at")
    .in("state", ["creating", "open", "processing", "reconciling", "expired"])
    .lt("expires_at", new Date().toISOString())
    .order("expires_at", { ascending: true })
    .limit(100);
  if (duePaymentError) return Response.json({ error: "Could not load payment attempts." }, { status: 500 });
  let releasedPayments = 0;
  for (const attempt of duePayments || []) {
    if (attempt.channel === "native") {
      let intentId = attempt.stripe_payment_intent_id;
      if (!intentId && ["creating", "reconciling", "expired"].includes(attempt.state)) {
        const { data: claimed, error: claimError } = await db.rpc("claim_stale_native_payment_attempt", {
          p_attempt: attempt.id,
        });
        if (claimError || claimed !== true) continue;
        const { data: context } = await db.from("booking_payment_attempts")
          .select("amount_pence,platform_fee_pence,destination_account_id,product_name,currency")
          .eq("id", attempt.id).eq("state", "reconciling").maybeSingle();
        if (!context) continue;
        if (context.amount_pence === null && context.platform_fee_pence === null
            && !context.destination_account_id && !context.product_name && context.currency === null) {
          const { data: released, error: releaseError } = await db.rpc(
            "release_unprepared_stale_native_attempt", { p_attempt: attempt.id },
          );
          if (!releaseError && released === true) releasedPayments++;
          continue;
        }
        if (context.amount_pence == null || context.platform_fee_pence === null
            || !context.destination_account_id || !context.product_name || !context.currency) {
          await db.from("booking_payment_attempts").update({
            expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          }).eq("id", attempt.id).eq("state", "reconciling");
          continue;
        }
        const fee = context.platform_fee_pence;
        try {
          // Reuse the endpoint's exact Stripe idempotency key and parameters. If
          // its original create was still completing, Stripe returns that same PI.
          const created = await stripeClient().paymentIntents.create({
            amount: context.amount_pence,
            currency: context.currency,
            application_fee_amount: fee,
            transfer_data: { destination: context.destination_account_id },
            description: context.product_name,
            metadata: { booking_id: attempt.booking_id, payment_attempt_id: attempt.id },
          }, { idempotencyKey: `booking-payment-attempt-${attempt.id}` });
          intentId = created.id;
          await db.from("booking_payment_attempts").update({
            stripe_payment_intent_id: intentId,
            updated_at: new Date().toISOString(),
          }).eq("id", attempt.id).eq("state", "reconciling");
          await db.from("bookings").update({ stripe_payment_intent_id: intentId, platform_fee_pence: fee })
            .eq("id", attempt.booking_id).in("payment_status", ["unpaid", "failed"]);
        } catch {
          await db.from("booking_payment_attempts").update({
            expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          }).eq("id", attempt.id).eq("state", "reconciling");
          continue;
        }
      }
      if (!intentId) continue;
      let intent;
      try { intent = await stripeClient().paymentIntents.retrieve(intentId); }
      catch { continue; }
      if (intent.status === "succeeded" || intent.status === "processing") {
        await db.from("booking_payment_attempts").update({
          state: "processing",
          expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", attempt.id).in("state", ["creating", "open", "processing", "reconciling"]);
        continue;
      }
      if (intent.status !== "canceled") {
        if (!["requires_payment_method", "requires_confirmation", "requires_action", "requires_capture"].includes(intent.status)) continue;
        try { await stripeClient().paymentIntents.cancel(intent.id); } catch {}
        try { intent = await stripeClient().paymentIntents.retrieve(intent.id); } catch { continue; }
      }
      if (intent.status === "canceled") {
        const { data: released, error: releaseError } = await db.rpc("release_cancelled_payment_attempt", {
          p_attempt: attempt.id,
          p_provider_id: intent.id,
        });
        if (!releaseError && released === true) releasedPayments++;
      }
      continue;
    }
    if (attempt.channel === "web" && attempt.stripe_checkout_session_id) {
      let session;
      try { session = await stripeClient().checkout.sessions.retrieve(attempt.stripe_checkout_session_id); }
      catch { continue; }
      if (session.status === "open") {
        try { await stripeClient().checkout.sessions.expire(session.id); } catch {}
        try { session = await stripeClient().checkout.sessions.retrieve(session.id); } catch { continue; }
      }
      if (session.status === "complete") {
        await db.from("booking_payment_attempts").update({
          state: "processing",
          expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", attempt.id).in("state", ["open", "processing", "reconciling"]);
      } else if (session.status === "expired") {
        const { data: released, error: releaseError } = await db.rpc("release_cancelled_payment_attempt", {
          p_attempt: attempt.id,
          p_provider_id: session.id,
        });
        if (!releaseError && released === true) releasedPayments++;
      }
    } else if (attempt.channel === "web" && ["creating", "reconciling", "expired"].includes(attempt.state)) {
      const { data: claimed, error: claimError } = await db.rpc("claim_stale_web_payment_attempt", {
        p_attempt: attempt.id,
      });
      if (claimError || claimed !== true) continue;
      const { data: context } = await db.from("booking_payment_attempts")
        .select("amount_pence,platform_fee_pence,destination_account_id,product_name,currency,checkout_success_url,checkout_cancel_url")
        .eq("id", attempt.id).eq("state", "reconciling").maybeSingle();
      if (!context) continue;
      if (context.amount_pence === null && context.platform_fee_pence === null
          && !context.destination_account_id && !context.product_name && context.currency === null
          && !context.checkout_success_url && !context.checkout_cancel_url) {
        const { data: released, error: releaseError } = await db.rpc(
          "release_unprepared_stale_web_attempt", { p_attempt: attempt.id },
        );
        if (!releaseError && released === true) releasedPayments++;
        continue;
      }
      if (context.amount_pence == null || context.platform_fee_pence === null
          || !context.destination_account_id || !context.product_name || !context.currency
          || !context.checkout_success_url || !context.checkout_cancel_url) {
        await db.from("booking_payment_attempts").update({
          expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", attempt.id).eq("state", "reconciling");
        continue;
      }
      let session;
      try {
        session = await stripeClient().checkout.sessions.create({
          mode: "payment",
          line_items: [{ price_data: {
            currency: context.currency,
            product_data: { name: context.product_name },
            unit_amount: context.amount_pence,
          }, quantity: 1 }],
          client_reference_id: attempt.booking_id,
          adaptive_pricing: { enabled: false },
          success_url: context.checkout_success_url,
          cancel_url: context.checkout_cancel_url,
          integration_identifier: integrationIdentifier(attempt.id),
          payment_intent_data: {
            application_fee_amount: context.platform_fee_pence,
            transfer_data: { destination: context.destination_account_id },
            metadata: { booking_id: attempt.booking_id, payment_attempt_id: attempt.id },
          },
          metadata: { booking_id: attempt.booking_id, payment_attempt_id: attempt.id },
        }, { idempotencyKey: `booking-payment-attempt-${attempt.id}` });
      } catch {
        await db.from("booking_payment_attempts").update({
          expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", attempt.id).eq("state", "reconciling");
        continue;
      }
      const { data: attached, error: attachError } = await db.rpc("attach_reconciled_web_checkout_session", {
        p_attempt: attempt.id,
        p_session: session.id,
      });
      if (attachError || attached !== true) {
        if (session.status === "open") {
          try { await stripeClient().checkout.sessions.expire(session.id); } catch {}
        }
      }
      if (session.status === "complete") {
        await db.from("booking_payment_attempts").update({
          state: "processing",
          expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", attempt.id).in("state", ["open", "reconciling"]);
        continue;
      }
      if (session.status === "open") {
        try { await stripeClient().checkout.sessions.expire(session.id); } catch {}
      }
      try { session = await stripeClient().checkout.sessions.retrieve(session.id); } catch { continue; }
      if (session.status === "expired") {
        const { data: released, error: releaseError } = await db.rpc("release_cancelled_payment_attempt", {
          p_attempt: attempt.id,
          p_provider_id: session.id,
        });
        if (!releaseError && released === true) releasedPayments++;
      }
    }
  }
  const { data: bookings, error } = await db
    .from("bookings")
    .select("id,title,starts_at,ends_at,price_pence,athlete_name,runner_name,runner_id,athlete_id,payment_status,stripe_payment_intent_id,refunded_amount_pence,expiration_email_sent_at")
    .eq("status", "requested")
    .lt("athlete_response_deadline", new Date().toISOString())
    .limit(100);
  if (error) return Response.json({ error: "Could not load bookings." }, { status: 500 });
  let expired = 0;
  for (const booking of bookings || []) {
    let paymentStatus = booking.payment_status;
    if (booking.payment_status === "paid" && booking.stripe_payment_intent_id) {
      try {
        const refund = await stripeClient().refunds.create(
          {
            payment_intent: booking.stripe_payment_intent_id,
            reverse_transfer: true,
            refund_application_fee: true,
            metadata: { booking_id: booking.id, reason: "athlete_response_timeout" },
          },
          { idempotencyKey: `booking-refund-${booking.id}` },
        );
        paymentStatus = paymentStatusForRefund(refund.status);
      } catch {
        continue;
      }
    }
    const { error: updateError } = await db
      .from("bookings")
      .update({ status: "cancelled", payment_status: paymentStatus })
      .eq("id", booking.id)
      .eq("status", "requested");
    if (!updateError) {
      await notifyBookingExpired(booking);
      expired++;
    }
  }
  const { data: reminders } = await db
    .from("bookings")
    .select("id,title,starts_at,ends_at,price_pence,athlete_name,runner_name,runner_id,athlete_id,reminder_email_sent_at,video_room_url")
    .eq("status", "confirmed")
    .eq("payment_status", "paid")
    .is("reminder_email_sent_at", null)
    .gt("starts_at", new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString())
    .lt("starts_at", new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString())
    .limit(100);
  let reminded = 0;
  for (const booking of reminders || []) {
    const [{ data: buyer }, { data: athlete }] = await Promise.all([
      db.auth.admin.getUserById(booking.runner_id),
      db.auth.admin.getUserById(booking.athlete_id),
    ]);
    if (!buyer.user?.email || !athlete.user?.email) continue;
    const sent = await sendBookingReminderEmails(
      booking,
      buyer.user.email,
      athlete.user.email,
    );
    if (sent) {
      const { error: reminderError } = await db
        .from("bookings")
        .update({ reminder_email_sent_at: new Date().toISOString() })
        .eq("id", booking.id)
        .is("reminder_email_sent_at", null);
      if (!reminderError) reminded++;
    }
  }
  return Response.json({ expired, reminded, releasedPayments, releasedNativeReservations: nativeReleaseCount || 0 });
}
