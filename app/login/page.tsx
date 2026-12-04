import { AuthForm } from "@/components/auth-form";
import { canonicalAuthPage } from "@/lib/auth-origin";
import { accountsEnabled } from "@/lib/supabase/server";
import { safeReturn } from "@/lib/booking";
export const metadata = { title: "Log in", referrer: "no-referrer" as const };
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{
    confirmation?: string;
    password?: string;
    next?: string;
  }>;
}) {
  const params = await searchParams;
  await canonicalAuthPage(
    `/login?${new URLSearchParams({ next: safeReturn(params.next), ...(params.confirmation ? { confirmation: params.confirmation } : {}), ...(params.password ? { password: params.password } : {}) })}`,
  );
  return (
    <AuthForm
      mode="login"
      next={safeReturn(params.next || "/")}
      enabled={accountsEnabled()}
      confirmationFailed={params.confirmation === "failed"}
      passwordUpdated={params.password === "updated"}
    />
  );
}
