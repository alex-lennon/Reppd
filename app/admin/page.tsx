import { requireAccount } from "@/lib/account";
import { notFound } from "next/navigation";
import { AccountForm } from "@/components/account-form";
import { inviteAthlete, reviewAthlete, enableAthlete } from "./actions";
import styles from "@/app/dashboard/dashboard.module.css";
import { adminClient } from "@/lib/supabase/admin";
export const dynamic = "force-dynamic";
export const metadata = { title: "Athlete approvals" };
export default async function Admin() {
  const { client, user } = await requireAccount();
  const { data: admin } = await client
    .from("site_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!admin) notFound();
  const [{ data: profiles, error }, { data: members, error: memberError }, { data: authUsers, error: authError }] =
    await Promise.all([
      client
        .from("athlete_profiles")
        .select("*")
        .order("updated_at", { ascending: false }),
      client
        .from("members")
        .select("id,full_name,role")
        .order("created_at", { ascending: false }),
      adminClient().auth.admin.listUsers({ page: 1, perPage: 100 }),
    ]);
  if (error || memberError || authError)
    throw new Error("The approval list could not be loaded.");
  const pendingInvitations = (authUsers?.users ?? [])
    .filter((account) => account.invited_at && !account.email_confirmed_at)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <div className={styles.page}>
      <a href="/dashboard">← My account</a>
      <h1>Athlete approvals.</h1>
      <div className={styles.grid}>
        <section>
          <h2>Invite an athlete</h2>
          <p>Send a private invitation. The athlete chooses their password from the email.</p>
          <AccountForm action={inviteAthlete} submit="Send invitation">
            <label>
              Athlete name
              <input name="name" required maxLength={100} autoComplete="name" />
            </label>
            <label>
              Email address
              <input name="email" required type="email" maxLength={254} autoComplete="email" />
            </label>
          </AccountForm>
        </section>
        <section>
          <h2>Give athlete access</h2>
          <p>
            Enable only athletes you have personally checked. They can then
            prepare a private draft.
          </p>
          {members
            ?.filter((m) => m.role === "runner")
            .map((m) => (
              <div className={styles.row} key={m.id}>
                <strong>{m.full_name || "Unnamed account"}</strong>
                <p>Account ID: {m.id}</p>
                <AccountForm
                  action={enableAthlete}
                  submit="Enable athlete access"
                >
                  <input type="hidden" name="id" value={m.id} />
                </AccountForm>
              </div>
            ))}
        </section>
        <section>
          <h2>Invitation status</h2>
          <p>Accounts below are waiting for the athlete to open their email and set a password.</p>
          {pendingInvitations.length === 0 && <p>No pending invitations.</p>}
          {pendingInvitations.map((account) => (
            <div className={styles.row} key={account.id}>
              <strong>{String(account.user_metadata?.full_name || "Invited athlete")}</strong>
              <p>{account.email}</p>
              <p>Invited {new Date(account.created_at).toLocaleDateString("en-GB")}</p>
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
            {p.status === "pending" && (
              <AccountForm action={reviewAthlete} submit="Approve and publish">
                <input type="hidden" name="id" value={p.athlete_id} />
                <input type="hidden" name="approve" value="yes" />
              </AccountForm>
            )}
            {p.status !== "draft" && (
              <AccountForm
                action={reviewAthlete}
                submit="Return to draft / hide"
              >
                <input type="hidden" name="id" value={p.athlete_id} />
                <input type="hidden" name="approve" value="no" />
              </AccountForm>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
