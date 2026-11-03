import Link from "next/link";
import { notFound } from "next/navigation";
import type Stripe from "stripe";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient } from "@/lib/stripe";
import { money } from "@/lib/athletes";
import { LocalDateTime } from "@/components/local-time";
import {
  ensureBookingConfirmationEmail,
  ensureBookingVideoRoom,
} from "@/lib/booking-video";
import styles from "@/app/dashboard/dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment confirmed" };

export default async function PaymentSuccess({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;
  if (!sessionId || !/^cs_/.test(sessionId)) notFound();

  const db = adminClient();
  const { data: booking } = await db
    .from("bookings")
    .select("id,title,starts_at,ends_at,price_pence,runner_id,athlete_id,athlete_name,runner_name,status,payment_status,stripe_checkout_session_id,video_room_name,video_room_url,confirmation_email_sent_at")
    .eq("stripe_checkout_session_id", sessionId)
    .single();
  if (!booking) notFound();

  let session: Stripe.Checkout.Session | null = null;
  try {
    session = await stripeClient().checkout.sessions.retrieve(sessionId);
  } catch {
    // The stored paid booking is sufficient if Stripe is briefly unavailable.
  }

  const stripePaid =
    session?.payment_status === "paid" &&
    session.metadata?.booking_id === booking.id;
  const finalOrRefundStatus = [
    "refund_pending",
    "refunded",
    "refund_failed",
  ].includes(booking.payment_status);
  if (!stripePaid && booking.payment_status !== "paid" && !finalOrRefundStatus) {
    return (
      <div className={`${styles.page} payment-success-page`}>
        <h1>Payment not completed</h1>
        <p>Your payment has not been confirmed. No money was recorded by REPPD.</p>
        <Link className="button dark" href="/dashboard">
          Back to your account
        </Link>
      </div>
    );
  }

  let effectivePaymentStatus = booking.payment_status;
  if (stripePaid && !finalOrRefundStatus) {
    await db
      .from("bookings")
      .update({
        payment_status: "paid",
        stripe_payment_intent_id:
          typeof session?.payment_intent === "string" ? session.payment_intent : null,
        paid_at: new Date().toISOString(),
      })
      .eq("id", booking.id)
      .in("payment_status", ["unpaid", "failed"]);
    effectivePaymentStatus = "paid";
  }

  let videoRoomUrl = booking.video_room_url;
  if (booking.status === "confirmed" && effectivePaymentStatus === "paid") {
    try {
      const video = await ensureBookingVideoRoom(booking);
      videoRoomUrl = video?.video_room_url || videoRoomUrl;
      if (videoRoomUrl) {
        await ensureBookingConfirmationEmail(
          { ...booking, ...video },
          videoRoomUrl,
        );
      }
    } catch {
      // The dashboard can repair the room if Daily is temporarily unavailable.
    }
  }

  const paymentCopy =
    effectivePaymentStatus === "refunded"
      ? "This reservation was cancelled and the payment was refunded."
      : effectivePaymentStatus === "refund_pending"
        ? "This reservation was cancelled. Its refund is in progress."
        : effectivePaymentStatus === "refund_failed"
          ? "This reservation was cancelled, but the refund failed. Please contact REPPD support."
          : ["cancelled", "declined"].includes(booking.status)
            ? "The reservation is cancelled. The payment status is being checked."
            : "";

  return (
    <div className={`${styles.page} payment-success-page`}>
      <section className="payment-success-content">
        <p className="eyebrow">
          {effectivePaymentStatus === "refunded"
            ? "PAYMENT REFUNDED"
            : effectivePaymentStatus === "refund_pending"
              ? "REFUND IN PROGRESS"
              : effectivePaymentStatus === "refund_failed"
                ? "REFUND FAILED"
                : "PAYMENT CONFIRMED"}
        </p>
        <h1 className="payment-success-title">
          {effectivePaymentStatus === "refunded" || effectivePaymentStatus === "refund_pending" || effectivePaymentStatus === "refund_failed"
            ? "Payment update."
            : ["cancelled", "declined"].includes(booking.status)
              ? "Reservation cancelled."
              : "You’re booked in"}
        </h1>
        {paymentCopy && <p className="payment-success-copy">{paymentCopy}</p>}
        <div className="payment-booking-summary">
          <strong>{booking.title || "REPPD session"}</strong>
          <span>WITH {booking.athlete_name || "YOUR ATHLETE"}</span>
          <p><LocalDateTime value={booking.starts_at} /> · {money(booking.price_pence)}</p>
        </div>
        <p className="payment-success-note">Your booking time is shown in your local timezone when available.</p>
        <div className="payment-success-actions">
          {videoRoomUrl && (
            <Link className="button light" href={`/video/${booking.id}`}>
              JOIN YOUR PRIVATE VIDEO CALL ↗
            </Link>
          )}
          <Link className="button dark" href="/bookings">
            VIEW MY BOOKINGS
          </Link>
        </div>
      </section>
    </div>
  );
}
