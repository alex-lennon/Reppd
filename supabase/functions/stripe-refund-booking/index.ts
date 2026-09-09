// Cancels a paid (confirmed) booking and refunds the buyer in full. This is
// the only way a confirmed booking's status can change, since the DB trigger
// (enforce_booking_write_permissions) blocks participants from touching
// status once it's past pending_payment -- only this service-role function
// can do it, and only after the Stripe refund actually succeeds.

import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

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

    // RLS-scoped: proves the caller is a participant on this booking.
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

    const { bookingId } = await req.json().catch(() => ({}));
    if (!bookingId) {
      return json({ error: "bookingId is required" }, 400);
    }

    const { data: booking, error: bookingError } = await supabase
      .from("bookings")
      .select("id, buyer_id, athlete_id, status, stripe_payment_intent_id")
      .eq("id", bookingId)
      .or(`buyer_id.eq.${user.id},athlete_id.eq.${user.id}`)
      .single();

    if (bookingError || !booking) {
      return json({ error: "Booking not found" }, 404);
    }
    if (booking.status !== "confirmed") {
      return json({ error: `Only a confirmed booking can be refunded (this one is ${booking.status})` }, 400);
    }
    if (!booking.stripe_payment_intent_id) {
      return json({ error: "This booking has no associated payment to refund" }, 400);
    }

    // reverse_transfer pulls the funds back from the athlete's connected
    // account too -- without it the platform account would eat the refund
    // cost while the athlete keeps the payout. refund_application_fee
    // likewise returns the platform's own commission (see
    // stripe-checkout-session) to the buyer instead of the platform
    // keeping a fee on a booking that never happened.
    await stripe.refunds.create({
      payment_intent: booking.stripe_payment_intent_id,
      reverse_transfer: true,
      refund_application_fee: true,
    });

    // service-role: this is the one path allowed to move a booking out of
    // 'confirmed' after payment, so it must bypass the participant-write trigger.
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { error: updateError } = await supabaseAdmin
      .from("bookings")
      .update({ status: "refunded" })
      .eq("id", bookingId)
      .eq("status", "confirmed");

    if (updateError) {
      // The Stripe refund already succeeded at this point -- log loudly so
      // it can be reconciled by hand rather than silently losing the update.
      console.error("Refund succeeded in Stripe but booking update failed", bookingId, updateError);
      return json({ error: "Refund processed but failed to update booking status" }, 500);
    }

    return json({ refunded: true });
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
