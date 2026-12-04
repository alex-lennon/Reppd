import { requireAccount } from "@/lib/account";
import { notFound } from "next/navigation";
import { AccountForm } from "@/components/account-form";
import { inviteAthlete } from "./actions";
import { AthleteInviteForm } from "./athlete-invite-form";
import { AthleteAccessSearch } from "./athlete-access-search";
import styles from "@/app/dashboard/dashboard.module.css";
import { adminClient } from "@/lib/supabase/admin";
import Link from "next/link";
export const dynamic = "force-dynamic";
export const metadata = { title: "Athlete management" };
export default async function Admin() {
  const { client, user } = await requireAccount();
  const { data: admin } = await client
    .from("site_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!admin) notFound();
  const [{ data: profiles, error }, { data: invites, error: inviteError }, { data: authUsers }] =
    await Promise.all([
      client
        .from("athlete_profiles")
        .select("*")
        .order("updated_at", { ascending: false }),
      adminClient().from("athlete_invite_links")
        .select("invited_email,created_at,expires_at,redeemed_at")
        .order("created_at", { ascending: false }).limit(50),
      adminClient().auth.admin.listUsers({ page: 1, perPage: 100 }),
    ]);
  if (error) throw new Error("The approval list could not be loaded.");
  const pendingLegacyInvites = (authUsers?.users ?? [])
    .filter(account => account.invited_at && !account.email_confirmed_at);
  return (
    <div className={styles.page}>
      <a href="/dashboard">← My account</a>
      <h1>Athlete management.</h1>
      <p><Link className="app-button app-button-secondary" href="/admin/emails">View signup email lists ↗</Link></p>
      <div className={styles.grid}>
        <section>
          <h2>Invite an athlete</h2>
          <p>Create a private link for one email address. You send the link yourself; REPPD won’t send an invite.</p>
          <AthleteInviteForm />
          <details>
            <summary>Legacy email invitation</summary>
            <p>This option sends an email directly instead of creating a copyable link.</p>
            <AccountForm action={inviteAthlete} submit="Send legacy email invitation">
              <label>Athlete name<input name="name" required maxLength={100} autoComplete="name" /></label>
              <label>Email address<input name="email" required type="email" maxLength={254} autoComplete="email" /></label>
            </AccountForm>
            {pendingLegacyInvites.length > 0 && <p>Waiting for confirmation: {pendingLegacyInvites.map(account => account.email).filter(Boolean).join(", ")}</p>}
          </details>
        </section>
        <AthleteAccessSearch />
        <section>
          <h2>Invitation status</h2>
          {inviteError ? <p>Invitation history could not be loaded.</p> : !(invites?.length)
            ? <p>No invite links created yet.</p>
            : invites.map((invite, index) => (
              <div className={styles.row} key={`${invite.created_at}-${index}`}>
                <strong>{invite.invited_email}</strong>
                <p>{invite.redeemed_at ? "Accepted" : new Date(invite.expires_at).getTime() <= Date.now() ? "Expired" : "Waiting for acceptance"}</p>
              </div>
            ))}
        </section>
        {profiles?.map((p) => (
          <section key={p.athlete_id}>
            <p>{p.status.toUpperCase()}</p>
            <h2>{p.display_name}</h2>
            {p.photo_path && (
              <img
                src={`/athlete-photo/${p.athlete_id}?v=${encodeURIComponent(p.updated_at)}`}
                alt={p.display_name}
                style={{ width: 160, height: 190, objectFit: "cover" }}
              />
            )}
            <p>
              {p.location} · {p.events.join(" / ")}
            </p>
            <p>{p.headline}</p>
            <p style={{ whiteSpace: "pre-wrap" }}>{p.bio}</p>
            <ul>
              {p.achievements.map((x: string) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
