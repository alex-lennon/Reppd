import Link from "next/link";
import { accountClient, accountsEnabled } from "@/lib/supabase/server";
import { requireAccount } from "@/lib/account";
import { OwnerDashboardWeb } from "@/components/owner-dashboard-web";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account" };

export default async function AccountPage() {
  if (!accountsEnabled()) {
    return <section className="app-page"><div className="app-panel"><p className="app-eyebrow">ACCOUNT</p><h1>Your REPPD, in one place.</h1><p>Sign in to keep track of your sessions and account.</p><div className="app-actions"><Link className="app-button" href="/login">Log in</Link><Link className="app-button" href="/signup">Create an account</Link></div></div></section>;
  }
  const auth = await (await accountClient()).auth.getUser();
  if (auth.error || !auth.data.user) {
    return <section className="app-page"><div className="app-panel"><p className="app-eyebrow">ACCOUNT</p><h1>Your REPPD, in one place.</h1><p>Sign in to keep track of your sessions and account.</p><div className="app-actions"><Link className="app-button" href="/login?next=%2Faccount">Log in</Link><Link className="app-button" href="/signup?next=%2Faccount">Create an account</Link></div></div></section>;
  }

  const { client, user, profile } = await requireAccount();
  const [{ data: athlete }, { data: owner }, { data: sessions }] = await Promise.all([
    profile.role === "athlete"
      ? client.from("athlete_profiles").select("slug,display_name,headline,location,events,achievements,bio,photo_path,status,is_published,updated_at").eq("athlete_id", user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    client.from("site_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
    profile.role === "athlete"
      ? client.from("session_types").select("id,title,minutes,price_pence").eq("athlete_id", user.id).order("minutes")
      : Promise.resolve({ data: null }),
  ]);

  if (owner) return <section className="app-page">
    <div className="app-page-heading"><p className="app-eyebrow">ACCOUNT</p><h1>Settings</h1><p>Manage REPPD and your account.</p></div>
    <OwnerDashboardWeb />
    <div className="app-panel"><p className="app-eyebrow">SIGNUP EMAILS</p><p>View athlete, buyer and pre-launch signup email addresses.</p><Link className="app-button app-button-secondary" href="/admin/emails">View signup email lists ↗</Link></div>
    <div className="app-panel app-owner-security-link"><p className="app-eyebrow">ACCOUNT SECURITY</p><p>Update your email, reset your password, or manage account access.</p><Link className="app-button app-button-secondary" href="/settings#account-security">Account security</Link></div>
  </section>;

  return <section className="app-page">
    <div className="app-page-heading"><p className="app-eyebrow">ACCOUNT</p><h1>{profile.role === "athlete" ? athlete?.display_name || profile.full_name || "Your profile" : profile.full_name || "Your account"}</h1><p>{profile.role === "athlete" ? athlete?.headline || "Your public athlete profile" : "Manage your account and personal details."}</p></div>
    {profile.role === "athlete" ? <div className="app-panel app-profile-panel">
      <p className="app-eyebrow">YOUR PUBLIC PROFILE</p>
      {athlete?.photo_path && <img className="app-profile-photo" src={`/athlete-photo/${user.id}?v=${encodeURIComponent(athlete.updated_at || "")}`} alt={`${athlete.display_name || profile.full_name}'s profile`} />}
      {athlete?.location && <p>{athlete.events?.join(" / ")} · {athlete.location}</p>}
      {athlete?.bio && <p>{athlete.bio}</p>}
      {!!athlete?.achievements?.length && <ul>{athlete.achievements.map((item: string) => <li key={item}>{item}</li>)}</ul>}
      {!!sessions?.length && <div className="app-profile-sessions"><p className="app-eyebrow">YOUR SESSIONS</p>{sessions.map((session: { id: string; title: string; minutes: number; price_pence: number }) => <div key={session.id}><strong>{session.title}</strong><span>{session.minutes} minutes · £{(session.price_pence / 100).toFixed(2)}</span></div>)}</div>}
      <div className="app-actions">
        <Link className="app-button" href="/dashboard/athlete">Edit profile</Link>
        {athlete?.status === "approved" && athlete.is_published && athlete.slug && <Link className="app-button" href={`/athletes/${athlete.slug}`}>View public profile</Link>}
      </div>
      <Link className="app-button app-button-secondary" href="/settings">Athlete settings</Link>
    </div> : <div className="app-panel">
      {owner && <><p className="app-eyebrow">OWNER TOOLS</p><Link className="app-button" href="/admin">Manage REPPD ↗</Link></>}
      <p>{user.email}</p>
      <Link className="app-button" href="/settings">Settings</Link>
    </div>}
  </section>;
}
