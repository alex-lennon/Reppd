import { redirect } from "next/navigation";
import { accountClient } from "./supabase/server";
import { safeReturn } from "./booking";

export async function requireAccount(returnTo?: string) {
  const client = await accountClient();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user)
    redirect(returnTo ? `/login?${new URLSearchParams({ next: safeReturn(returnTo) })}` : "/login");
  const { data: profile, error: profileError } = await client
    .from("members")
    .select("id,full_name,role,bio")
    .eq("id", user.id)
    .single();
  if (profileError || !profile)
    throw new Error("Your account could not be loaded. Please try again.");
  return { client, user, profile };
}
