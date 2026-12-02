import { requireAccount } from "@/lib/account";
import { ukLabel } from "@/lib/booking";
import { money } from "@/lib/athletes";
import { AccountForm } from "./account-form";
import { changeBooking } from "@/app/book/[id]/actions";
import { payForBooking } from "@/app/payments/actions";
import { adminClient } from "@/lib/supabase/admin";
import { stripeClient } from "@/lib/stripe";
import { paymentStatusMessage } from "@/lib/payment-status";
import { LocalDateTime } from "./local-time";
import { cancellationRefund } from "@/lib/refund-policy";
import { RescheduleForm, RescheduleResponse } from "@/components/reschedule-form";
import {
  ensureBookingConfirmationEmail,
  ensureBookingVideoRoom,
} from "@/lib/booking-video";
type BookingPerspective = "runner" | "athlete";

export async function BookingList({
  perspective,
  callsOnly = false,
}: {
  perspective: BookingPerspective;
  callsOnly?: boolean;
}) {
  const { client, user } = await requireAccount();
  const bookingColumn = perspective === "athlete" ? "athlete_id" : "runner_id";
  const { data: bookings, error } = await client
    .from("bookings")
    .select("*")
    .eq(bookingColumn, user.id)
    .order("starts_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Your reservations could not be loaded.");
  const reconciledBookings = await Promise.all(
    (bookings || []).map(async (booking) => {
      let paymentStatus = booking.payment_status;
      if (
        perspective === "runner" &&
        !["paid", "refund_pending", "refunded", "refund_failed"].includes(
          paymentStatus,
        ) &&
        booking.stripe_checkout_session_id
      ) {
        try {
          const session = await stripeClient().checkout.sessions.retrieve(
            booking.stripe_checkout_session_id,
          );
          if (
            session.payment_status === "paid" &&
            session.metadata?.booking_id === booking.id
          ) {
            await adminClient()
              .from("bookings")
              .update({
                payment_status: "paid",
                stripe_payment_intent_id:
                  typeof session.payment_intent === "string"
                    ? session.payment_intent
                    : null,
                paid_at: new Date().toISOString(),
              })
              .eq("id", booking.id)
              .eq("runner_id", user.id);
            paymentStatus = "paid";
          }
        } catch {
          // Keep the stored status if Stripe is temporarily unavailable.
        }
      }
      if (
        booking.status === "confirmed" &&
        paymentStatus === "paid" &&
        !booking.video_room_url
      ) {
        try {
          const video = await ensureBookingVideoRoom(booking);
          await ensureBookingConfirmationEmail(
            { ...booking, ...video },
            video?.video_room_url || booking.video_room_url,
          );
          return {
            ...booking,
            payment_status: paymentStatus,
            ...video,
          };
        } catch {
          // Keep the booking visible if Daily is temporarily unavailable.
        }
      }
      if (booking.status === "confirmed" && paymentStatus === "paid" && booking.video_room_url) {
        try {
          await ensureBookingConfirmationEmail(booking, booking.video_room_url);
        } catch {
          // Keep the booking visible if email delivery is temporarily unavailable.
        }
      }
      return { ...booking, payment_status: paymentStatus };
    }),
  );
  const visibleBookings = callsOnly
    ? reconciledBookings.filter((booking) =>
        booking.status === "confirmed" &&
        booking.payment_status === "paid" &&
        Date.parse(booking.ends_at) > Date.now(),
      )
    : reconciledBookings;
  return (
    <section>
      <h2>
        {callsOnly
          ? "Upcoming calls"
          : perspective === "athlete"
          ? "Bookings for your sessions"
          : "Your bookings"}
      </h2>
      <p>
        {callsOnly
          ? "Paid, confirmed video sessions will appear here."
          : perspective === "athlete"
          ? "Manage confirmed sessions booked with you."
          : "Review your sessions, request a different time, or manage a cancellation."}
      </p>
      {!visibleBookings.length && (
        <p>
          {callsOnly
            ? "No upcoming calls yet."
            : perspective === "athlete"
            ? "No bookings for your sessions yet."
            : "No bookings yet. "}
          {!callsOnly && perspective === "runner" && (
            <a href="/athletes">Find your athlete ↗</a>
          )}
        </p>
      )}
      {visibleBookings.map((b) => (
        <article className="reservation-card" key={b.id}>
          <p className="eyebrow">{b.status}</p>
          <h3>{b.title}</h3>
          <p>
            <LocalDateTime value={b.starts_at} /> · {money(b.price_pence)}
          </p>
          <p>
            {perspective === "athlete"
              ? `Runner: ${b.runner_name}`
              : `Athlete: ${b.athlete_name}`}
          </p>
          {perspective === "runner" &&
            ["unpaid", "failed"].includes(b.payment_status) &&
            b.status !== "cancelled" &&
            b.status !== "declined" && (
              <AccountForm action={payForBooking} submit="Pay now ↗">
                <input type="hidden" name="id" value={b.id} />
              </AccountForm>
            )}
          <p>{paymentStatusMessage(b.payment_status, b.status)}</p>
          {b.refunded_amount_pence != null && (
            <p>Refund issued: {money(b.refunded_amount_pence)}</p>
          )}
          {b.status === "confirmed" && b.video_room_url && (
            Date.parse(b.ends_at) + 60 * 60 * 1000 <= Date.now()
              ? <p className="app-call-ended" role="status">This call has ended and can no longer be joined.</p>
              : <a href={`/video/${b.id}`}>Join private video call ↗</a>
          )}
          {b.summary_notes && (
            <div>
              <strong>AI summary</strong>
              <p style={{ whiteSpace: "pre-wrap" }}>{b.summary_notes}</p>
            </div>
          )}
          {!b.summary_notes && b.summary_status === "processing" && (
            <p role="status">AI notes are currently paused while REPPD updates its call-consent process.</p>
          )}
          {!b.summary_notes && b.summary_status === "failed" && (
            <p role="alert">
              The AI summary could not be generated. Please contact REPPD
              support if you need help.
            </p>
          )}
          {b.notes && <p style={{ whiteSpace: "pre-wrap" }}>{b.notes}</p>}
          {b.status === "confirmed" && (
            <a href={`/bookings/${b.id}/calendar`}>Download calendar event ↗</a>
          )}
          {b.status === "confirmed" && b.reschedule_requested_by && b.reschedule_starts_at && (
            <section aria-label="Time change request">
              <p>
                {b.reschedule_requested_by === user.id
                  ? "Time change request awaiting the other participant: "
                  : "Time change requested. Proposed time: "}
                <LocalDateTime value={b.reschedule_starts_at} />
              </p>
              {b.reschedule_requested_by !== user.id && new Date(b.starts_at) > new Date() && (
                <>
                  <RescheduleResponse bookingId={b.id} accept />
                  <RescheduleResponse bookingId={b.id} accept={false} />
                </>
              )}
            </section>
          )}
          {perspective === "runner" &&
            b.status === "confirmed" &&
            new Date(b.starts_at) < new Date() && (
              <p>
                <a
                  href={`mailto:alexlennon1500@gmail.com?subject=${encodeURIComponent(`REPPD athlete no-show: ${b.title}`)}`}
                >
                  Report an athlete no-show ↗
                </a>
              </p>
            )}
          {new Date(b.starts_at) > new Date() &&
            ["requested", "confirmed"].includes(b.status) && (
              <>
                {perspective === "runner" &&
                  b.status === "confirmed" &&
                  ["paid", "refund_pending", "refunded"].includes(
                    b.payment_status,
                  ) && (
                    <p>
                      Cancel now: {b.payment_status === "paid"
                        ? cancellationRefund({
                            initiatedByAthlete: false,
                            startsAt: b.starts_at,
                            pricePence: b.price_pence,
                          }).percentage === 100
                          ? "full refund"
                          : "50% refund"
                        : "refund already in progress"}
                      .
                    </p>
                  )}
                <AccountForm action={changeBooking} submit="Cancel reservation">
                  <input type="hidden" name="id" value={b.id} />
                  <input type="hidden" name="status" value="cancelled" />
                </AccountForm>
                {b.status === "confirmed" && b.payment_status === "paid" && !b.reschedule_requested_by && (
                  <RescheduleForm bookingId={b.id} />
                )}
                {perspective === "athlete" && b.status === "requested" && (
                  <>
                    <AccountForm action={changeBooking} submit="Confirm time">
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="status" value="confirmed" />
                    </AccountForm>
                    <AccountForm
                      action={changeBooking}
                      submit="Decline request"
                    >
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="status" value="declined" />
                    </AccountForm>
                  </>
                )}
              </>
            )}
        </article>
      ))}
    </section>
  );
}
