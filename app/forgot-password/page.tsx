import { PasswordForm } from "@/components/password-form";
import { canonicalAuthPage } from "@/lib/auth-origin";
import { accountsEnabled } from "@/lib/supabase/server";

export const metadata = { title: "Reset password" };

export default async function ForgotPassword({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  await canonicalAuthPage("/forgot-password");
  return (
    <PasswordForm
      mode="request"
      enabled={accountsEnabled()}
      resetFailed={(await searchParams).reset === "failed"}
    />
  );
}
