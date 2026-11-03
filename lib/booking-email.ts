import { money } from "@/lib/athletes";
import { ukLabel } from "@/lib/booking";

type BookingEmail = {
  title: string;
  starts_at: string;
  ends_at: string;
  price_pence: number;
  athlete_name: string;
  runner_name: string;
  video_room_url: string;
};

type BookingNotification = Omit<BookingEmail, "video_room_url"> & {
  refunded_amount_pence?: number | null;
};

function siteUrl() {
  return process.env.REPPD_SITE_URL || "https://www.reppd.xyz";
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] || character);
}

function emailFrom() {
  return process.env.REPPD_EMAIL_FROM || "REPPD <noreply@auth.reppd.xyz>";
}

async function sendEmail(to: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: emailFrom(), to: [to], subject, html }),
  });
  return response.ok;
}

export async function sendCallSummaryEmail({
  to,
  runnerName,
  athleteName,
  title,
  summary,
}: {
  to: string;
  runnerName: string;
  athleteName: string;
  title: string;
  summary: string;
}) {
  const notes = escapeHtml(summary).replace(/\r?\n/g, "<br>");
  return sendEmail(
    to,
    `Your REPPD call notes — ${athleteName}`,
    `<p>Hi ${escapeHtml(runnerName)},</p><p>Thanks for speaking with ${escapeHtml(athleteName)} on REPPD. Here are the AI meeting notes for <strong>${escapeHtml(title)}</strong>:</p><div>${notes}</div><p>You can also review your session in your <a href="${siteUrl()}/bookings">REPPD bookings</a>.</p><p>Thanks,<br>REPPD</p>`,
  );
}

export async function sendBookingConfirmationEmails(
  booking: BookingEmail,
  buyerEmail: string,
  athleteEmail: string,
) {
  const details = `<p><strong>Session:</strong> ${booking.title}<br><strong>Athlete:</strong> ${booking.athlete_name}<br><strong>Date and time:</strong> ${ukLabel(booking.starts_at)} (UK time)<br><strong>Duration:</strong> ${Math.round((new Date(booking.ends_at).getTime() - new Date(booking.starts_at).getTime()) / 60000)} minutes<br><strong>Amount paid:</strong> ${money(booking.price_pence)}</p>`;
  const link = `<p><a href="${booking.video_room_url}">Join your private video call →</a></p>`;
  const dashboard = `<p><a href="${siteUrl()}/dashboard">Open your REPPD account →</a></p>`;
  const buyer = sendEmail(
    buyerEmail,
    `REPPD booking confirmed — ${booking.athlete_name}`,
    `<p>Hi ${booking.runner_name},</p><p>Your REPPD booking is confirmed.</p>${details}${link}${dashboard}<p>Your athlete can cancel or decline the booking. If that happens, you will receive a full refund.</p><p>Thanks,<br>REPPD</p>`,
  );
  const athlete = sendEmail(
    athleteEmail,
    `New REPPD booking — ${booking.runner_name}`,
    `<p>Hi ${booking.athlete_name},</p><p>You have a new REPPD booking.</p>${details.replace(booking.athlete_name, booking.runner_name).replace(`<strong>Athlete:</strong> ${booking.runner_name}`, `<strong>Runner:</strong> ${booking.runner_name}`)}${link}${dashboard}<p>This booking is confirmed immediately. You can cancel or decline it from your athlete dashboard; the buyer will receive a full refund.</p><p>Thanks,<br>REPPD</p>`,
  );
  const results = await Promise.all([buyer, athlete]);
  return results.every(Boolean);
}

export async function sendBookingReminderEmails(
  booking: BookingEmail,
  buyerEmail: string,
  athleteEmail: string,
) {
  const details = "<p><strong>Session:</strong> " + booking.title + "<br><strong>Date and time:</strong> " + ukLabel(booking.starts_at) + " (UK time)<br><strong>Duration:</strong> " + Math.round((new Date(booking.ends_at).getTime() - new Date(booking.starts_at).getTime()) / 60000) + " minutes</p>";
  const dashboard = "<p><a href='" + siteUrl() + "/dashboard'>Open your REPPD account →</a></p>";
  const buyer = sendEmail(
    buyerEmail,
    "REPPD reminder — your call with " + booking.athlete_name,
    "<p>Hi " + booking.runner_name + ",</p><p>Your REPPD call is coming up.</p>" + details + dashboard + "<p>Your private join link is available in your REPPD account.</p><p>Thanks,<br>REPPD</p>",
  );
  const athlete = sendEmail(
    athleteEmail,
    "REPPD reminder — call with " + booking.runner_name,
    "<p>Hi " + booking.athlete_name + ",</p><p>Your REPPD call is coming up.</p>" + details + dashboard + "<p>Your private join link is available in your REPPD account.</p><p>Thanks,<br>REPPD</p>",
  );
  const results = await Promise.all([buyer, athlete]);
  return results.every(Boolean);
}

function bookingDetails(booking: BookingNotification) {
  return `<p><strong>Session:</strong> ${booking.title}<br><strong>Athlete:</strong> ${booking.athlete_name}<br><strong>Date and time:</strong> ${ukLabel(booking.starts_at)} (UK time)<br><strong>Duration:</strong> ${Math.round((new Date(booking.ends_at).getTime() - new Date(booking.starts_at).getTime()) / 60000)} minutes</p>`;
}

export async function sendBookingCancellationEmails(
  booking: BookingNotification,
  buyerEmail: string,
  athleteEmail: string,
  status: "cancelled" | "declined",
  initiatedBy: "buyer" | "athlete",
) {
  const action = status === "declined" ? "declined" : "cancelled";
  const refund = booking.refunded_amount_pence === null || booking.refunded_amount_pence === undefined
    ? "The refund status is available in your REPPD account."
    : `Refund amount: ${money(booking.refunded_amount_pence)}.`;
  const details = bookingDetails(booking);
  const buyer = sendEmail(
    buyerEmail,
    `REPPD reservation ${action} — ${booking.athlete_name}`,
    `<p>Hi ${booking.runner_name},</p><p>Your REPPD reservation with ${booking.athlete_name} has been ${action}.</p>${details}<p>${refund}</p><p><a href="${siteUrl()}/dashboard">Open your REPPD account →</a></p><p>Thanks,<br>REPPD</p>`,
  );
  const athlete = sendEmail(
    athleteEmail,
    `REPPD reservation ${action} — ${booking.runner_name}`,
    `<p>Hi ${booking.athlete_name},</p><p>The REPPD reservation with ${booking.runner_name} has been ${action} by the ${initiatedBy}.</p>${details}<p>${refund}</p><p><a href="${siteUrl()}/dashboard">Open your REPPD account →</a></p><p>Thanks,<br>REPPD</p>`,
  );
  return (await Promise.all([buyer, athlete])).every(Boolean);
}

export async function sendBookingExpiredEmails(
  booking: BookingNotification,
  buyerEmail: string,
  athleteEmail: string,
) {
  const details = bookingDetails(booking);
  const buyer = sendEmail(
    buyerEmail,
    `REPPD reservation expired — ${booking.athlete_name}`,
    `<p>Hi ${booking.runner_name},</p><p>Your REPPD reservation expired because the athlete did not confirm it in time.</p>${details}<p>If a payment was taken, any refund will be shown in your account.</p><p><a href="${siteUrl()}/dashboard">Open your REPPD account →</a></p><p>Thanks,<br>REPPD</p>`,
  );
  const athlete = sendEmail(
    athleteEmail,
    `REPPD reservation expired — ${booking.runner_name}`,
    `<p>Hi ${booking.athlete_name},</p><p>The REPPD reservation with ${booking.runner_name} expired because it was not confirmed in time.</p>${details}<p><a href="${siteUrl()}/dashboard">Open your REPPD account →</a></p><p>Thanks,<br>REPPD</p>`,
  );
  return (await Promise.all([buyer, athlete])).every(Boolean);
}

export async function sendPaymentIssueEmail(
  booking: BookingNotification,
  buyerEmail: string,
  reason: "failed" | "expired",
) {
  const message = reason === "expired"
    ? "Your payment session expired before payment was completed. No payment was recorded."
    : "Your payment could not be completed. No confirmed booking was created.";
  return sendEmail(
    buyerEmail,
    `REPPD payment ${reason} — ${booking.athlete_name}`,
    `<p>Hi ${booking.runner_name},</p><p>${message}</p>${bookingDetails(booking)}<p><a href="${siteUrl()}/dashboard">Return to your REPPD account →</a></p><p>Thanks,<br>REPPD</p>`,
  );
}

export async function sendRefundUpdateEmail(
  booking: BookingNotification,
  buyerEmail: string,
  status: "refunded" | "refund_failed",
) {
  const message = status === "refunded"
    ? `Your refund of ${money(booking.refunded_amount_pence ?? booking.price_pence)} has been completed.`
    : "Stripe could not complete your refund. Please contact REPPD support.";
  return sendEmail(
    buyerEmail,
    `REPPD refund ${status === "refunded" ? "completed" : "needs attention"} — ${booking.athlete_name}`,
    `<p>Hi ${booking.runner_name},</p><p>${message}</p>${bookingDetails(booking)}<p><a href="${siteUrl()}/dashboard">Open your REPPD account →</a></p><p>Thanks,<br>REPPD</p>`,
  );
}
