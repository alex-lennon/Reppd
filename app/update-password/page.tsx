import { cookies } from "next/headers";
import { safeReturn } from "@/lib/booking";
import { passwordRecoveryReturnCookie } from "@/lib/password-recovery-return";
import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/password-form";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";

export const metadata = { title: "Choose a new password" };

export default async function UpdatePassword() {
  if (!accountsEnabled()) return <PasswordForm mode="update" enabled={false} />;
  const client = await accountClient();
  const { data } = await client.auth.getClaims();
  const next = safeReturn((await cookies()).get(passwordRecoveryReturnCookie)?.value);
  if (!data?.claims) redirect(`/forgot-password?${new URLSearchParams({ next })}`);
  return <PasswordForm mode="update" enabled next={next} />;
}
