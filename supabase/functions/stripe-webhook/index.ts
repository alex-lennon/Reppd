// Stripe calls this directly (no Supabase auth) whenever a checkout session
// completes. This is the source of truth for marking a booking paid -- the
// client is never trusted to self-report a successful payment.

import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY")!;
const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET")!;

// Optional: Google Meet link creation is skipped (not failed) if these
// aren't set yet, so this function keeps confirming bookings either way.
const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID");
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET");
const GOOGLE_REFRESH_TOKEN = Deno.env.get("GOOGLE_REFRESH_TOKEN");

const stripe = new Stripe(STRIPE_SECRET_KEY, {
  httpClient: Stripe.createFetchHttpClient(),
});

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

type ConfirmedBooking = {
  id: string;
  buyer_id: string;
  athlete_id: string;
  scheduled_start: string;
  scheduled_end: string;
};

// Creates a Calendar event (with a Google Meet link) on the platform's own
// Google account and invites both participants by email. Best-effort: a
// failure here shouldn't fail the webhook, since the payment already went
// through -- the booking is confirmed either way, just without a link yet.
async function tryCreateMeetLink(booking: ConfirmedBooking): Promise<string | null> {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN) {
    console.warn("Google Calendar credentials not configured; skipping Meet link creation");
    return null;
  }

  try {
    const [{ data: buyer }, { data: athlete }, { data: athleteProfile }] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(booking.buyer_id),
      supabaseAdmin.auth.admin.getUserById(booking.athlete_id),
      supabaseAdmin.from("profiles").select("full_name").eq("id", booking.athlete_id).single(),
    ]);

    const buyerEmail = buyer.user?.email;
    const athleteEmail = athlete.user?.email;
    if (!buyerEmail || !athleteEmail) {
      console.error("Missing participant email(s) for booking", booking.id);
      return null;
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        refresh_token: GOOGLE_REFRESH_TOKEN,
        grant_type: "refresh_token",
      }),
    });
    if (!tokenRes.ok) {
      console.error("Failed to refresh Google access token", await tokenRes.text());
      return null;
    }
    const { access_token: accessToken } = await tokenRes.json();

    const eventRes = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          summary: `Reppd: 1-hour call with ${athleteProfile?.full_name ?? "your athlete"}`,
          start: { dateTime: booking.scheduled_start },
          end: { dateTime: booking.scheduled_end },
          attendees: [{ email: buyerEmail }, { email: athleteEmail }],
          conferenceData: {
            createRequest: {
              requestId: booking.id,
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
        }),
      }
    );
    if (!eventRes.ok) {
      console.error("Failed to create Google Calendar event", booking.id, await eventRes.text());
      return null;
    }
    const event = await eventRes.json();
    return event.hangoutLink ?? null;
  } catch (error) {
    console.error("Unexpected error creating Meet link", booking.id, error);
    return null;
  }
}

Deno.serve(async (req) => {
  const signature = req.headers.get("Stripe-Signature");
  if (!signature) {
    return new Response("Missing Stripe-Signature header", { status: 400 });
  }

  // Must read the raw body (not parsed JSON) for signature verification.
  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(rawBody, signature, STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    console.error("Webhook signature verification failed", error);
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const bookingId = session.client_reference_id ?? session.metadata?.booking_id;
    const paymentIntentId =
      typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;

    if (!bookingId) {
      console.error("checkout.session.completed with no booking id", session.id);
      return new Response("ok", { status: 200 });
    }

    // Card-only checkout should always be "paid" by the time this event
    // fires, but this guard costs nothing and protects against Stripe
    // config changes enabling a delayed payment method later.
    if (session.payment_status !== "paid") {
      return new Response("ok", { status: 200 });
    }

    const { data: updatedBookings, error } = await supabaseAdmin
      .from("bookings")
      .update({ status: "confirmed", stripe_payment_intent_id: paymentIntentId ?? null })
      .eq("id", bookingId)
      .eq("status", "pending_payment")
      .select("id, buyer_id, athlete_id, scheduled_start, scheduled_end");

    if (error) {
      console.error("Failed to confirm booking", bookingId, error);
      return new Response("Failed to update booking", { status: 500 });
    }

    // Empty means this booking wasn't pending_payment (e.g. a duplicate
    // Stripe webhook delivery) -- already handled, nothing more to do.
    const updatedBooking = updatedBookings?.[0];
    if (updatedBooking) {
      const meetLink = await tryCreateMeetLink(updatedBooking);
      if (meetLink) {
        const { error: linkError } = await supabaseAdmin
          .from("bookings")
          .update({ google_meet_link: meetLink })
          .eq("id", bookingId);
        if (linkError) {
          console.error("Failed to save Meet link", bookingId, linkError);
        }
      }
    }
  }

  if (event.type === "checkout.session.expired") {
    // Buyer abandoned the payment page. Free the slot rather than leaving
    // it stuck pending_payment (and unbookable by anyone else) forever.
    const session = event.data.object as Stripe.Checkout.Session;
    const bookingId = session.client_reference_id ?? session.metadata?.booking_id;
    if (bookingId) {
      const { error } = await supabaseAdmin
        .from("bookings")
        .update({ status: "cancelled" })
        .eq("id", bookingId)
        .eq("status", "pending_payment");
      if (error) {
        console.error("Failed to cancel expired booking", bookingId, error);
        return new Response("Failed to update booking", { status: 500 });
      }
    }
  }

  return new Response("ok", { status: 200 });
});
