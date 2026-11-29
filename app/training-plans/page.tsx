import { redirect } from "next/navigation";
import { requireAccount } from "@/lib/account";
import { RunnerTrainingPlans } from "@/components/runner-training-plans";

export const dynamic = "force-dynamic";
export const metadata = { title: "Training plans" };

export default async function TrainingPlansPage() {
  const { client, user, profile } = await requireAccount();
  if (profile.role === "athlete") redirect("/dashboard/athlete/plans");
  if (profile.role !== "runner") redirect("/dashboard");
  const { data: plans, error } = await client.from("training_plans").select("id,title,duration_weeks,support_days,coach_notes").eq("runner_id", user.id).eq("status", "active").order("created_at", { ascending: false });
  const ids = (plans ?? []).map(plan => plan.id);
  const [{ data: sessions }, { data: approvedWeeks }] = ids.length ? await Promise.all([
    client.from("training_plan_sessions").select("id,plan_id,week_number,day_of_week,time_of_day,title,details,status,runner_note,actual_distance_km,actual_duration_minutes,actual_pace,coach_reply").in("plan_id", ids).order("week_number").order("day_of_week"),
    client.from("training_plan_email_sends").select("plan_id,week_number").in("plan_id", ids),
  ]) : [{ data: [] }, { data: [] }];
  return <section className="app-page">
    <div className="app-page-heading"><p className="app-eyebrow">YOUR COACHING</p><h1>Training plans</h1><p>Your coach’s approved weeks, check-ins and notes.</p></div>
    {error ? <div className="app-panel"><p>Your training plans could not be loaded. Please refresh or contact your coach.</p></div> : plans?.length ? <RunnerTrainingPlans plans={plans} sessions={sessions ?? []} approvedWeeks={approvedWeeks ?? []}/> : <div className="app-panel"><h2>No training plan yet</h2><p>When a coach creates and approves your plan, it will appear here.</p></div>}
  </section>;
}