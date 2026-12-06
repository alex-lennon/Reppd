import { RunnerPlanSchedule, type Session } from "./runner-plan-schedule";
import styles from "./runner-training-plans.module.css";

type Plan = { id: string; title: string; duration_weeks: number; support_days: number; coach_notes: string };
type ApprovedWeek = { plan_id: string; week_number: number };

export function RunnerTrainingPlans({ plans, sessions, approvedWeeks }: { plans: Plan[]; sessions: Session[]; approvedWeeks: ApprovedWeek[] }) {
  if (!plans.length) return null;
  return <section className={styles.plans}>
    {plans.map(plan => {
      const weekNumbers = [...new Set(approvedWeeks.filter(w => w.plan_id === plan.id).map(w => w.week_number))].sort((a, b) => a - b);
      // Filter on the server before passing sessions into the interactive schedule.
      const weeks = weekNumbers.map(number => ({
        number,
        sessions: sessions.filter(s => s.plan_id === plan.id && s.week_number === number)
          .sort((a, b) => a.day_of_week - b.day_of_week || a.time_of_day.localeCompare(b.time_of_day)),
      }));
      return <article className={`app-panel ${styles.plan}`} key={plan.id}>
        <header>
          <p className="app-eyebrow">{plan.duration_weeks} WEEK PLAN · {plan.support_days} DAYS SUPPORT</p>
          <h2>{plan.title}</h2>
        </header>
        <RunnerPlanSchedule planId={plan.id} planTitle={plan.title} weeks={weeks} />
        {plan.coach_notes && <div className={styles.coachNote}><strong>Note from your coach</strong><p className={styles.details}>{plan.coach_notes}</p></div>}
      </article>;
    })}
  </section>;
}
