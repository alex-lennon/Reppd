// Stripe calls this directly (no Supabase auth) whenever a checkout session
// completes. This is the source of truth for marking a booking paid -- the
// client is never trusted to self-report a successful payment.

import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY")!;
const STRIPE_WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET")!;

const stripe = new Stripe(STRIPE_SECRET_KEY, {
  httpClient: Stripe.createFetchHttpClient(),
});

const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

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

    const { error } = await supabaseAdmin
      .from("bookings")
      .update({ status: "confirmed", stripe_payment_intent_id: paymentIntentId ?? null })
      .eq("id", bookingId)
      .eq("status", "pending_payment");

    if (error) {
      console.error("Failed to confirm booking", bookingId, error);
      return new Response("Failed to update booking", { status: 500 });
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
