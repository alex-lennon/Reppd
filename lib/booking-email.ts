import { money } from "@/lib/athletes";
import { ukLabel } from "@/lib/booking";

type BookingEmail = {
  id: string;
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

type EmailAttachment = { filename: string; content: Buffer; contentType: string };

async function sendEmail(to: string, subject: string, html: string, text?: string, attachments: EmailAttachment[] = [], requireCertainOutcome = false) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: emailFrom(), to: [to], subject, html,
      ...(text ? { text } : {}),
      ...(attachments.length ? { attachments: attachments.map(({ filename, content, contentType }) => ({ filename, content: content.toString("base64"), content_type: contentType })) } : {}),
    }),
  });
  if (requireCertainOutcome && !response.ok &&
    (response.status >= 500 || [408, 409, 425].includes(response.status))) {
    throw new Error("Email delivery outcome is uncertain");
  }
  return response.ok;
}

type EmailDetail = { label: string; value: string };
type BrandedEmail = {
  preview: string;
  title: string;
  greeting: string;
  paragraphs: string[];
  details?: EmailDetail[];
  preformatted?: string;
  actions?: { label: string; href: string }[];
};

function brandedEmail({ preview, title, greeting, paragraphs, details = [], preformatted, actions = [] }: BrandedEmail) {
  const mono = "'Courier New', Courier, monospace";
  const rows = details.map(({ label, value }) =>
    `<tr><td style="padding:12px 0;border-bottom:1px solid #383838;color:#a8a8a8;font:11px Arial,sans-serif;letter-spacing:1px;vertical-align:top;">${escapeHtml(label.toUpperCase())}</td><td style="padding:12px 0;border-bottom:1px solid #383838;color:#fff;font:15px Arial,sans-serif;text-align:right;">${escapeHtml(value)}</td></tr>`,
  ).join("");
  const paragraphsHtml = paragraphs.map((paragraph) =>
    `<p style="margin:0 0 18px;color:#fff;font:16px/1.65 ${mono};text-align:center;">${escapeHtml(paragraph)}</p>`,
  ).join("");
  const actionsHtml = actions.length
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;"><tr>${actions.map(({ label, href }) => `<td align="center" style="padding:0 6px 12px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:17px 22px;background:#fff;color:#000;font:700 13px ${mono};letter-spacing:.3px;text-decoration:none;text-transform:uppercase;">${escapeHtml(label)}&nbsp;&nbsp;→</a></td>`).join("")}</tr></table>`
    : "";
  const logo = `${siteUrl()}/images/reppd-crt-gold.png`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head><body style="margin:0;padding:0;background:#000;color:#fff;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preview)}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#000" style="width:100%;background:#000;"><tr><td align="center" style="padding:32px 16px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;"><tr><td align="center" style="padding:0 0 42px;"><img src="${logo}" width="220" alt="REPPD" style="display:block;width:220px;max-width:60%;height:auto;border:0;"></td></tr><tr><td align="center" style="padding:0 12px 28px;"><h1 style="margin:0;color:#fff;font:700 34px/1.25 ${mono};text-align:center;">${escapeHtml(title)}</h1></td></tr><tr><td align="center" style="padding:0 24px 22px;"><p style="margin:0;color:#fff;font:17px/1.6 ${mono};text-align:center;">${escapeHtml(greeting)}</p></td></tr><tr><td align="center" style="padding:0 24px 14px;">${paragraphsHtml}</td></tr>${details.length ? `<tr><td style="padding:0 24px 28px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rows}</table></td></tr>` : ""}${preformatted ? `<tr><td style="padding:0 24px 28px;"><div style="color:#fff;font:15px/1.7 ${mono};white-space:pre-wrap;">${escapeHtml(preformatted)}</div></td></tr>` : ""}<tr><td align="center" style="padding:4px 12px 34px;">${actionsHtml}</td></tr><tr><td align="center" style="padding:26px 16px 32px;border-top:1px solid #fff;color:#fff;font:14px/1.8 ${mono};text-align:center;"><p style="margin:0 0 8px;">REPPD</p><a href="${siteUrl()}" style="color:#fff;text-decoration:underline;">reppd.xyz</a></td></tr></table></td></tr></table></body></html>`;
  const text = [title, greeting, ...paragraphs, ...details.map(({ label, value }) => `${label}: ${value}`), preformatted, ...actions.map(({ label, href }) => `${label}: ${href}`)].filter(Boolean).join("\n\n");
  return { html, text };
}

function sendBrandedEmail(to: string, subject: string, content: BrandedEmail, attachments: EmailAttachment[] = [], requireCertainOutcome = false) {
  const message = brandedEmail(content);
  return sendEmail(to, subject, message.html, message.text, attachments, requireCertainOutcome);
}

export async function sendWeeklyTrainingPlanEmail(to:string, runnerName:string, planTitle:string, weekNumber:number, sessions:{day:string;period:string;title:string;details:string}[], requireCertainOutcome = false) {
  const plan = sessions.map(s => `${s.day} · ${s.period}: ${s.title}${s.details ? `\n${s.details}` : ""}`).join("\n\n") || "No workouts have been added for this week yet.";
  return sendBrandedEmail(to, `Your REPPD training plan — Week ${weekNumber}`, {
    preview: `Your upcoming training week for ${planTitle} is ready.`,
    title: `Your training plan. Week ${weekNumber}.`,
    greeting: `Hi ${runnerName},`,
    paragraphs: [`Here is your upcoming week for ${planTitle}.`],
    preformatted: plan,
    actions: [{ label: "OPEN YOUR TRAINING PLAN", href: `${siteUrl()}/training-plans` }],
  }, [], requireCertainOutcome);
}

function makeCallSummaryPdf(title: string, athleteName: string, runnerName: string, summary: string) {
  const clean = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e\n]/g, " ");
  const wrap = (value: string, width: number) => {
    const result: string[] = [];
    for (const paragraph of clean(value).split(/\r?\n/)) {
      if (!paragraph.trim()) { result.push(""); continue; }
      let line = "";
      for (const word of paragraph.trim().split(/\s+/)) {
        if (word.length > width) {
          if (line) { result.push(line); line = ""; }
          for (let index = 0; index < word.length; index += width) result.push(word.slice(index, index + width));
        } else if (!line) line = word;
        else if (`${line} ${word}`.length <= width) line += ` ${word}`;
        else { result.push(line); line = word; }
      }
      if (line) result.push(line);
    }
    return result;
  };
  const lines = [
    { text: "REPPD", size: 21, leading: 28 },
    { text: "CALL SUMMARY", size: 10, leading: 19 },
    { text: "", size: 10, leading: 12 },
    ...wrap(`Session: ${title}`, 86).map((text) => ({ text, size: 11, leading: 16 })),
    ...wrap(`Athlete: ${athleteName}`, 86).map((text) => ({ text, size: 11, leading: 16 })),
    ...wrap(`Runner: ${runnerName}`, 86).map((text) => ({ text, size: 11, leading: 16 })),
    { text: "", size: 10, leading: 8 },
    { text: "AI NOTES", size: 11, leading: 18 },
    ...wrap(summary, 86).map((text) => ({ text, size: 11, leading: 15 })),
  ];
  const linesPerPage = 46;
  const pages: typeof lines[] = [];
  for (let index = 0; index < lines.length; index += linesPerPage) pages.push(lines.slice(index, index + linesPerPage));
  const escapePdf = (value: string) => value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const objects: Buffer[] = [];
  const addObject = (body: Buffer | string) => { objects.push(Buffer.isBuffer(body) ? body : Buffer.from(body, "ascii")); return objects.length; };
  addObject("<< /Type /Catalog /Pages 2 0 R >>");
  addObject(""); // Filled with the page tree after page objects are assigned.
  addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const pageIds: number[] = [];
  const pageContents: { pageId: number; contentId: number; content: Buffer }[] = [];
  for (const [pageIndex, pageLines] of pages.entries()) {
    const pageId = objects.length + 1;
    const contentId = pageId + 1;
    pageIds.push(pageId);
    let y = 748;
    const text = pageLines.map((line) => {
      const operation = `BT /F1 ${line.size} Tf 54 ${y} Td (${escapePdf(line.text)}) Tj ET\n`;
      y -= line.leading;
      return operation;
    }).join("");
    const pageNumber = `BT /F1 9 Tf 520 30 Td (Page ${pageIndex + 1} of ${pages.length}) Tj ET\n`;
    const content = Buffer.from(`0 0 0 rg 0 0 612 792 re f\n1 1 1 rg\n${text}${pageNumber}`, "ascii");
    pageContents.push({ pageId, contentId, content });
    addObject("");
    addObject("");
  }
  objects[1] = Buffer.from(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`, "ascii");
  for (const { pageId, contentId, content } of pageContents) {
    objects[pageId - 1] = Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`, "ascii");
    objects[contentId - 1] = Buffer.concat([Buffer.from(`<< /Length ${content.length} >>\nstream\n`, "ascii"), content, Buffer.from("endstream", "ascii")]);
  }
  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n%âãÏÓ\n", "latin1")];
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(chunks.reduce((length, chunk) => length + chunk.length, 0));
    chunks.push(Buffer.from(`${index + 1} 0 obj\n`, "ascii"), object, Buffer.from("\nendobj\n", "ascii"));
  }
  const xrefOffset = chunks.reduce((length, chunk) => length + chunk.length, 0);
  chunks.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`, "ascii"));
  return Buffer.concat(chunks);
}

export async function sendCallSummaryEmail({
  to,
  recipientName,
  runnerName,
  athleteName,
  recipientIsAthlete,
  title,
  summary,
}: {
  to: string;
  recipientName: string;
  runnerName: string;
  athleteName: string;
  recipientIsAthlete: boolean;
  title: string;
  summary: string;
}) {
  const pdf = makeCallSummaryPdf(title, athleteName, runnerName, summary);
  return sendBrandedEmail(
    to,
    `Your REPPD call notes — ${athleteName}`,
    {
      preview: `Your notes from your call with ${athleteName} are ready.`,
      title: "Your call notes.",
      greeting: `Hi ${recipientName},`,
      paragraphs: [recipientIsAthlete
        ? `Here are the AI meeting notes from your REPPD session with ${runnerName} for ${title}.`
        : `Thanks for speaking with ${athleteName} on REPPD. Here are the AI meeting notes for ${title}.`],
      preformatted: summary,
      actions: [{ label: "OPEN YOUR BOOKINGS", href: `${siteUrl()}/bookings` }],
    },
    [{ filename: "REPPD-Call-Summary.pdf", content: pdf, contentType: "application/pdf" }],
  );
}

export async function sendBookingConfirmationEmails(
  booking: BookingEmail,
  buyerEmail: string,
  athleteEmail: string,
) {
  const duration = Math.round((new Date(booking.ends_at).getTime() - new Date(booking.starts_at).getTime()) / 60000);
  const date = `${ukLabel(booking.starts_at)} (UK time)`;
  const calendarUrl = new URL("/api/calendar", siteUrl());
  calendarUrl.searchParams.set("title", `${booking.title} with ${booking.athlete_name}`);
  calendarUrl.searchParams.set("start", booking.starts_at);
  calendarUrl.searchParams.set("end", booking.ends_at);
  calendarUrl.searchParams.set("description", `REPPD session with ${booking.athlete_name}. Join the private video call: ${booking.video_room_url}`);
  calendarUrl.searchParams.set("location", booking.video_room_url);
  const details = (otherPersonLabel: "Athlete" | "Runner", otherPersonName: string): EmailDetail[] => [
    { label: "Session", value: booking.title },
    { label: otherPersonLabel, value: otherPersonName },
    { label: "Date and time", value: date },
    { label: "Duration", value: `${duration} minutes` },
    { label: "Amount paid", value: money(booking.price_pence) },
  ];
  const commonActions = [
    { label: "JOIN VIDEO CALL", href: `${siteUrl()}/video/${booking.id}` },
    { label: "ADD TO CALENDAR", href: calendarUrl.toString() },
  ];
  const buyer = sendBrandedEmail(buyerEmail, `REPPD booking confirmed — ${booking.athlete_name}`, {
    preview: `Your session with ${booking.athlete_name} is confirmed.`,
    title: "Your booking is confirmed.",
    greeting: `Hi ${booking.runner_name}, your session with ${booking.athlete_name} is confirmed.`,
    paragraphs: [],
    details: details("Athlete", booking.athlete_name),
    actions: commonActions,
  });
  const athlete = sendBrandedEmail(athleteEmail, `New REPPD booking — ${booking.runner_name}`, {
    preview: `You have a new booking with ${booking.runner_name}.`,
    title: "You have a new booking.",
    greeting: `Hi ${booking.athlete_name}, you have a new booking with ${booking.runner_name}.`,
    paragraphs: ["This booking is confirmed immediately. You can cancel or decline it from your athlete dashboard; the buyer will receive a full refund."],
    details: details("Runner", booking.runner_name),
    actions: commonActions,
  });
  const results = await Promise.all([buyer, athlete]);
  return results.every(Boolean);
}

export async function sendBookingReminderEmails(
  booking: BookingEmail,
  buyerEmail: string,
  athleteEmail: string,
) {
  const details = bookingDetails(booking);
  const common = {
    preview: `Your REPPD call is coming up with ${booking.athlete_name}.`,
    title: "Your call is coming up.",
    paragraphs: ["Your REPPD session is coming up.", "Your private video call link will be available in your REPPD account 15 minutes before the session."],
    details,
    actions: [{ label: "OPEN YOUR REPPD ACCOUNT", href: `${siteUrl()}/bookings` }],
  };
  const buyer = sendBrandedEmail(
    buyerEmail,
    "REPPD reminder — your call with " + booking.athlete_name,
    { ...common, greeting: `Hi ${booking.runner_name},` },
  );
  const athlete = sendBrandedEmail(
    athleteEmail,
    "REPPD reminder — call with " + booking.runner_name,
    { ...common, preview: `Your REPPD call with ${booking.runner_name} is coming up.`, greeting: `Hi ${booking.athlete_name},` },
  );
  const results = await Promise.all([buyer, athlete]);
  return results.every(Boolean);
}

function bookingDetails(booking: BookingNotification): EmailDetail[] {
  return [
    { label: "Session", value: booking.title },
    { label: "Athlete", value: booking.athlete_name },
    { label: "Date and time", value: `${ukLabel(booking.starts_at)} (UK time)` },
    { label: "Duration", value: `${Math.round((new Date(booking.ends_at).getTime() - new Date(booking.starts_at).getTime()) / 60000)} minutes` },
  ];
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
  const buyer = sendBrandedEmail(
    buyerEmail,
    `REPPD reservation ${action} — ${booking.athlete_name}`,
    {
      preview: `Your REPPD reservation with ${booking.athlete_name} has been ${action}.`,
      title: `Reservation ${action}.`,
      greeting: `Hi ${booking.runner_name},`,
      paragraphs: [`Your REPPD reservation with ${booking.athlete_name} has been ${action}.`, refund],
      details,
      actions: [{ label: "OPEN YOUR REPPD ACCOUNT", href: `${siteUrl()}/bookings` }],
    },
  );
  const athlete = sendBrandedEmail(
    athleteEmail,
    `REPPD reservation ${action} — ${booking.runner_name}`,
    {
      preview: `The REPPD reservation with ${booking.runner_name} has been ${action}.`,
      title: `Reservation ${action}.`,
      greeting: `Hi ${booking.athlete_name},`,
      paragraphs: [`The REPPD reservation with ${booking.runner_name} has been ${action} by the ${initiatedBy}.`, refund],
      details,
      actions: [{ label: "OPEN YOUR REPPD ACCOUNT", href: `${siteUrl()}/bookings` }],
    },
  );
  return (await Promise.all([buyer, athlete])).every(Boolean);
}

export async function sendRescheduleEmail(
  to: string,
  recipientName: string,
  otherName: string,
  title: string,
  startsAt: string,
  kind: "request" | "accepted" | "declined",
) {
  const message = kind === "request"
    ? `${otherName} has asked to move your session to the time below. Your current booking remains in place until you respond.`
    : kind === "accepted"
      ? `Your session time has been changed as requested by ${otherName}.`
      : `${otherName} declined the proposed time. Your original booking is still in place.`;
  return sendBrandedEmail(to, `REPPD time change ${kind} — ${title}`, {
    preview: message,
    title: kind === "request" ? "Time change requested." : `Time change ${kind}.`,
    greeting: `Hi ${recipientName},`,
    paragraphs: [message],
    details: [
      { label: "Session", value: title },
      { label: "Proposed time", value: `${ukLabel(startsAt)} (UK time)` },
    ],
    actions: [{ label: "OPEN YOUR BOOKINGS", href: `${siteUrl()}/bookings` }],
  });
}

export async function sendBookingExpiredEmails(
  booking: BookingNotification,
  buyerEmail: string,
  athleteEmail: string,
) {
  const details = bookingDetails(booking);
  const buyer = sendBrandedEmail(
    buyerEmail,
    `REPPD reservation expired — ${booking.athlete_name}`,
    {
      preview: "Your REPPD reservation expired because it was not confirmed in time.",
      title: "Reservation expired.",
      greeting: `Hi ${booking.runner_name},`,
      paragraphs: ["Your reservation expired because the athlete did not confirm it in time.", "If a payment was taken, any refund will be shown in your account."],
      details,
      actions: [{ label: "OPEN YOUR REPPD ACCOUNT", href: `${siteUrl()}/bookings` }],
    },
  );
  const athlete = sendBrandedEmail(
    athleteEmail,
    `REPPD reservation expired — ${booking.runner_name}`,
    {
      preview: `The REPPD reservation with ${booking.runner_name} expired.`,
      title: "Reservation expired.",
      greeting: `Hi ${booking.athlete_name},`,
      paragraphs: [`The REPPD reservation with ${booking.runner_name} expired because it was not confirmed in time.`],
      details,
      actions: [{ label: "OPEN YOUR REPPD ACCOUNT", href: `${siteUrl()}/bookings` }],
    },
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
  return sendBrandedEmail(
    buyerEmail,
    `REPPD payment ${reason} — ${booking.athlete_name}`,
    {
      preview: message,
      title: reason === "expired" ? "Payment session expired." : "Payment failed.",
      greeting: `Hi ${booking.runner_name},`,
      paragraphs: [message],
      details: bookingDetails(booking),
      actions: [{ label: "RETURN TO YOUR ACCOUNT", href: `${siteUrl()}/bookings` }],
    },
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
  return sendBrandedEmail(
    buyerEmail,
    `REPPD refund ${status === "refunded" ? "completed" : "needs attention"} — ${booking.athlete_name}`,
    {
      preview: message,
      title: status === "refunded" ? "Your refund is complete." : "Your refund needs attention.",
      greeting: `Hi ${booking.runner_name},`,
      paragraphs: [message],
      details: bookingDetails(booking),
      actions: [{ label: "OPEN YOUR REPPD ACCOUNT", href: `${siteUrl()}/bookings` }],
    },
  );
}
