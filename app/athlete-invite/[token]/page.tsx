import type { Metadata } from "next";
import Link from "next/link";
import { AccountForm } from "@/components/account-form";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { athleteInviteToken, findActiveAthleteInvite } from "@/lib/athlete-invite-links";
import { signOut } from "@/app/auth/actions";
import { acceptAthleteInvite } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Athlete invitation",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function AthleteInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const token = athleteInviteToken((await params).token);
  const enabled = accountsEnabled();
  const invite = token && enabled ? await findActiveAthleteInvite(token) : null;
  const invitedMessage = !invite ? "This invitation link is invalid, expired or already used." : null;
  const auth = invite ? await (await accountClient()).auth.getUser() : null;
  const user = auth?.data.user;
  const next = token ? encodeURIComponent(`/athlete-invite/${token}`) : "";
  return <section className="app-page">
    <div className="app-page-heading"><h1>Athlete invitation</h1></div>
    <div className="app-panel">
      {!enabled ? <p>Accounts are temporarily unavailable. Try again later.</p>
        : !invite ? <p>{invitedMessage}</p>
          : !user ? <>
            <p>Already have a REPPD account? Log in to keep it. {invite.invited_email ? "New here? Sign up with the email this invitation was made for." : "New here? Create an account to accept the invitation."}</p>
            <div className="app-actions">
              <Link className="app-button" href={`/login?next=${next}`}>Log in to existing account</Link>
              <Link className="app-button app-button-secondary" href={`/signup?next=${next}`}>Create an account</Link>
            </div>
          </> : invite.invited_email && user.email?.trim().toLowerCase() !== invite.invited_email ? <>
            <p>This invitation belongs to a different email address. Sign out and open this link again using the invited account.</p>
            <form action={signOut}><button className="button dark" type="submit">Sign out</button></form>
          </> : !user.email_confirmed_at ? <>
            <p>Confirm the email address on your account before accepting, then reopen this link.</p>
          </> : <>
            <p>Accept to add athlete access to this account. Your profile still needs approval before it appears publicly.</p>
            <AccountForm action={acceptAthleteInvite} submit="Accept athlete invitation">
              <input type="hidden" name="token" value={token!} />
            </AccountForm>
          </>}
    </div>
  </section>;
}
