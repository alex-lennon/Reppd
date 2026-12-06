import { PasswordForm } from "@/components/password-form";
import { cookies } from "next/headers";
import { safeReturn } from "@/lib/booking";
import { passwordRecoveryReturnCookie } from "@/lib/password-recovery-return";
import { canonicalAuthPage } from "@/lib/auth-origin";
import { accountsEnabled } from "@/lib/supabase/server";

export const metadata = { title: "Reset password" };

export default async function ForgotPassword({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string; next?: string }>;
}) {
  const params = await searchParams;
  const resetFailed = params.reset === "failed";
  const next = safeReturn(params.next ?? (resetFailed ? (await cookies()).get(passwordRecoveryReturnCookie)?.value : undefined));
  const query = new URLSearchParams({ next, ...(resetFailed ? { reset: "failed" } : {}) });
  await canonicalAuthPage(`/forgot-password?${query}`);
  return (
    <PasswordForm
      mode="request"
      enabled={accountsEnabled()}
      resetFailed={resetFailed}
      next={next}
    />
  );
}
