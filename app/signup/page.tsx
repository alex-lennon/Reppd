import { AuthForm } from "@/components/auth-form";
import { canonicalAuthPage } from "@/lib/auth-origin";
import { accountsEnabled } from "@/lib/supabase/server";
import { safeReturn } from "@/lib/booking";
export const metadata = { title: "Join REPPD" };
export default async function Signup({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeReturn((await searchParams).next || "/");
  await canonicalAuthPage(`/signup?next=${encodeURIComponent(next)}`);
  return (
    <AuthForm
      mode="signup"
      enabled={
        accountsEnabled() && process.env.REPPD_PUBLIC_SIGNUP_ENABLED === "true"
      }
      next={next}
    />
  );
}
