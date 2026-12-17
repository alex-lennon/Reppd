import { redirect } from "next/navigation";
import Link from "next/link";
import { requireAccount } from "@/lib/account";
import { AccountForm } from "@/components/account-form";
import { saveGeneralCoachNote, savePlan } from "./actions";
import { TrainingPlanRequests } from "@/components/training-plan-requests";
import { TrainingWeekPreview } from "@/components/training-week-preview";
import { buildTrainingWeekPreview } from "@/lib/training-week-preview";
import { uuidPattern } from "@/lib/training-offers";
import { CoachCheckInWorkout, type CoachCheckIn } from "@/components/coach-check-in-workout";
import { organiseCheckIns } from "@/lib/training-check-ins";
import { TrainingPlanBuilder } from "@/components/training-plan-builder";
import styles from "../../dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Training plans" };

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ request?: string; draft?: string; saved?: string; preview?: string; week?: string }> }) {
  const params = await searchParams;
  const { client, user, profile } = await requireAccount();
  if (profile.role !== "athlete") redirect("/dashboard");
  const [{ data: plans, error }, { data: sentWeeks, error: approvalError }, { data: offer }, { data: bookings }, { data: requests }, { data: pendingDeliveries, error: pendingError }] = await Promise.all([
    client.from("training_plans").select("id,title,duration_weeks,status,runner_id,coach_notes,starts_on,support_days,draft_revision,draft_approval_started_at,request_id").eq("coach_id", user.id).in("status", ["template", "draft", "active", "completed"]).order("created_at", { ascending: false }),
    client.from("training_plan_email_sends").select("plan_id,week_number").limit(1000),
    client.from("training_plan_offers").select("default_duration_weeks").eq("athlete_id", user.id).maybeSingle(),
    client.from("bookings").select("runner_id,runner_name").eq("athlete_id", user.id).not("runner_id", "is", null),
    client.from("training_plan_requests").select("id,runner_id,runner_name,athlete_name,offer_name,duration_weeks,price_pence,runner_note,status")
      .eq("athlete_id", user.id).order("created_at", { ascending: false }).limit(50),
    client.from("training_plan_week_deliveries").select("plan_id,week_number"),
  ]);
  const previewHref = (id: string, week: number) => `/dashboard/athlete/plans?preview=${id}&week=${week}`;
  if (params.preview !== undefined) {
    const week = Number(params.week);
    const validPreview = uuidPattern.test(params.preview) && Number.isInteger(week) && week >= 1;
    const plan = validPreview
      ? (plans ?? []).find(p => p.id === params.preview && p.runner_id && week <= p.duration_weeks
        && (p.status === "active" || (p.status === "draft" && week === 1))) : undefined;
    const sent = plan && sentWeeks?.some(item => item.plan_id === plan.id && item.week_number === week);
    const pending = plan && (pendingDeliveries?.some(item => item.plan_id === plan.id && item.week_number === week)
      || (plan.status === "draft" && plan.draft_approval_started_at));
    let state: "ready" | "sent" | "pending" | "unavailable" | "error" =
      error || approvalError || pendingError ? "error" : !plan ? "unavailable" : pending ? "pending" : sent ? "sent" : "ready";
    let preview: ReturnType<typeof buildTrainingWeekPreview> | undefined;
    if (plan && state === "ready") {
      const rows = await client.from("training_plan_sessions").select("day_of_week,time_of_day,title,details")
        .eq("plan_id", plan.id).eq("week_number", week).order("day_of_week").order("time_of_day");
      if (rows.error) state = "error";
      else preview = buildTrainingWeekPreview(plan.title, week, rows.data ?? []);
    }
    return <div className={`${styles.page} ${styles.trainingPlansPage}`}>
      <TrainingWeekPreview plan={plan} week={week} state={state} preview={preview}
        retryHref={validPreview ? previewHref(params.preview, week) : undefined}
        editDraftHref={plan?.status === "draft" && state === "ready"
          ? `/dashboard/athlete/plans?draft=${plan.id}#plan-builder` : undefined} />
    </div>;
  }
  const templatePlans = (plans ?? []).filter(plan => plan.status === "template");
  const { data: templateSessions } = templatePlans.length ? await client.from("training_plan_sessions").select("plan_id,week_number,day_of_week,time_of_day,title,details").in("plan_id", templatePlans.map(plan => plan.id)) : { data: [] };
  const templates = templatePlans.map(plan => ({ id: plan.id, title: plan.title, duration_weeks: plan.duration_weeks, sessions: (templateSessions ?? []).filter(session => session.plan_id === plan.id).map(({ plan_id: _planId, ...session }) => session) }));
  const runnerOptions = new Map<string, { id: string; name: string }>();
  for (const booking of bookings ?? []) {
    if (booking.runner_id) runnerOptions.set(booking.runner_id, { id: booking.runner_id, name: booking.runner_name || "Runner" });
  }
  for (const request of requests ?? []) {
    if (request.status === "accepted") runnerOptions.set(request.runner_id, { id: request.runner_id, name: request.runner_name });
  }
  const drafts = (plans ?? []).filter(plan => plan.status === "draft");
  const editable = (plan: (typeof drafts)[number]) => !approvalError && !plan.draft_approval_started_at && !sentWeeks?.some(week => week.plan_id === plan.id);
  const linkedDraft = params.draft && uuidPattern.test(params.draft)
    ? (plans ?? []).find(plan => plan.id === params.draft) : undefined;
  const requestedDraft = linkedDraft?.status === "draft" && editable(linkedDraft) ? linkedDraft : undefined;
  const request = params.request && uuidPattern.test(params.request)
    ? (requests ?? []).find(item => item.id === params.request && item.status === "accepted") : undefined;
  const linkedPlans = new Map((plans ?? []).filter(plan => plan.request_id).map(plan => [plan.request_id, plan]));
  const requestPlans = (requests ?? []).map(item => {
    const plan = linkedPlans.get(item.id);
    if (!plan) return item;
    if (plan.status === "draft") return { ...item, planLink: editable(plan)
      ? { href: `/dashboard/athlete/plans?draft=${plan.id}#plan-builder`, label: "Continue draft" }
      : { href: `/dashboard/athlete/plans#plan-${plan.id}`, label: "View draft status" } };
    if (plan.status === "active") return { ...item, planLink: { href: `/dashboard/athlete/plans#plan-${plan.id}`, label: "View plan" } };
    return { ...item, completed: true };
  });
  if (request && !error) {
    const linked = linkedPlans.get(request.id);
    if (linked?.status === "draft" && editable(linked))
      redirect(`/dashboard/athlete/plans?draft=${linked.id}${params.saved === "request" ? "&saved=request" : ""}#plan-builder`);
    if (linked?.status === "draft" || linked?.status === "active") redirect(`/dashboard/athlete/plans#plan-${linked.id}`);
    if (linked?.status === "completed") redirect("/dashboard/athlete/plans#training-requests");
  }
  if (requestedDraft?.runner_id && !runnerOptions.has(requestedDraft.runner_id))
    runnerOptions.set(requestedDraft.runner_id, { id: requestedDraft.runner_id, name: "Runner" });
  const runners = [...runnerOptions.values()];
  const draftSessions = requestedDraft ? await client.from("training_plan_sessions")
    .select("week_number,day_of_week,time_of_day,title,details").eq("plan_id", requestedDraft.id) : null;
  const initialPlan = requestedDraft?.runner_id && draftSessions && !draftSessions.error ? {
    runnerId: requestedDraft.runner_id, weeks: requestedDraft.duration_weeks,
    draft: { id: requestedDraft.id, revision: requestedDraft.draft_revision, title: requestedDraft.title,
      startsOn: requestedDraft.starts_on, supportDays: requestedDraft.support_days, sessions: draftSessions.data ?? [] },
  } : request ? { runnerId: request.runner_id, weeks: request.duration_weeks ?? undefined, request: { id: request.id, name: request.offer_name } } : undefined;
  const draftsHref = "/dashboard/athlete/plans#runner-drafts";
  const draftReadFailed = Boolean(error || approvalError || draftSessions?.error);
  const draftRecovery = params.draft && !initialPlan?.draft ? (
    draftReadFailed
      ? { message: "We couldn’t load this draft. Try again to open what was saved.", href: linkedDraft ? `/dashboard/athlete/plans?draft=${linkedDraft.id}#plan-builder` : draftsHref, label: linkedDraft ? "Try opening draft again" : "Reload runner drafts" }
      : linkedDraft?.status === "active"
        ? { message: "This draft has already been approved and is now active.", href: `/dashboard/athlete/plans#plan-${linkedDraft.id}`, label: "View active plan" }
        : linkedDraft?.status === "draft" && !editable(linkedDraft)
          ? { message: "Week one is awaiting delivery confirmation. The draft can’t be edited right now.", href: `/dashboard/athlete/plans#plan-${linkedDraft.id}`, label: "View draft status" }
          : { message: "This draft is no longer available to edit.", href: draftsHref, label: "Back to runner drafts" }
  ) : null;
  const activePlans = (plans ?? []).filter(plan => plan.status === "active");
  const activeSections = await Promise.all(activePlans.map(async plan => {
    const rows = await client.from("training_plan_sessions")
      .select("id,week_number,day_of_week,time_of_day,title,status,runner_note,actual_distance_km,actual_duration_minutes,actual_pace,coach_reply")
      .eq("plan_id", plan.id).order("week_number").order("day_of_week").order("time_of_day")
      .returns<CoachCheckIn[]>();
    const approvedWeeks = new Set((sentWeeks ?? []).filter(week => week.plan_id === plan.id).map(week => week.week_number));
    return { plan, failed: !!rows.error, ...organiseCheckIns(rows.data ?? [], approvedWeeks) };
  }));
  const replyCount = activeSections.reduce((count, entry) => count + entry.awaiting.length, 0);
  const inboxIncomplete = Boolean(error || approvalError || activeSections.some(entry => entry.failed));
  return <div className={`${styles.page} ${styles.trainingPlansPage}`}>
    <header><div><p>ATHLETE WORKSPACE / COACHING</p><h1>Training plans</h1><p>Manage runner plans, review progress and send each week when it is ready.</p></div><div className="app-actions"><Link href="/dashboard/athlete/plans/setup" className="button dark">Plan settings</Link><Link href="/dashboard/athlete" className="button light">Back to workspace</Link></div></header>
    {error && <p role="alert">Training plans could not be loaded.</p>}
    {activePlans.length > 0 && <div className={styles.grid}>
      <section id="check-ins" aria-labelledby="check-ins-title" className={styles.checkInInbox}>
        <h2 id="check-ins-title">Check-ins to reply to{replyCount ? ` (${replyCount})` : ""}</h2>
        {inboxIncomplete && <p role="alert">Some check-ins could not be loaded. Refresh to try again.</p>}
        {!replyCount && !inboxIncomplete && <p>You’re caught up. New runner check-ins will appear here.</p>}
        {activeSections.filter(entry => entry.awaiting.length > 0).map(({ plan, awaiting }) => <div key={plan.id}>
          <h3>{plan.title}</h3>
          {plan.runner_id && runnerOptions.has(plan.runner_id) && <p>{runnerOptions.get(plan.runner_id)?.name}</p>}
          {awaiting.map(workout => <CoachCheckInWorkout key={workout.id} workout={workout} />)}
          <Link href={`#plan-${plan.id}`}>View plan and past replies</Link>
        </div>)}
      </section>
    </div>}
    <TrainingPlanRequests requests={requestPlans} view="athlete" />
    {params.request && !request && <p role="alert">This training request could not be opened.</p>}
    {draftRecovery && <div className={styles.grid}><section id="plan-builder" aria-labelledby="draft-recovery">
      <h2 id="draft-recovery">Can’t edit this draft</h2>
      <p role="alert">{draftRecovery.message}</p>
      <Link prefetch={false} className="button light" href={draftRecovery.href}>{draftRecovery.label}</Link>
    </section></div>}
    {params.saved === "request" && initialPlan?.draft && <p role="status">Draft saved.</p>}
    {!error && (!params.request || request) && (!params.draft || initialPlan?.draft) && <TrainingPlanBuilder key={initialPlan?.draft?.id ?? request?.id ?? "new"} initialPlan={initialPlan} savePlan={savePlan} templates={templates} runners={runners} defaultWeeks={offer?.default_duration_weeks ?? 10}/>}
    <div className={styles.grid}>
      <section><h2>Saved templates ({templates.length})</h2><p>Reusable plans are kept here so you can import one when creating a runner’s plan.</p>{templates.length ? templates.map(plan => <p key={plan.id}><strong>{plan.title}</strong> · {plan.duration_weeks} weeks · template</p>) : <p>No saved templates yet. Create one in plan setup.</p>}</section>
      <section id="runner-drafts"><h2>Runner drafts ({drafts.length})</h2><p>Drafts stay private until you approve and email week one.</p>{params.saved === "draft" && <p role="status">Draft updated.</p>}{drafts.length ? drafts.map(plan => <div key={plan.id} id={`plan-${plan.id}`}><p><strong>{plan.title}</strong> · {plan.duration_weeks} weeks</p>{editable(plan) ? <><Link className="button light" href={`/dashboard/athlete/plans?draft=${plan.id}#plan-builder`}>Edit draft</Link><Link className="button dark" href={previewHref(plan.id, 1)}>Preview week 1</Link></> : <p>{approvalError ? "We couldn’t check this draft’s status. Refresh before editing." : "Week one is awaiting delivery confirmation. If this doesn’t clear, contact support before sending again."}</p>}</div>) : <p>No drafts waiting for approval.</p>}</section>
      {activeSections.map(({ plan, awaiting, history, failed }) => <section key={plan.id} id={`plan-${plan.id}`}>
        <p className="eyebrow">ACTIVE RUNNER PLAN · {plan.duration_weeks} WEEKS</p><h2>{plan.title}</h2>
        <h3>Weekly plan emails</h3>{Array.from({ length: plan.duration_weeks }, (_, i) => i + 1).map(week => {
          const sent = sentWeeks?.some(item => item.plan_id === plan.id && item.week_number === week);
          const pending = pendingDeliveries?.some(item => item.plan_id === plan.id && item.week_number === week);
          return <div key={week}><p>Week {week} · {sent ? "email sent" : pending ? "awaiting delivery confirmation" : "ready for your approval"}</p>{pending && !sent && <p>If this doesn’t clear, contact support before sending again.</p>}{!sent && !pending && <Link className="button dark" href={previewHref(plan.id, week)}>Preview week {week}</Link>}</div>;
        })}
        <h3>General note</h3><AccountForm action={saveGeneralCoachNote} submit="Save general note"><input type="hidden" name="plan_id" value={plan.id}/><label>Note for the runner<textarea name="coach_notes" defaultValue={plan.coach_notes} maxLength={2000} rows={3} placeholder="A message about the plan overall…"/></label></AccountForm>
        <h3>Runner check-ins</h3>
        {failed ? <p role="alert">Check-ins for this plan could not be loaded.</p> : <>
          {awaiting.length > 0 && <Link href="#check-ins">{awaiting.length} awaiting a reply ↑</Link>}
          {history.length > 0 ? <details className={styles.checkInHistory}>
            <summary>Past workout replies ({history.length})</summary>
            {history.map(workout => <CoachCheckInWorkout key={workout.id} workout={workout} />)}
          </details> : <p>No past workout replies yet.</p>}
        </>}
      </section>)}
      {!activePlans.length && <section><h2>No active plans yet</h2><p>Once you approve a runner’s first week, their plan will appear here.</p><Link href="/dashboard/athlete/plans#plan-builder" className="button light">Create a plan</Link></section>}
    </div>
  </div>;
}