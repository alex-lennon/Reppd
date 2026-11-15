import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import styles from "@/app/dashboard/dashboard.module.css";
import type { User } from "@supabase/supabase-js";

type PrelaunchEmail = { email: string; created_at: string };

export const dynamic = "force-dynamic";
export const metadata = { title: "Signup email lists" };

export default async function SignupEmailsPage() {
  const { client, user } = await requireAccount();
  const { data: owner, error: ownerError } = await client
    .from("site_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (ownerError || !owner) notFound();

  const db = adminClient();
  const users: User[] = [];
  for (let page = 1; ; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("Account signup emails could not be loaded.");
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }

  const memberRoles = new Map<string, string>();
  for (let offset = 0; offset < users.length; offset += 500) {
    const ids = users.slice(offset, offset + 500).map((account) => account.id);
    if (!ids.length) continue;
    const { data, error } = await db.from("members").select("id,role").in("id", ids);
    if (error) throw new Error("Account types could not be loaded.");
    for (const member of data ?? []) memberRoles.set(member.id, member.role);
  }

  const athletes = users
    .filter((account) => memberRoles.get(account.id) === "athlete" || !!account.invited_at)
    .filter((account) => account.email)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const buyers = users
    .filter((account) => memberRoles.get(account.id) !== "athlete" && !account.invited_at)
    .filter((account) => account.email)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const prelaunch: PrelaunchEmail[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db
      .from("prelaunch_signups")
      .select("email,created_at")
      .order("created_at", { ascending: false })
      .range(offset, offset + 999);
    if (error) throw new Error("Pre-launch signup emails could not be loaded.");
    prelaunch.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }

  return (
    <main className={styles.page}>
      <Link href="/admin">← Athlete management</Link>
      <h1>Signup email lists.</h1>
      <p>Account emails are grouped by account type. Pre-launch email sign-ups are listed separately.</p>
      <div className={styles.grid}>
        <section>
          <h2>Athlete accounts ({athletes.length})</h2>
          {!athletes.length && <p>No athlete accounts yet.</p>}
          {athletes.map((account) => (
            <div className={styles.row} key={account.id}>
              <strong>{account.email}</strong>
              <p>{String(account.user_metadata?.full_name || "Athlete")}</p>
              <p>{account.invited_at && !account.email_confirmed_at ? "Invitation pending" : "Signed up"}</p>
            </div>
          ))}
        </section>
        <section>
          <h2>Buyer accounts ({buyers.length})</h2>
          {!buyers.length && <p>No buyer accounts yet.</p>}
          {buyers.map((account) => (
            <div className={styles.row} key={account.id}>
              <strong>{account.email}</strong>
              <p>{String(account.user_metadata?.full_name || "Buyer")}</p>
              <p>Signed up</p>
            </div>
          ))}
        </section>
        <section>
          <h2>Pre-launch email sign-ups ({prelaunch.length})</h2>
          {!prelaunch.length && <p>No pre-launch sign-ups yet.</p>}
          {prelaunch.map((signup) => (
            <div className={styles.row} key={signup.email}>
              <strong>{signup.email}</strong>
              <p>Joined {new Date(signup.created_at).toLocaleDateString("en-GB")}</p>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
