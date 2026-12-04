"use server";
import { requireAccount } from "@/lib/account";
import { revalidatePath } from "next/cache";
import type { FormResult } from "@/app/auth/actions";
import { adminClient } from "@/lib/supabase/admin";
import { accountClient } from "@/lib/supabase/server";
import { field } from "@/lib/account-validation";
import { athleteInviteHash, createAthleteInviteToken } from "@/lib/athlete-invite-links";
import {
  findOwnerAccountByEmail,
  isValidOwnerEmail,
  normalizeOwnerEmail,
  type OwnerAccountMatch,
} from "@/lib/owner-athlete-access";

async function ownerClient() {
  const { client, user } = await requireAccount();
  const { data: admin } = await client
    .from("site_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  return admin ? adminClient() : null;
}

export async function searchAthleteAccount(emailValue: string): Promise<{
  account?: OwnerAccountMatch;
  error?: string;
}> {
  const client = await ownerClient();
  if (!client) return { error: "Only an owner can search accounts." };
  const email = normalizeOwnerEmail(emailValue);
  if (!isValidOwnerEmail(email)) return { error: "Enter a valid email address." };
  try {
    const account = await findOwnerAccountByEmail(email);
    if (!account) return { error: "No account found with that email address." };
    return { account };
  } catch {
    return { error: "Account search is temporarily unavailable." };
  }
}

type AthleteInviteFormState = { link?: string; error?: string };

export async function createAthleteInviteLink(
  _: AthleteInviteFormState,
  form: FormData,
): Promise<AthleteInviteFormState> {
  const { client, user } = await requireAccount();
  const { data: owner } = await client.from("site_admins").select("user_id")
    .eq("user_id", user.id).maybeSingle();
  if (!owner) return { error: "Only an owner can create athlete invitations." };
  const email = normalizeOwnerEmail(form.get("email"));
  if (!isValidOwnerEmail(email)) return { error: "Enter a valid email address." };

  let origin: URL;
  try { origin = new URL(process.env.REPPD_SITE_URL ?? ""); }
  catch { return { error: "Invitations are temporarily unavailable." }; }
  const token = createAthleteInviteToken();
  const { error } = await adminClient().from("athlete_invite_links").insert({
    token_hash: athleteInviteHash(token),
    invited_email: email,
    created_by: user.id,
  });
  if (error) return { error: "Could not create an invitation. Try again." };
  revalidatePath("/admin");
  return { link: new URL(`/athlete-invite/${token}`, origin).toString() };
}
export async function inviteAthlete(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { user } = await requireAccount();
  const client = adminClient();
  const { data: admin } = await client
    .from("site_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!admin) return { error: "Only an owner can invite athletes." };
  const email = field(form, "email", 254).toLowerCase();
  const name = field(form, "name", 100);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { error: "Enter a valid email address." };
  if (!name) return { error: "Enter the athlete's name." };
  const origin = process.env.REPPD_SITE_URL;
  if (!origin) return { error: "Invitations are temporarily unavailable." };
  const { error } = await client.auth.admin.inviteUserByEmail(email, {
    data: { full_name: name },
    redirectTo: origin + "/auth/callback?type=invite",
  });
  if (error) {
    if (/already (been )?registered/i.test(error.message)) {
      // An invite link may already have created/confirmed the auth user even
      // though the athlete never finished setting a password. For accounts
      // originally created by an invite, send a recovery/setup link instead
      // of trying to create a duplicate user.
      let page = 1;
      let invitedAccount: { invited_at?: string | null } | undefined;
      while (!invitedAccount) {
        const { data, error: listError } = await client.auth.admin.listUsers({
          page,
          perPage: 1000,
        });
        if (listError) break;
        invitedAccount = data.users.find(
          (account) =>
            account.email?.toLowerCase() === email && account.invited_at,
        );
        if (invitedAccount || data.users.length < 1000) break;
        page += 1;
      }
      if (invitedAccount) {
        const site = await accountClient();
        const { error: resetError } = await site.auth.resetPasswordForEmail(
          email,
          { redirectTo: origin + "/auth/callback?next=/update-password" },
        );
        if (resetError)
          return { error: "We couldn't send a new setup link. Please try again shortly." };
        return {
          message: "This email already has an athlete account. We sent a fresh setup link to " + email + "; use that latest email to choose a password.",
        };
      }
      return { error: "That email already has an account. Use the existing account below." };
    }
    return { error: "We couldn't send the invitation. Check the address and try again." };
  }
  revalidatePath("/admin");
  return { message: "Invitation sent to " + email + ". They can set a password from the email." };
}
export async function reviewAthlete(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client } = await requireAccount();
  const { error } = await client.rpc("review_athlete", {
    p_athlete: form.get("id"),
    p_approve: form.get("approve") === "yes",
  });
  if (error)
    return {
      error: "Could not update approval. Refresh and check owner access.",
    };
  revalidatePath("/admin");
  revalidatePath("/athletes");
  revalidatePath("/");
  return { message: "Profile review saved." };
}
export async function enableAthleteByEmail(emailValue: string): Promise<{
  message?: string;
  error?: string;
}> {
  const client = await ownerClient();
  if (!client) return { error: "Only an owner can approve athlete access." };
  const email = normalizeOwnerEmail(emailValue);
  if (!isValidOwnerEmail(email)) return { error: "Enter a valid email address." };
  let account: OwnerAccountMatch | null;
  try {
    account = await findOwnerAccountByEmail(email);
  } catch {
    return { error: "Account search is temporarily unavailable." };
  }
  if (!account) return { error: "No account found with that email address." };
  if (account.role === "athlete") return { error: "This account already has athlete access." };
  const { data, error } = await client
    .from("members")
    .update({ role: "athlete" })
    .eq("id", account.id)
    .eq("role", "runner")
    .select("id")
    .maybeSingle();
  if (error) return { error: "Could not approve athlete access." };
  if (!data) return { error: "That account changed. Search for it again." };
  revalidatePath("/admin");
  revalidatePath("/dashboard/athlete");
  revalidatePath("/admin/emails");
  return { message: "Athlete access approved for " + account.email + "." };
}
