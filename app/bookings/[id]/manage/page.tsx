import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/account";
import { cancellationRefund } from "@/lib/refund-policy";
import { money } from "@/lib/athletes";
import { LocalDateTime } from "@/components/local-time";
import { AccountForm } from "@/components/account-form";
import { changeBooking } from "@/app/book/[id]/actions";
import { RescheduleForm, RescheduleResponse } from "@/components/reschedule-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manage booking" };

export default async function ManageBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { client, user } = await requireAccount();
  const { id } = await params;
  const { data: booking } = await client
    .from("bookings")
    .select("id,title,starts_at,ends_at,created_at,price_pence,status,payment_status,athlete_id,runner_id,athlete_name,runner_name,reschedule_starts_at,reschedule_ends_at,reschedule_requested_by,video_room_name")
    .eq("id", id)
    .or(`runner_id.eq.${user.id},athlete_id.eq.${user.id}`)
    .maybeSingle();
  if (!booking) notFound();

  const isRunner = booking.runner_id === user.id;
  const canCancel = ["requested", "confirmed"].includes(booking.status)
    && Date.parse(booking.starts_at) > Date.now();
  const canReschedule = booking.status === "confirmed"
    && booking.payment_status === "paid"
    && Date.parse(booking.starts_at) > Date.now();
  const refund = isRunner
    ? cancellationRefund({
        initiatedByAthlete: false,
        startsAt: booking.starts_at,
        bookedAt: booking.created_at,
        pricePence: booking.price_pence,
      })
    : null;

  return (
    <section className="app-page app-manage-booking-page">
      <div className="app-page-heading">
        <p className="app-eyebrow">BOOKING MANAGEMENT</p>
        <h1>Manage booking</h1>
        <p>{booking.title} · {isRunner ? `with ${booking.athlete_name}` : `with ${booking.runner_name}`}</p>
        <p><LocalDateTime value={booking.starts_at} /></p>
      </div>
      <div className="app-panel app-booking-panel manage-booking-panel">
        <h2>Cancellation and refund terms</h2>
        {isRunner ? (
          <>
            <p>You can cancel for a full refund within one hour of booking. After that, cancellations made at least 24 hours before the session also receive a full refund.</p>
            <p>If you cancel less than 24 hours before the session, up to £10 is retained as cancellation compensation and paid to the athlete. REPPD takes no platform commission on that amount, and the fee cannot exceed what you paid.</p>
            {!["paid", "refund_pending", "refunded"].includes(booking.payment_status) && (
              <p>No payment has been collected for this booking yet, so there is currently no refund or cancellation fee to apply.</p>
            )}
            {refund && ["paid", "refund_pending", "refunded"].includes(booking.payment_status) && (
              <p className="manage-booking-refund" role="status">
                If you cancel now: {money(refund.amountPence)} refund
                {refund.cancellationFeePence > 0 ? ` and ${money(refund.cancellationFeePence)} paid to the athlete.` : "."}
              </p>
            )}
          </>
        ) : (
          <>
            <p>If you cancel or decline this booking, the runner receives a full refund.</p>
            <p>For a paid runner cancellation, they receive a full refund within one hour of booking or at least 24 hours before the session. Inside 24 hours, up to £10 is paid to you as cancellation compensation, with no REPPD platform commission.</p>
          </>
        )}
        {canReschedule && (
          <div className="manage-booking-reschedule">
            <h2>Change the session time</h2>
            {booking.reschedule_requested_by && booking.reschedule_starts_at ? (
              <>
                <p>
                  {booking.reschedule_requested_by === user.id
                    ? "Your time change request is awaiting the other participant: "
                    : "A new time has been proposed: "}
                  <LocalDateTime value={booking.reschedule_starts_at} />
                </p>
                {booking.reschedule_requested_by !== user.id && (
                  <>
                    <RescheduleResponse bookingId={booking.id} accept />
                    <RescheduleResponse bookingId={booking.id} accept={false} />
                  </>
                )}
              </>
            ) : (
              <RescheduleForm bookingId={booking.id} />
            )}
          </div>
        )}
        {canCancel && (
          <AccountForm action={changeBooking} submit="Cancel reservation">
            <input type="hidden" name="id" value={booking.id} />
            <input type="hidden" name="status" value="cancelled" />
          </AccountForm>
        )}
        {!canCancel && <p>This booking can no longer be cancelled here.</p>}
        <Link className="manage-booking-back" href="/bookings">Back to bookings</Link>
      </div>
    </section>
  );
}
