import { adminClient } from "@/lib/supabase/admin";

type PushEvent = {
  id: string;
  booking_id: string;
  recipient_id: string;
  kind: "new_booking";
  title: string;
  body: string;
  data: Record<string, unknown>;
  status: "pending" | "sending" | "sent";
  claimed_at: string | null;
};

type ExpoTicket = {
  status?: "ok" | "error";
  message?: string;
  details?: { error?: string };
};

export async function sendPendingPushNotifications() {
  const db = adminClient();
  const now = new Date();
  const staleClaim = new Date(now.getTime() - 5 * 60_000).toISOString();
  const { data: pending, error } = await db
    .from("push_notification_events")
    .select("id,booking_id,recipient_id,kind,title,body,data,status,claimed_at")
    .lte("scheduled_at", now.toISOString())
    .or(`status.eq.pending,and(status.eq.sending,claimed_at.lt.${staleClaim})`)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error || !pending?.length) return { sent: 0, pending: pending?.length ?? 0 };

  const candidates = pending as PushEvent[];
  if (!candidates.length) return { sent: 0, pending: 0 };

  const recipientIds = [...new Set(candidates.map((event) => event.recipient_id))];
  const { data: tokens, error: tokenError } = await db.from("push_device_tokens")
    .select("expo_push_token,user_id")
    .in("user_id", recipientIds);
  if (tokenError || !tokens?.length) return { sent: 0, pending: candidates.length };
  const tokensByUser = new Map<string, string[]>();
  for (const token of tokens) tokensByUser.set(token.user_id, [...(tokensByUser.get(token.user_id) ?? []), token.expo_push_token]);
  const deliverable = candidates.filter((event) => tokensByUser.has(event.recipient_id));
  if (!deliverable.length) return { sent: 0, pending: candidates.length };

  const claimedAt = now.toISOString();
  const { data: claimed, error: claimError } = await db.from("push_notification_events")
    .update({ status: "sending", claimed_at: claimedAt, last_error: null })
    .in("id", deliverable.map((event) => event.id))
    .or(`status.eq.pending,and(status.eq.sending,claimed_at.lt.${staleClaim})`)
    .select("id,booking_id,recipient_id,kind,title,body,data,status,claimed_at");
  if (claimError || !claimed?.length) return { sent: 0, pending: deliverable.length };
  const claimedEvents = claimed as PushEvent[];
  const messages = claimedEvents.flatMap((event) => (tokensByUser.get(event.recipient_id) ?? []).map((to) => ({
    to,
    sound: "default" as const,
    title: event.title,
    body: event.body,
    data: event.data,
    channelId: "default",
  })));
  const owners = new Map<string, PushEvent>();
  let offset = 0;
  for (const event of claimedEvents) {
    for (const token of tokensByUser.get(event.recipient_id) ?? []) {
      owners.set(`${offset}:${token}`, event);
      offset++;
    }
  }

  let tickets: ExpoTicket[] = [];
  let failure: string | null = null;
  try {
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(8_000),
    });
    const result = await response.json() as { data?: ExpoTicket | ExpoTicket[]; errors?: { message?: string }[] };
    if (!response.ok) failure = result.errors?.[0]?.message ?? `Expo Push returned HTTP ${response.status}.`;
    else tickets = Array.isArray(result.data) ? result.data : result.data ? [result.data] : [];
  } catch (cause) {
    failure = cause instanceof Error ? cause.message : "Expo Push could not be reached.";
  }

  const outcomes = new Map<string, { sent: boolean; errors: string[] }>();
  for (let i = 0; i < messages.length; i++) {
    const event = owners.get(`${i}:${messages[i].to}`);
    if (!event) continue;
    const ticket = tickets[i];
    const outcome = outcomes.get(event.id) ?? { sent: false, errors: [] };
    if (ticket?.status === "ok") outcome.sent = true;
    else if (failure || ticket?.status === "error") outcome.errors.push(failure ?? ticket?.message ?? "Expo Push rejected this device token.");
    outcomes.set(event.id, outcome);
    if (ticket?.details?.error === "DeviceNotRegistered") {
      await db.from("push_device_tokens").delete().eq("expo_push_token", messages[i].to);
    }
  }

  let sentCount = 0;
  for (const event of claimedEvents) {
    const outcome = outcomes.get(event.id) ?? { sent: false, errors: [] };
    const result = outcome.sent
      ? { status: "sent", sent_at: new Date().toISOString(), claimed_at: null, last_error: null }
      : { status: "pending", claimed_at: null, last_error: (outcome.errors[0] ?? failure ?? "Expo Push returned no delivery ticket.").slice(0, 1000) };
    const saved = await db.from("push_notification_events").update(result).eq("id", event.id).eq("status", "sending");
    if (!saved.error && outcome.sent) sentCount++;
  }
  return { sent: sentCount, pending: claimedEvents.length - sentCount };
}

export async function notifyNewBooking(bookingId: string) {
  const db = adminClient();
  const [{ data: booking, error: bookingError }, { data: owners, error: ownerError }] = await Promise.all([
    db.from("bookings").select("id,athlete_id,runner_id,athlete_name,runner_name,title").eq("id", bookingId).maybeSingle(),
    db.from("site_admins").select("user_id"),
  ]);
  if (bookingError || ownerError) throw bookingError ?? ownerError;
  if (!booking) return;
  const recipients = new Map<string, string>();
  recipients.set(booking.athlete_id, `New booking: ${booking.runner_name} booked ${booking.title} with you.`);
  for (const owner of owners ?? []) {
    if (!recipients.has(owner.user_id)) recipients.set(owner.user_id, `New booking: ${booking.runner_name} booked ${booking.title} with ${booking.athlete_name}.`);
  }
  const events = [...recipients].map(([recipient_id, body]) => ({
    booking_id: booking.id,
    recipient_id,
    kind: "new_booking",
    title: "New booking",
    body: body.slice(0, 500),
    data: { screen: "bookings", bookingId: booking.id },
  }));
  const { error } = await db.from("push_notification_events").upsert(events, {
    onConflict: "booking_id,recipient_id,kind",
    ignoreDuplicates: true,
  });
  if (error) throw error;
  await sendPendingPushNotifications();
}

