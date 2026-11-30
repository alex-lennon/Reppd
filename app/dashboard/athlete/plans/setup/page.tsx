import { redirect } from "next/navigation";
import Link from "next/link";
import { requireAccount } from "@/lib/account";
import { AccountForm } from "@/components/account-form";
import { saveTrainingOffer } from "../actions";
import styles from "../../../dashboard.module.css";
import setupStyles from "./setup.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Training plan setup" };

export default async function TrainingPlanSetupPage() {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") redirect("/dashboard");
  const { data: offer } = await client
    .from("training_plan_offers")
    .select("default_duration_weeks,one_time_price_pence,monthly_price_pence")
    .eq("athlete_id", user.id)
    .maybeSingle();

  return <div className={styles.page}>
    <header><div><p>ATHLETE SETUP</p><h1>Training plan setup</h1></div><Link href="/dashboard/athlete/plans" className="button light">Back</Link></header>
    <div className={setupStyles.form}>
    <AccountForm action={saveTrainingOffer} submit="Save settings">
      <section className="app-panel">
        <h2>Training plan</h2>
        <label>Plan length (weeks)<input type="number" name="default_duration_weeks" min="1" max="52" step="1" defaultValue={offer?.default_duration_weeks ?? 10} required/></label>
        <label>Price (£)<input type="number" name="one_time_price_pounds" min="0.01" max="9999.99" step="0.01" defaultValue={offer?.one_time_price_pence == null ? "" : (offer.one_time_price_pence / 100).toFixed(2)} required/></label>
      </section>
      <section className="app-panel">
        <h2>Coaching subscription</h2>
        <label>Monthly price (£)<input type="number" name="monthly_price_pounds" min="0.01" max="9999.99" step="0.01" defaultValue={offer?.monthly_price_pence == null ? "" : (offer.monthly_price_pence / 100).toFixed(2)} placeholder="Optional"/></label>
      </section>
    </AccountForm>
    </div>
  </div>;
}