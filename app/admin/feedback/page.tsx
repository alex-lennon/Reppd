import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccount } from "@/lib/account";
import styles from "@/app/dashboard/dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "REPPD feedback" };

export default async function FeedbackInbox() {
  const { client, user } = await requireAccount();
  const { data: admin } = await client
    .from("site_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!admin) notFound();

  const { data: feedback, error } = await client
    .from("reppd_feedback")
    .select("id,user_id,message,created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("REPPD feedback could not be loaded.");

  const memberIds = [...new Set((feedback ?? []).map((item) => item.user_id).filter((id): id is string => Boolean(id)))];
  const { data: members, error: memberError } = memberIds.length
    ? await client.from("members").select("id,full_name,role").in("id", memberIds)
    : { data: [], error: null };
  if (memberError) throw new Error("Feedback account details could not be loaded.");
  const memberById = new Map((members ?? []).map((member) => [member.id, member]));

  return (
    <div className={styles.page}>
      <Link href="/account">← My account</Link>
      <h1>REPPD feedback.</h1>
      <p>Recent general feedback from account holders. Only the REPPD team can view these messages.</p>
      {!feedback?.length && <p>No feedback has been sent yet.</p>}
      <div className={styles.grid}>
        {feedback?.map((item) => {
          const member = item.user_id ? memberById.get(item.user_id) : null;
          return (
            <section className={styles.row} key={item.id}>
              <p>{member?.full_name || "Former account"}{member?.role ? ` · ${member.role}` : ""}</p>
              <p>{new Date(item.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" })}</p>
              <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.message}</p>
            </section>
          );
        })}
      </div>
    </div>
  );
}
