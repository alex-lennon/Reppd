import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { mobileUser } from "@/lib/mobile-auth";
import { stripeClient } from "@/lib/stripe";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const user = await mobileUser(request);
  if (!user) return reply({ error: "Sign in again to continue." }, 401);
  let requestedAthleteId = user.id;
  try {
    const body = await request.json() as { athleteId?: unknown };
    if (typeof body.athleteId === "string") requestedAthleteId = body.athleteId;
  } catch {
    // An empty POST means the signed-in athlete is setting up their own payouts.
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestedAthleteId))
    return reply({ error: "The athlete account could not be identified." }, 400);
  const db = adminClient();
  if (requestedAthleteId !== user.id) {
    const { data: owner, error } = await db.from("site_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (error) return reply({ error: "Owner access could not be checked." }, 503);
    if (!owner) return reply({ error: "Owner access is required to manage another athlete’s payout setup." }, 403);
  }
  const [{ data: member, error: memberError }, { data: profile, error: profileError }, { data: saved, error: savedError }] = await Promise.all([
    db.from("members").select("id,full_name,role").eq("id", requestedAthleteId).maybeSingle(),
    db.from("athlete_profiles").select("display_name").eq("athlete_id", requestedAthleteId).maybeSingle(),
    db.from("stripe_connected_accounts").select("stripe_account_id").eq("athlete_id", requestedAthleteId).maybeSingle(),
  ]);
  if (memberError || profileError || savedError) return reply({ error: "Live payout setup could not be checked." }, 503);
  if (member?.role !== "athlete") return reply({ error: "Only athlete accounts can receive payments." }, 403);
  const athleteEmail = requestedAthleteId === user.id
    ? user.email
    : (await db.auth.admin.getUserById(requestedAthleteId)).data.user?.email;
  if (requestedAthleteId !== user.id && !athleteEmail)
    return reply({ error: "The athlete’s account email could not be verified." }, 404);

  const stripe = stripeClient();
  let accountId = saved?.stripe_account_id ?? null;
  if (accountId) {
    try {
      await stripe.v2.core.accounts.retrieve(accountId, { include: ["configuration.recipient"] });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message.toLowerCase() : "";
      const code = typeof cause === "object" && cause !== null && "code" in cause ? String((cause as { code?: unknown }).code ?? "") : "";
      const type = typeof cause === "object" && cause !== null && "type" in cause ? String((cause as { type?: unknown }).type ?? "") : "";
      const isTestModeAccount = (message.includes("test") && message.includes("account"))
        || code === "resource_missing" || code === "account_invalid"
        || (type === "StripePermissionError" && code === "forbidden" && message.includes("permission denied"));
      if (!isTestModeAccount)
        return reply({ error: "The existing Stripe account could not be opened. Please contact REPPD support." }, 503);
      accountId = null;
    }
  }

  if (!accountId) {
    let created;
    try {
      created = await stripe.v2.core.accounts.create({
        display_name: profile?.display_name || member?.full_name || "REPPD athlete",
        contact_email: athleteEmail ?? undefined,
        identity: { country: "GB" },
        dashboard: "express",
        configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } },
        defaults: { responsibilities: { fees_collector: "application", losses_collector: "application" } },
        include: ["configuration.recipient", "requirements"],
      }, { idempotencyKey: `reppd-live-recipient-${requestedAthleteId}` });
    } catch {
      return reply({ error: "A live Stripe account could not be created. Please try again later." }, 503);
    }
    if (saved?.stripe_account_id) {
      const { data: changed, error } = await db.from("stripe_connected_accounts")
        .update({ stripe_account_id: created.id, transfers_status: "pending", updated_at: new Date().toISOString() })
        .eq("athlete_id", requestedAthleteId).eq("stripe_account_id", saved.stripe_account_id).select("athlete_id").maybeSingle();
      if (error || !changed) return reply({ error: "Live Stripe setup changed while you were connecting. Please retry." }, 409);
    } else {
      const { error } = await db.from("stripe_connected_accounts").insert({ athlete_id: requestedAthleteId, stripe_account_id: created.id, transfers_status: "pending" });
      if (error) return reply({ error: "The live Stripe account could not be linked. Please retry." }, 503);
    }
    accountId = created.id;
  }

  const origin = process.env.REPPD_SITE_URL;
  if (!origin) return reply({ error: "Live payout setup is temporarily unavailable." }, 503);
  try {
    const link = await stripe.v2.core.accountLinks.create({
      account: accountId,
      use_case: {
        type: "account_onboarding",
        account_onboarding: {
          configurations: ["recipient"],
          refresh_url: `${origin}/dashboard?stripe=refresh`,
          return_url: `${origin}/dashboard?stripe=complete`,
        },
      },
    });
    return reply({ url: link.url, message: "Complete Stripe’s secure live payout setup to receive athlete payments." });
  } catch {
    return reply({ error: "A secure Stripe setup link could not be created. Please try again." }, 503);
  }
}
