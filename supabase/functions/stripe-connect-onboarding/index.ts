// Creates (or resumes) Stripe Connect Express onboarding for the calling
// athlete, and reports whether their account is fully payout-capable.
//
// Uses the stable v1 Express Accounts API (not the newer preview-flagged
// Accounts v2 API) -- v1 remains fully supported and is a simpler fit for
// a marketplace that just needs destination-charge payouts to individual
// connected accounts.

import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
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

    // Scoped to the caller's JWT so this can only ever touch their own row (RLS).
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

    const { returnUrl, refreshUrl } = await req.json().catch(() => ({}));
    if (!returnUrl || !refreshUrl) {
      return json({ error: "returnUrl and refreshUrl are required" }, 400);
    }

    const { data: athleteProfile, error: fetchError } = await supabase
      .from("athlete_profiles")
      .select("id, stripe_connect_account_id, stripe_onboarding_complete")
      .eq("id", user.id)
      .single();

    if (fetchError || !athleteProfile) {
      return json({ error: "Athlete profile not found" }, 404);
    }

    let accountId = athleteProfile.stripe_connect_account_id as string | null;

    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "express",
        country: "GB",
        email: user.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        business_type: "individual",
      });
      accountId = account.id;

      const { error: saveError } = await supabase
        .from("athlete_profiles")
        .update({ stripe_connect_account_id: accountId })
        .eq("id", user.id);
      if (saveError) {
        return json({ error: `Failed to save Stripe account: ${saveError.message}` }, 500);
      }
    }

    const account = await stripe.accounts.retrieve(accountId);
    const onboarded = account.charges_enabled && account.details_submitted;

    if (onboarded !== athleteProfile.stripe_onboarding_complete) {
      await supabase
        .from("athlete_profiles")
        .update({ stripe_onboarding_complete: onboarded })
        .eq("id", user.id);
    }

    if (onboarded) {
      return json({ onboarded: true });
    }

    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      type: "account_onboarding",
      return_url: returnUrl,
      refresh_url: refreshUrl,
    });

    return json({ onboarded: false, url: accountLink.url });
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
