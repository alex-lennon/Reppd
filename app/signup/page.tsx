import { AuthForm } from "@/components/auth-form";
import { canonicalAuthPage } from "@/lib/auth-origin";
import { accountsEnabled } from "@/lib/supabase/server";
import { athleteInviteTokenForReturnPath, findActiveAthleteInvite } from "@/lib/athlete-invite-links";
import { safeReturn } from "@/lib/booking";
export const metadata = { title: "Join REPPD", referrer: "no-referrer" as const };
export default async function Signup({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeReturn((await searchParams).next || "/");
  const token = athleteInviteTokenForReturnPath(next);
  const accountsOpen = accountsEnabled();
  const invite = token && accountsOpen ? await findActiveAthleteInvite(token) : null;
  await canonicalAuthPage(`/signup?next=${encodeURIComponent(next)}`);
  return (
    <AuthForm
      mode="signup"
      enabled={accountsOpen && (process.env.REPPD_PUBLIC_SIGNUP_ENABLED === "true" || !!invite)}
      invited={!!invite}
      inviteRequiresMatchingEmail={!!invite?.invited_email}
      next={next}
    />
  );
}
