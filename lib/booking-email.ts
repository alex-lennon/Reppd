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

async function sendEmail(to: string, subject: string, html: string, text?: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: emailFrom(), to: [to], subject, html, ...(text ? { text } : {}) }),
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
  const duration = Math.round((new Date(booking.ends_at).getTime() - new Date(booking.starts_at).getTime()) / 60000);
  const date = `${ukLabel(booking.starts_at)} (UK time)`;
  const details = (otherPersonLabel: "Athlete" | "Runner", otherPersonName: string) => [
    ["SESSION", booking.title],
    [otherPersonLabel.toUpperCase(), otherPersonName],
    ["DATE & TIME", date],
    ["DURATION", `${duration} minutes`],
    ["AMOUNT PAID", money(booking.price_pence)],
  ] as const;
  const confirmation = (options: {
    recipientName: string;
    title: string;
    intro: string;
    otherPersonLabel: "Athlete" | "Runner";
    otherPersonName: string;
    note: string;
  }) => {
    const rows = details(options.otherPersonLabel, options.otherPersonName)
      .map(([label, value]) => `<tr><td style="padding:12px 0;border-bottom:1px solid #383838;color:#a8a8a8;font:11px Arial,sans-serif;letter-spacing:1px;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:12px 0;border-bottom:1px solid #383838;color:#fff;font:15px Arial,sans-serif;text-align:right;">${escapeHtml(value)}</td></tr>`)
      .join("");
    const logo = `${siteUrl()}/images/reppd-crt-gold.png`;
    const callUrl = escapeHtml(booking.video_room_url);
    const accountUrl = `${siteUrl()}/dashboard`;
    const calendarUrl = new URL("/api/calendar", siteUrl());
    calendarUrl.searchParams.set("title", `${booking.title} with ${booking.athlete_name}`);
    calendarUrl.searchParams.set("start", booking.starts_at);
    calendarUrl.searchParams.set("end", booking.ends_at);
    calendarUrl.searchParams.set("description", `REPPD session with ${booking.athlete_name}. Join the private video call: ${booking.video_room_url}`);
    calendarUrl.searchParams.set("location", booking.video_room_url);
    const name = escapeHtml(options.recipientName);
    const mono = "'Courier New', Courier, monospace";
    const rowsHtml = details(options.otherPersonLabel, options.otherPersonName)
      .map(([label, value]) => `<p style="margin:0 0 9px;color:#fff;font:16px/1.55 ${mono};"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`)
      .join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(options.title)}</title></head><body style="margin:0;padding:0;background:#000;color:#fff;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(options.intro)}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#000" style="width:100%;background:#000;"><tr><td align="center" style="padding:32px 16px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;"><tr><td align="center" style="padding:0 0 46px;"><img src="${logo}" width="220" alt="REPPD" style="display:block;width:220px;max-width:60%;height:auto;border:0;"></td></tr><tr><td align="center" style="padding:0 12px 32px;"><h1 style="margin:0;color:#fff;font:700 36px/1.25 ${mono};text-align:center;">${escapeHtml(options.title === "BOOKING CONFIRMED" ? "Your booking is confirmed." : "You have a new booking.")}</h1></td></tr><tr><td align="center" style="padding:0 24px 34px;"><p style="margin:0;color:#fff;font:18px/1.6 ${mono};text-align:center;">Hi ${name}, ${escapeHtml(options.intro)}</p></td></tr><tr><td style="padding:0 24px 22px;">${rowsHtml}</td></tr><tr><td align="center" style="padding:12px 8px 34px;"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" style="padding:0 6px;"><a href="${callUrl}" style="display:inline-block;padding:18px 22px;background:#fff;color:#000;font:700 14px ${mono};letter-spacing:.3px;text-decoration:none;text-transform:uppercase;white-space:nowrap;">JOIN VIDEO CALL&nbsp;&nbsp;→</a></td><td align="center" style="padding:0 6px;"><a href="${escapeHtml(calendarUrl.toString())}" style="display:inline-block;padding:18px 22px;background:#fff;color:#000;font:700 14px ${mono};letter-spacing:.3px;text-decoration:none;text-transform:uppercase;white-space:nowrap;">ADD TO CALENDAR&nbsp;&nbsp;→</a></td></tr></table></td></tr><tr><td align="center" style="padding:0 24px 38px;"><p style="margin:0;color:#fff;font:15px/1.6 ${mono};text-align:center;">${escapeHtml(options.note)}<br><br><a href="${accountUrl}" style="color:#fff;text-decoration:underline;">Open your REPPD account</a></p></td></tr><tr><td align="center" style="padding:28px 16px 32px;border-top:1px solid #fff;color:#fff;font:14px/1.8 ${mono};text-align:center;"><p style="margin:0 0 8px;">REPPD</p><a href="${siteUrl()}" style="color:#fff;text-decoration:underline;">reppd.xyz</a></td></tr></table></td></tr></table></body></html>`;
    const text = [
      options.title,
      `Hi ${options.recipientName}, ${options.intro}`,
      ...details(options.otherPersonLabel, options.otherPersonName).map(([label, value]) => `${label}: ${value}`),
      `Join your private video call: ${booking.video_room_url}`,
      `Add to calendar: ${calendarUrl.toString()}`,
      `Open your REPPD account: ${accountUrl}`,
      options.note,
    ].join("\n\n");
    return { html, text };
  };
  const buyerEmailContent = confirmation({
    recipientName: booking.runner_name,
    title: "BOOKING CONFIRMED",
    intro: `your session with ${booking.athlete_name} is confirmed.`,
    otherPersonLabel: "Athlete",
    otherPersonName: booking.athlete_name,
    note: "Your athlete can cancel or decline the booking. If that happens, you will receive a full refund.",
  });
  const athleteEmailContent = confirmation({
    recipientName: booking.athlete_name,
    title: "NEW BOOKING",
    intro: `you have a new booking with ${booking.runner_name}.`,
    otherPersonLabel: "Runner",
    otherPersonName: booking.runner_name,
    note: "This booking is confirmed immediately. You can cancel or decline it from your athlete dashboard; the buyer will receive a full refund.",
  });
  const buyer = sendEmail(
    buyerEmail,
    `REPPD booking confirmed — ${booking.athlete_name}`,
    buyerEmailContent.html,
    buyerEmailContent.text,
  );
  const athlete = sendEmail(
    athleteEmail,
    `New REPPD booking — ${booking.runner_name}`,
    athleteEmailContent.html,
    athleteEmailContent.text,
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
    : `Refund amount: ${money(booking.refunded_amount_pence)}.${booking.price_pence > booking.refunded_amount_pence ? ` ${money(booking.price_pence - booking.refunded_amount_pence)} was paid to the athlete as cancellation compensation.` : ""}`;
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
