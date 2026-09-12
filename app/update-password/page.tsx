import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/password-form";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";

export const metadata = { title: "Choose a new password" };

export default async function UpdatePassword() {
  if (!accountsEnabled()) return <PasswordForm mode="update" enabled={false} />;
  const client = await accountClient();
  const { data } = await client.auth.getClaims();
  if (!data?.claims) redirect("/forgot-password");
  return <PasswordForm mode="update" enabled />;
}
