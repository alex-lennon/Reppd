import { redirect } from "next/navigation";
import { accountClient } from "./supabase/server";
export async function requireAccount(options: { allowSmsSetup?: boolean } = {}) {
  const client = await accountClient();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) redirect("/login");
  const { data: profile, error: profileError } = await client
    .from("members")
    .select("id,full_name,role,bio,booking_sms_enabled")
    .eq("id", user.id)
    .single();
  if (profileError || !profile)
    throw new Error("Your account could not be loaded. Please try again.");
  if (profile.role === "athlete" && !profile.booking_sms_enabled && !options.allowSmsSetup)
    redirect("/account?setup=booking-texts");
  return { client, user, profile };
}
