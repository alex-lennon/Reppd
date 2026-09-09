// Creates a Stripe Checkout Session for a pending booking. Uses a destination
// charge (buyer pays the platform, funds transfer to the athlete's connected
// account minus the platform's application fee) -- the standard pattern for
// a marketplace per Stripe's own guidance.

import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

// Platform commission taken out of every booking via Stripe's application
// fee. Keep in sync with stripe-refund-booking's refund_application_fee.
const PLATFORM_COMMISSION_RATE = 0.2;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY")!;

const stripe = new Stripe(STRIPE_SECRET_KEY, {
  httpClient: Stripe.createFetchHttpClient(),
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: "Missing Authorization header" }, 401);
    }

    // RLS-scoped: proves the caller really is the buyer on this booking.
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) {
      return json({ error: "Not authenticated" }, 401);
    }

    const { bookingId, successUrl, cancelUrl } = await req.json().catch(() => ({}));
    if (!bookingId || !successUrl || !cancelUrl) {
      return json({ error: "bookingId, successUrl and cancelUrl are required" }, 400);
    }

    const { data: booking, error: bookingError } = await supabase
      .from("bookings")
      .select("id, athlete_id, buyer_id, price_paid_gbp, status")
      .eq("id", bookingId)
      .eq("buyer_id", user.id)
      .single();

    if (bookingError || !booking) {
      return json({ error: "Booking not found" }, 404);
    }
    if (booking.status !== "pending_payment") {
      return json({ error: `Booking is already ${booking.status}` }, 400);
    }

    // Service-role: the athlete's Stripe account ID is private (owner-only
    // RLS), but this trusted server context needs it to route the payment.
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const [{ data: athleteProfile, error: athleteError }, { data: athleteAccount }] =
      await Promise.all([
        supabaseAdmin
          .from("athlete_profiles")
          .select("stripe_connect_account_id, stripe_onboarding_complete")
          .eq("id", booking.athlete_id)
          .single(),
        supabaseAdmin.from("profiles").select("full_name").eq("id", booking.athlete_id).single(),
      ]);

    if (
      athleteError ||
      !athleteProfile?.stripe_connect_account_id ||
      !athleteProfile.stripe_onboarding_complete
    ) {
      return json({ error: "This athlete isn't set up to receive payments yet." }, 400);
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      // Card only: keeps confirmation synchronous, so checkout.session.completed
      // always means the payment has actually settled (no delayed bank-transfer
      // style methods to special-case in the webhook).
      payment_method_types: ["card"],
      client_reference_id: booking.id,
      metadata: { booking_id: booking.id },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "gbp",
            unit_amount: Math.round(booking.price_paid_gbp * 100),
            product_data: {
              name: `1-hour call with ${athleteAccount?.full_name ?? "your athlete"}`,
            },
          },
        },
      ],
      payment_intent_data: {
        transfer_data: { destination: athleteProfile.stripe_connect_account_id },
        application_fee_amount: Math.round(
          booking.price_paid_gbp * 100 * PLATFORM_COMMISSION_RATE
        ),
        metadata: { booking_id: booking.id },
      },
      // Stripe's minimum. An abandoned checkout should free the slot quickly
      // rather than leaving it stuck pending_payment for Stripe's 24h default.
      expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    return json({ url: session.url });
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return json({ error: message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
