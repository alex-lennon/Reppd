import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { mobileUser } from "@/lib/mobile-auth";
import { stripeClient } from "@/lib/stripe";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const user = await mobileUser(request);
  if (!user) return reply({ error: "Sign in again to continue." }, 401);
  const athleteId = new URL(request.url).searchParams.get("athleteId") || user.id;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(athleteId))
    return reply({ error: "The athlete account could not be identified." }, 400);

  const db = adminClient();
  if (athleteId !== user.id) {
    const { data: owner, error } = await db.from("site_admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (error) return reply({ error: "Owner access could not be checked." }, 503);
    if (!owner) return reply({ error: "Owner access is required." }, 403);
  }
  const { data: connected, error } = await db.from("stripe_connected_accounts")
    .select("stripe_account_id,transfers_status").eq("athlete_id", athleteId).maybeSingle();
  if (error) return reply({ error: "Payout status could not be loaded." }, 503);
  if (!connected) return reply({ status: null });

  try {
    const account = await stripeClient().v2.core.accounts.retrieve(connected.stripe_account_id, { include: ["configuration.recipient"] });
    const status = account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status ?? connected.transfers_status;
    if (status !== connected.transfers_status) {
      const { error: updateError } = await db.from("stripe_connected_accounts")
        .update({ transfers_status: status, updated_at: new Date().toISOString() }).eq("athlete_id", athleteId);
      if (updateError) return reply({ error: "Payout status was checked but could not be saved. Refresh again." }, 503);
    }
    return reply({ status });
  } catch {
    return reply({ error: "Stripe could not confirm payout status right now. Try again shortly." }, 503);
  }
}
