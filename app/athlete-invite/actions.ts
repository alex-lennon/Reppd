"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { FormResult } from "@/app/auth/actions";
import { requireAccount } from "@/lib/account";
import { athleteInviteHash, athleteInviteToken } from "@/lib/athlete-invite-links";
import { adminClient } from "@/lib/supabase/admin";

export async function acceptAthleteInvite(_: FormResult, form: FormData): Promise<FormResult> {
  const token = athleteInviteToken(form.get("token"));
  if (!token) return { error: "This invitation link is invalid." };
  const { user } = await requireAccount();
  if (!user.email || !user.email_confirmed_at)
    return { error: "Confirm your email address before accepting this invitation." };

  const { data, error } = await adminClient().rpc("redeem_athlete_invite_link", {
    p_token_hash: athleteInviteHash(token),
    p_member_id: user.id,
    p_confirmed_email: user.email,
  });
  if (error) return { error: "The invitation could not be accepted. Please try again." };
  if (data === "needs_profile") redirect(`/complete-profile?next=${encodeURIComponent(`/athlete-invite/${token}`)}`);
  if (data === "already_athlete") redirect("/dashboard/athlete/profile");
  if (data === "wrong_account") return { error: "Log in with the email address this invitation was made for." };
  if (data === "ineligible") return { error: "You must be at least 13 to use REPPD." };
  if (data !== "redeemed") return { error: "This invitation was already used or has expired." };

  revalidatePath("/admin");
  revalidatePath("/dashboard/athlete/profile");
  redirect("/dashboard/athlete/profile");
}
