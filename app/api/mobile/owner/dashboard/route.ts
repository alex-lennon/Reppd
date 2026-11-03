import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { mobileUser } from "@/lib/mobile-auth";
import { stripeClient } from "@/lib/stripe";
import {
  findOwnerAccountByEmail,
  isValidOwnerEmail,
  normalizeOwnerEmail,
} from "@/lib/owner-athlete-access";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function ownerFor(request: Request) {
  const user = await mobileUser(request);
  if (!user) return { user: null, db: null, response: reply({ error: "Sign in again to continue." }, 401) };
  const db = adminClient();
  const { data: owner, error } = await db.from("site_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error) return { user: null, db: null, response: reply({ error: "Owner access could not be checked." }, 503) };
  if (!owner) return { user: null, db: null, response: reply({ error: "Owner access is required." }, 403) };
  return { user, db, response: null };
}

export async function GET(request: Request) {
  const access = await ownerFor(request);
  if (access.response) return access.response;
  const db = access.db!;
  const [{ data: profiles, error: profileError }, { count: runnerCount, error: memberError }, { data: auth, error: authError }, { data: connected, error: connectedError }] = await Promise.all([
    db.from("athlete_profiles").select("athlete_id,display_name,status,headline,location,photo_path,updated_at").order("updated_at", { ascending: false }),
    db.from("members").select("id", { count: "exact", head: true }).eq("role", "runner"),
    db.auth.admin.listUsers({ page: 1, perPage: 100 }),
    db.from("stripe_connected_accounts").select("athlete_id,stripe_account_id,transfers_status"),
  ]);
  if (profileError || memberError || authError || connectedError)
    return reply({ error: "The owner dashboard could not be loaded. Please try again." }, 503);
  let allTimeCommissionPence = 0;
  let monthCommissionPence = 0;
  let estimatedBookingCount = 0;
  const currentMonth = new Date();
  const monthStart = Date.UTC(currentMonth.getUTCFullYear(), currentMonth.getUTCMonth(), 1);
  for (let offset = 0; ; offset += 1000) {
    const { data: payments, error: paymentError } = await db.from("bookings")
      .select("price_pence,platform_fee_pence,paid_at")
      .eq("payment_status", "paid")
      .not("paid_at", "is", null)
      .order("paid_at", { ascending: false })
      .range(offset, offset + 999);
    if (paymentError) return reply({ error: "Owner commission could not be loaded. Please try again." }, 503);
    for (const payment of payments ?? []) {
      const fee = payment.platform_fee_pence
        ? payment.platform_fee_pence
        : Math.floor((payment.price_pence * 2000) / 10000);
      if (!payment.platform_fee_pence) estimatedBookingCount++;
      allTimeCommissionPence += fee;
      if (payment.paid_at && Date.parse(payment.paid_at) >= monthStart) monthCommissionPence += fee;
    }
    if (!payments || payments.length < 1000) break;
  }
  const invitations = (auth?.users ?? [])
    .filter((account) => account.invited_at && !account.email_confirmed_at)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((account) => ({ email: account.email ?? "", name: String(account.user_metadata?.full_name ?? "Invited athlete"), invitedAt: account.created_at }));
  const connectionByAthlete = new Map((connected ?? []).map((row) => [row.athlete_id, row]));
  const cleanProfiles = await Promise.all((profiles ?? []).map(async ({ athlete_id, display_name, status, headline, location, photo_path }) => {
    const saved = connectionByAthlete.get(athlete_id);
    let paymentStatus: string | null = saved?.transfers_status ?? null;
    if (saved) {
      try {
        const account = await stripeClient().v2.core.accounts.retrieve(saved.stripe_account_id, { include: ["configuration.recipient"] });
        paymentStatus = account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status ?? paymentStatus;
        if (paymentStatus !== saved.transfers_status) {
          await db.from("stripe_connected_accounts").update({ transfers_status: paymentStatus, updated_at: new Date().toISOString() }).eq("athlete_id", athlete_id);
        }
      } catch {
        // Preserve the last known value if Stripe is temporarily unavailable.
      }
    }
    return { athleteId: athlete_id, name: display_name, status, headline, location, hasPhoto: Boolean(photo_path), paymentStatus };
  }));
  return reply({
    profiles: cleanProfiles,
    invitations,
    commission: { allTimePence: allTimeCommissionPence, monthPence: monthCommissionPence, estimatedBookingCount },
    counts: {
      athletes: cleanProfiles.length,
      toReview: cleanProfiles.filter((profile) => profile.status === "pending").length,
      runnerAccounts: runnerCount ?? 0,
      invitations: invitations.length,
    },
  });
}

export async function POST(request: Request) {
  const access = await ownerFor(request);
  if (access.response) return access.response;
  const db = access.db!;
  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return reply({ error: "Enter a valid request." }, 400); }
  const action = body.action;
  if (action === "search-account") {
    const email = normalizeOwnerEmail(body.email);
    if (!isValidOwnerEmail(email)) return reply({ error: "Enter a valid email address." }, 400);
    try {
      const account = await findOwnerAccountByEmail(email);
      if (!account) return reply({ error: "No account found with that email address." }, 404);
      return reply({ account });
    } catch {
      return reply({ error: "Account search is temporarily unavailable." }, 503);
    }
  }
  if (action === "invite") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      return reply({ error: "Enter a name and valid email address." }, 400);
    const origin = process.env.REPPD_SITE_URL;
    if (!origin) return reply({ error: "Invitations are temporarily unavailable." }, 503);
    const { error } = await db.auth.admin.inviteUserByEmail(email, { data: { full_name: name }, redirectTo: `${origin}/auth/callback?type=invite` });
    if (error) return reply({ error: error.message.toLowerCase().includes("already been registered") ? "That email already has an account. Use the existing account below." : "We could not send the invitation. Check the address and try again." }, 400);
    return reply({ message: `Invitation sent to ${email}.` });
  }
  if (action === "approve-account") {
    const email = normalizeOwnerEmail(body.email);
    if (!isValidOwnerEmail(email)) return reply({ error: "Enter a valid email address." }, 400);
    let account;
    try { account = await findOwnerAccountByEmail(email); }
    catch { return reply({ error: "Account search is temporarily unavailable." }, 503); }
    if (!account) return reply({ error: "No account found with that email address." }, 404);
    if (account.role === "athlete") return reply({ error: "This account already has athlete access." }, 409);
    const { data, error } = await db.from("members").update({ role: "athlete" }).eq("id", account.id).eq("role", "runner").select("id").maybeSingle();
    if (error) return reply({ error: "Athlete access could not be enabled." }, 503);
    if (!data) return reply({ error: "That account changed. Search for it again." }, 409);
    return reply({ message: `Athlete access approved for ${account.email}.` });
  }
  if (action === "review" && typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) && typeof body.approve === "boolean") {
    const { data, error } = await db.from("athlete_profiles").update({ status: body.approve ? "approved" : "draft" }).eq("athlete_id", body.id).eq("status", "pending").select("athlete_id").maybeSingle();
    if (error) return reply({ error: "Profile review could not be saved." }, 503);
    if (!data) return reply({ error: "That profile is no longer waiting for review. Refresh the owner dashboard." }, 409);
    return reply({ message: "Profile review saved." });
  }
  return reply({ error: "Choose a valid owner action." }, 400);
}
