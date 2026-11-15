"use server";
import { requireAccount } from "@/lib/account";
import { revalidatePath } from "next/cache";
import type { FormResult } from "@/app/auth/actions";
import { adminClient } from "@/lib/supabase/admin";
import { accountClient } from "@/lib/supabase/server";
import { field } from "@/lib/account-validation";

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
    redirectTo: `${origin}/auth/callback?type=invite`,
  });
  if (error) {
    if (/already (been )?registered/i.test(error.message)) {
      // An invitation link can create the Auth user before the athlete has
      // finished choosing a password. In that case, send a setup/recovery link
      // to the existing invited account instead of attempting a duplicate.
      let page = 1;
      let invitedAccount = false;
      while (!invitedAccount) {
        const { data, error: listError } = await client.auth.admin.listUsers({
          page,
          perPage: 1000,
        });
        if (listError) break;
        invitedAccount = data.users.some(
          (account) =>
            account.email?.toLowerCase() === email && !!account.invited_at,
        );
        if (invitedAccount || data.users.length < 1000) break;
        page += 1;
      }
      if (invitedAccount) {
        const site = await accountClient();
        const { error: resetError } = await site.auth.resetPasswordForEmail(
          email,
          { redirectTo: `${origin}/auth/callback?next=/update-password` },
        );
        if (resetError)
          return { error: "We couldn't send a new setup link. Please try again shortly." };
        return {
          message: `This email already has an athlete account. We sent a fresh setup link to ${email}; use that latest email to choose a password.`,
        };
      }
      return { error: "That email already has an account. Use the existing account below." };
    }
    return { error: "We couldn't send the invitation. Check the address and try again." };
  }
  revalidatePath("/admin");
  return { message: `Invitation sent to ${email}. They can set a password from the email.` };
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
export async function enableAthlete(
  _: FormResult,
  form: FormData,
): Promise<FormResult> {
  const { client } = await requireAccount();
  const { error } = await client.rpc("enable_athlete", {
    p_member: form.get("id"),
  });
  if (error) return { error: "Could not enable athlete access." };
  revalidatePath("/admin");
  return {
    message:
      "Athlete access enabled. They can now publish and edit their profile.",
  };
}
