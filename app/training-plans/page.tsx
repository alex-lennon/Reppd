import { redirect } from "next/navigation";
import { requireAccount } from "@/lib/account";
import Link from "next/link";
import { TrainingPlanRequests } from "@/components/training-plan-requests";
import { RunnerTrainingPlans } from "@/components/runner-training-plans";

export const dynamic = "force-dynamic";
export const metadata = { title: "Training plans" };

export default async function TrainingPlansPage({ searchParams }: { searchParams: Promise<{ request?: string }> }) {
  const { request } = await searchParams;
  const { client, user, profile } = await requireAccount("/training-plans");
  if (profile.role === "athlete") redirect("/dashboard/athlete/plans");
  if (profile.role !== "runner") redirect("/dashboard");
  const [{ data: plans, error }, { data: requests }] = await Promise.all([
    client.from("training_plans").select("id,title,duration_weeks,support_days,coach_notes").eq("runner_id", user.id).eq("status", "active").order("created_at", { ascending: false }),
    client.from("training_plan_requests").select("id,runner_name,athlete_name,offer_name,duration_weeks,price_pence,runner_note,status")
      .eq("runner_id", user.id).order("created_at", { ascending: false }).limit(50),
  ]);
  const ids = (plans ?? []).map(plan => plan.id);
  const [{ data: sessions, error: sessionsError }, { data: approvedWeeks, error: weeksError }] = ids.length ? await Promise.all([
    client.from("training_plan_sessions").select("id,plan_id,week_number,day_of_week,time_of_day,title,details,status,runner_note,actual_distance_km,actual_duration_minutes,actual_pace,coach_reply").in("plan_id", ids).order("week_number").order("day_of_week"),
    client.from("training_plan_email_sends").select("plan_id,week_number").in("plan_id", ids),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  return <section className="app-page">
    <div className="app-page-heading"><h1>Training plans</h1></div>
    {error || sessionsError || weeksError ? <div className="app-panel"><p role="alert">Your training plans could not be loaded. Please refresh or contact your coach.</p></div> : plans?.length ? <RunnerTrainingPlans plans={plans} sessions={sessions ?? []} approvedWeeks={approvedWeeks ?? []}/> : <div className="app-panel"><h2>No training plan yet</h2><Link className="button dark" href="/">Browse athletes</Link></div>}
    {request === "sent" && requests?.some(item => item.status === "pending") &&
      <p role="status">Request sent. You haven’t been charged.</p>}
    <TrainingPlanRequests requests={requests ?? []} view="runner" />
  </section>;
}