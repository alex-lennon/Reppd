import { adminClient } from "@/lib/supabase/admin";
import { sendBookingCancellationEmails, sendBookingExpiredEmails, sendPaymentIssueEmail, sendRefundUpdateEmail, sendRescheduleEmail } from "@/lib/booking-email";

type BookingNotification = {
  id: string; title: string; starts_at: string; ends_at: string; price_pence: number;
  athlete_name: string; runner_name: string; runner_id: string; athlete_id: string;
  refunded_amount_pence?: number | null; cancellation_email_sent_at?: string | null;
  expiration_email_sent_at?: string | null; payment_issue_email_sent_at?: string | null;
  refund_email_sent_at?: string | null;
};

async function participants(booking: BookingNotification) {
  const db = adminClient();
  const [{ data: buyer }, { data: athlete }] = await Promise.all([db.auth.admin.getUserById(booking.runner_id), db.auth.admin.getUserById(booking.athlete_id)]);
  if (!buyer.user?.email || !athlete.user?.email) return null;
  return { buyerEmail: buyer.user.email, athleteEmail: athlete.user.email };
}

export async function notifyBookingCancellation(booking: BookingNotification, status: "cancelled" | "declined", initiatedBy: "buyer" | "athlete") {
  if (booking.cancellation_email_sent_at) return false;
  const emails = await participants(booking); if (!emails) return false;
  const sent = await sendBookingCancellationEmails(booking, emails.buyerEmail, emails.athleteEmail, status, initiatedBy); if (!sent) return false;
  await adminClient().from("bookings").update({ cancellation_email_sent_at: new Date().toISOString() }).eq("id", booking.id).is("cancellation_email_sent_at", null);
  return true;
}

export async function notifyReschedule(
  booking: BookingNotification,
  recipientId: string,
  otherId: string,
  startsAt: string,
  kind: "request" | "accepted" | "declined",
) {
  const db = adminClient();
  const [{ data: recipient }, { data: other }] = await Promise.all([
    db.auth.admin.getUserById(recipientId),
    db.auth.admin.getUserById(otherId),
  ]);
  if (!recipient.user?.email || !other.user?.email) return false;
  const recipientName = recipientId === booking.runner_id ? booking.runner_name : booking.athlete_name;
  const otherName = otherId === booking.runner_id ? booking.runner_name : booking.athlete_name;
  return sendRescheduleEmail(recipient.user.email, recipientName, otherName, booking.title, startsAt, kind);
}

export async function notifyBookingExpired(booking: BookingNotification) {
  if (booking.expiration_email_sent_at) return false;
  const emails = await participants(booking); if (!emails) return false;
  const sent = await sendBookingExpiredEmails(booking, emails.buyerEmail, emails.athleteEmail); if (!sent) return false;
  await adminClient().from("bookings").update({ expiration_email_sent_at: new Date().toISOString() }).eq("id", booking.id).is("expiration_email_sent_at", null);
  return true;
}

export async function notifyPaymentIssue(booking: BookingNotification, reason: "failed" | "expired") {
  if (booking.payment_issue_email_sent_at) return false;
  const emails = await participants(booking); if (!emails) return false;
  const sent = await sendPaymentIssueEmail(booking, emails.buyerEmail, reason); if (!sent) return false;
  await adminClient().from("bookings").update({ payment_issue_email_sent_at: new Date().toISOString() }).eq("id", booking.id).is("payment_issue_email_sent_at", null);
  return true;
}

export async function notifyRefundUpdate(booking: BookingNotification, status: "refunded" | "refund_failed") {
  if (booking.refund_email_sent_at) return false;
  const emails = await participants(booking); if (!emails) return false;
  const sent = await sendRefundUpdateEmail(booking, emails.buyerEmail, status); if (!sent) return false;
  await adminClient().from("bookings").update({ refund_email_sent_at: new Date().toISOString() }).eq("id", booking.id).is("refund_email_sent_at", null);
  return true;
}
