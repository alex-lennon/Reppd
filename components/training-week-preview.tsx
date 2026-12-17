import Link from "next/link";
import { AccountForm } from "@/components/account-form";
import { approvePlanWeek } from "@/app/dashboard/athlete/plans/actions";
import type { buildTrainingWeekPreview } from "@/lib/training-week-preview";
import styles from "./training-week-preview.module.css";

type WeekPreview = ReturnType<typeof buildTrainingWeekPreview>;

export function TrainingWeekPreview({ plan, week, state, preview, retryHref, editDraftHref }: {
  plan?: { id: string; title: string };
  week: number;
  state: "ready" | "sent" | "pending" | "unavailable" | "error";
  preview?: WeekPreview;
  retryHref?: string;
  editDraftHref?: string;
}) {
  const returnHref = plan ? `/dashboard/athlete/plans#plan-${plan.id}` : "/dashboard/athlete/plans";
  return <section className={styles.panel}>
    <Link className="button light" href={returnHref}>Back to plans</Link>
    <h1>{plan ? `Preview week ${week}` : "Week preview"}</h1>
    {plan && <p>{plan.title}</p>}
    {state === "unavailable" && <p role="alert">This week isn’t available to preview.</p>}
    {state === "error" && <>
      <p role="alert">The workouts couldn’t be loaded. Refresh and try again.</p>
      {retryHref && <a className="button light" href={retryHref}>Reload preview</a>}
    </>}
    {state === "sent" && <p role="status">Week {week} was approved and emailed. The runner can see it now.</p>}
    {state === "pending" && <p role="status">Delivery is awaiting confirmation. If this doesn’t clear, contact support before sending again.</p>}
    {state === "ready" && plan && preview && (preview.workouts.length ? <>
      <p>These workouts will be shared with your runner and included in the email.</p>
      <ol className={styles.workouts}>{preview.workouts.map(workout => <li key={`${workout.day}-${workout.period}`}>
        <p className={styles.when}>{workout.day} · {workout.period}</p>
        <h2>{workout.title}</h2>
        {workout.details && <p className={styles.details}>{workout.details}</p>}
      </li>)}</ol>
      <AccountForm action={approvePlanWeek} submit={`Approve week ${week} and email runner`}>
        <input type="hidden" name="plan_id" value={plan.id} />
        <input type="hidden" name="week_number" value={week} />
        <input type="hidden" name="preview_fingerprint" value={preview.fingerprint} />
      </AccountForm>
    </> : <>
      <p>Add at least one workout before approving this week.</p>
      {editDraftHref && <Link className="button dark" href={editDraftHref}>Edit draft</Link>}
    </>)}
  </section>;
}
