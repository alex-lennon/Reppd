import { AccountForm } from "@/components/account-form";
import { updateRunnerCheckin } from "@/app/dashboard/athlete/plans/actions";
import styles from "./runner-training-plans.module.css";

type Plan = { id: string; title: string; duration_weeks: number; support_days: number; coach_notes: string };
type Session = {
  id: string; plan_id: string; week_number: number; day_of_week: number; time_of_day: string;
  title: string; details: string; status: string; runner_note: string; actual_distance_km: number | null;
  actual_duration_minutes: number | null; actual_pace: string; coach_reply: string;
};
type ApprovedWeek = { plan_id: string; week_number: number };

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const checkInLabels = { planned: "Not checked in", completed: "Completed", modified: "Modified", missed: "Missed" };

function WeekSchedule({ sessions }: { sessions: Session[] }) {
  if (!sessions.length) return <p className={styles.muted}>No workouts this week.</p>;
  return <div className={styles.schedule}>
    {sessions.map(session => <details className={styles.workout} key={session.id}>
      <summary>
        <span className={styles.when}>{weekdays[session.day_of_week]} · {session.time_of_day}</span>
        <strong>{session.title}</strong>
        <span className={styles.status}>{checkInLabels[session.status as keyof typeof checkInLabels] ?? session.status}</span>
      </summary>
      <div className={styles.workoutBody}>
        {session.details && <p className={styles.details}>{session.details}</p>}
        {session.coach_reply && <p className={styles.details}><strong>Coach reply:</strong> {session.coach_reply}</p>}
        <AccountForm action={updateRunnerCheckin} submit="Save workout check-in">
          <input type="hidden" name="session_id" value={session.id} />
          <label>What happened?<select name="status" defaultValue={session.status === "planned" ? "completed" : session.status}><option value="completed">Completed</option><option value="modified">Modified</option><option value="missed">Missed</option></select></label>
          <label>Note for your coach<textarea name="runner_note" defaultValue={session.runner_note} maxLength={1000} rows={2} placeholder="How did it feel? Anything the coach should know?" /></label>
          <div className={styles.metrics}>
            <label>Distance (km)<input name="actual_distance_km" type="number" min="0" max="500" step="0.01" defaultValue={session.actual_distance_km ?? ""} placeholder="e.g. 8.5" /></label>
            <label>Duration (minutes)<input name="actual_duration_minutes" type="number" min="1" max="1440" step="1" defaultValue={session.actual_duration_minutes ?? ""} placeholder="e.g. 42" /></label>
            <label>Average pace<input name="actual_pace" defaultValue={session.actual_pace} placeholder="e.g. 4:30/km" maxLength={30} /></label>
          </div>
        </AccountForm>
      </div>
    </details>)}
  </div>;
}

export function RunnerTrainingPlans({ plans, sessions, approvedWeeks }: { plans: Plan[]; sessions: Session[]; approvedWeeks: ApprovedWeek[] }) {
  if (!plans.length) return null;
  return <section className={styles.plans}>
    {plans.map(plan => {
      const weekNumbers = [...new Set(approvedWeeks.filter(w => w.plan_id === plan.id).map(w => w.week_number))].sort((a, b) => a - b);
      const weeks = weekNumbers.map(number => ({
        number,
        sessions: sessions.filter(s => s.plan_id === plan.id && s.week_number === number)
          .sort((a, b) => a.day_of_week - b.day_of_week || a.time_of_day.localeCompare(b.time_of_day)),
      }));
      // An approved week can be blank, and plans are not necessarily tied to today's date.
      const unfinished = weeks.find(week => week.sessions.some(session => session.status === "planned"));
      const featured = unfinished ?? weeks.findLast(week => week.sessions.length > 0) ?? weeks.at(-1);
      const otherWeeks = weeks.filter(week => week !== featured);

      return <article className={`app-panel ${styles.plan}`} key={plan.id}>
        <header>
          <p className="app-eyebrow">{plan.duration_weeks} WEEK PLAN · {plan.support_days} DAYS SUPPORT</p>
          <h2>{plan.title}</h2>
        </header>
        {featured ? <section className={styles.week} aria-labelledby={`featured-week-${plan.id}`}>
          <h3 id={`featured-week-${plan.id}`}>{unfinished ? "Current week" : "Latest week"}: Week {featured.number}</h3>
          <WeekSchedule sessions={featured.sessions} />
        </section> : <p>No approved weeks yet. Your workouts will appear here when your coach shares them.</p>}
        {otherWeeks.length > 0 && <details className={styles.otherWeeks}>
          <summary>Other approved weeks ({otherWeeks.length})</summary>
          <div className={styles.otherWeekList}>
            {otherWeeks.map(week => <details key={week.number} className={styles.weekDisclosure}>
              <summary>Week {week.number} <span className={styles.muted}> · {week.sessions.length} {week.sessions.length === 1 ? "workout" : "workouts"}</span></summary>
              <WeekSchedule sessions={week.sessions} />
            </details>)}
          </div>
        </details>}
        {plan.coach_notes && <div className={styles.coachNote}><strong>Note from your coach</strong><p className={styles.details}>{plan.coach_notes}</p></div>}
      </article>;
    })}
  </section>;
}
