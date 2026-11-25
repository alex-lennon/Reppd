import { adminClient } from "@/lib/supabase/admin";
import { ukLabel } from "@/lib/booking";

type AthleteBookingSms = {
  id: string;
  athlete_id?: string;
  athlete_name?: string;
  runner_name?: string;
  title?: string;
  starts_at?: string;
};

export function bookingSmsConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_API_KEY_SID &&
      process.env.TWILIO_API_KEY_SECRET &&
      process.env.TWILIO_MESSAGING_SERVICE_SID,
  );
}

function smsText(value: string | undefined, fallback: string, maxLength: number) {
  return (value || fallback).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

async function claimNotification(db: ReturnType<typeof adminClient>, bookingId: string) {
  const { data: inserted } = await db.from("booking_sms_notifications")
    .insert({ booking_id: bookingId, status: "processing" })
    .select("booking_id").maybeSingle();
  if (inserted) return true;

  const updateClaim = () => db.from("booking_sms_notifications")
    .update({ status: "processing", claimed_at: new Date().toISOString(), error_code: null })
    .eq("booking_id", bookingId).eq("status", "failed")
    .select("booking_id").maybeSingle();
  const { data: retryFailed } = await updateClaim();
  if (retryFailed) return true;

  const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: retryStale } = await db.from("booking_sms_notifications")
    .update({ status: "processing", claimed_at: new Date().toISOString(), error_code: null })
    .eq("booking_id", bookingId).eq("status", "processing").lt("claimed_at", staleBefore)
    .select("booking_id").maybeSingle();
  return Boolean(retryStale);
}

export async function sendAthleteBookingSms(booking: AthleteBookingSms) {
  if (!bookingSmsConfigured() || !booking.athlete_id || !booking.starts_at) return false;

  const db = adminClient();
  const { data: member, error: memberError } = await db.from("members")
    .select("booking_sms_phone,booking_sms_enabled")
    .eq("id", booking.athlete_id).maybeSingle();
  if (memberError || !member?.booking_sms_enabled || !/^\+[1-9]\d{7,14}$/.test(member.booking_sms_phone || "")) return false;

  let claimed = false;
  try {
    claimed = await claimNotification(db, booking.id);
  } catch {
    console.error("[booking-sms] Could not claim booking text notification.");
    return false;
  }
  if (!claimed) return false;

  const accountSid = process.env.TWILIO_ACCOUNT_SID!;
  const apiKeySid = process.env.TWILIO_API_KEY_SID!;
  const apiKeySecret = process.env.TWILIO_API_KEY_SECRET!;
  const runnerName = smsText(booking.runner_name, "a runner", 48);
  const sessionTitle = smsText(booking.title, "your session", 48);
  const message = new URLSearchParams({
    To: member.booking_sms_phone,
    MessagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID!,
    Body: `REPPD: New booking confirmed with ${runnerName} for ${sessionTitle}, ${ukLabel(booking.starts_at)}. View: ${process.env.REPPD_SITE_URL || "https://www.reppd.xyz"}/bookings. To stop texts, switch off booking text alerts in your account: ${process.env.REPPD_SITE_URL || "https://www.reppd.xyz"}/account#booking-text-alerts`,
  });

  let errorCode: string | null = null;
  try {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiKeySid}:${apiKeySecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: message.toString(),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) errorCode = `twilio_http_${response.status}`;
  } catch {
    errorCode = "twilio_request_failed";
  }

  if (errorCode) {
    await db.from("booking_sms_notifications").update({ status: "failed", error_code: errorCode })
      .eq("booking_id", booking.id).eq("status", "processing");
    console.error("[booking-sms] Twilio did not accept the booking text.", errorCode);
    return false;
  }

  const { error: sentError } = await db.from("booking_sms_notifications").update({
    status: "sent", sent_at: new Date().toISOString(), error_code: null,
  }).eq("booking_id", booking.id).eq("status", "processing");
  if (sentError) console.error("[booking-sms] Twilio accepted a text but delivery state could not be saved.");
  return !sentError;
}
