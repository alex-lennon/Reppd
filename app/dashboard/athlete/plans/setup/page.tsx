import { redirect } from "next/navigation";
import Link from "next/link";
import { requireAccount } from "@/lib/account";
import { AccountForm } from "@/components/account-form";
import { TrainingPlanBuilder } from "@/components/training-plan-builder";
import { savePlan, saveTrainingOffer } from "../actions";
import styles from "../../../dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Training plan setup" };

export default async function TrainingPlanSetupPage() {
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") redirect("/dashboard");
  const [{ data: offer, error: offerError }, { data: plans, error: plansError }, { data: bookings }] = await Promise.all([
    client.from("training_plan_offers").select("one_time_price_pence,support_days,monthly_price_pence,additional_checkin_call_price_pence").eq("athlete_id", user.id).maybeSingle(),
    client.from("training_plans").select("id,title,duration_weeks,status,runner_id").eq("coach_id", user.id).in("status", ["template", "draft", "active"]).order("created_at", { ascending: false }),
    client.from("bookings").select("runner_id,runner_name").eq("athlete_id", user.id).not("runner_id", "is", null),
  ]);
  const runners = [...new Map((bookings ?? []).filter(b => b.runner_id).map(b => [b.runner_id!, { id: b.runner_id!, name: b.runner_name || "Runner" }])).values()];
  const templatePlans = (plans ?? []).filter(plan => plan.status === "template");
  const { data: rows } = templatePlans.length ? await client.from("training_plan_sessions").select("plan_id,week_number,day_of_week,time_of_day,title,details").in("plan_id", templatePlans.map(plan => plan.id)) : { data: [] };
  const templates = templatePlans.map(plan => ({ id: plan.id, title: plan.title, duration_weeks: plan.duration_weeks, sessions: (rows ?? []).filter(session => session.plan_id === plan.id).map(({ plan_id: _id, ...session }) => session) }));
  return <div className={styles.page}>
    <header><div><p>ATHLETE SETUP / TRAINING PLANS</p><h1>Plan setup</h1><p>Set your offer and build a personalised weekly calendar for each runner.</p></div><Link href="/dashboard/athlete/plans" className="button light">Back to Training plans</Link></header>
    <div className={styles.grid}>
      <section><h2>Your coaching offer</h2><p>Choose whether to offer a one-off plan, monthly coaching or both. Monthly coaching includes one 30-minute check-in each month; runners can cancel anytime.</p>
        <AccountForm action={saveTrainingOffer} submit="Save offer">
          <label>One-off personalised plan price (pence)<input type="number" name="one_time_price_pence" min="1" max="999999" defaultValue={offer?.one_time_price_pence} required/></label>
          <label>Support period in days<input type="number" name="support_days" min="1" max="365" defaultValue={offer?.support_days ?? 28} required/></label>
          <label>Optional monthly coaching price (pence)<input type="number" name="monthly_price_pence" min="1" max="999999" defaultValue={offer?.monthly_price_pence ?? ""} placeholder="Leave blank to not offer monthly coaching"/></label>
          <label>Extra 30-minute check-in call price (pence)<input type="number" name="additional_checkin_call_price_pence" min="1" max="999999" defaultValue={offer?.additional_checkin_call_price_pence ?? ""} placeholder="Optional"/></label>
        </AccountForm>
        {(offerError || plansError) && <p role="alert">The training-plan database migration has not been applied yet. Apply <code>database/training-plans.sql</code> to enable saving.</p>}
      </section>
      <TrainingPlanBuilder savePlan={savePlan} templates={templates} runners={runners}/>
    </div>
  </div>;
}