import { AccountForm } from "@/components/account-form";
import { updateRunnerCheckin } from "@/app/dashboard/athlete/plans/actions";

type Plan = { id:string; title:string; duration_weeks:number; support_days:number; coach_notes:string };
type Session = { id:string; plan_id:string; week_number:number; day_of_week:number; time_of_day:string; title:string; details:string; status:string; runner_note:string; actual_distance_km:number|null; actual_duration_minutes:number|null; actual_pace:string; coach_reply:string };
const weekdays=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];

export function RunnerTrainingPlans({plans,sessions,approvedWeeks}:{plans:Plan[];sessions:Session[];approvedWeeks:{plan_id:string;week_number:number}[]}) {
  if(!plans.length)return null;
  return <section className="runner-training-plans">
    <div className="app-page-heading"><p className="app-eyebrow">YOUR COACHING</p><h2>Training plans</h2></div>
    {plans.map(plan=><article className="app-panel" key={plan.id}>
      <p className="app-eyebrow">{plan.duration_weeks} WEEK PLAN · {plan.support_days} DAYS SUPPORT</p><h3>{plan.title}</h3>
      {plan.coach_notes&&<div className="runner-plan-general-note"><strong>Note from your coach</strong><p>{plan.coach_notes}</p></div>}
      {sessions.filter(s=>s.plan_id===plan.id&&approvedWeeks.some(w=>w.plan_id===plan.id&&w.week_number===s.week_number)).map(session=><div className="runner-plan-session" key={session.id}>
        <p className="app-eyebrow">WEEK {session.week_number} · {weekdays[session.day_of_week]} · {session.time_of_day}</p><h4>{session.title}</h4>
        {session.details&&<p>{session.details}</p>}{session.coach_reply&&<p><strong>Coach reply:</strong> {session.coach_reply}</p>}
        <p>Status: {session.status==="planned"?"Not checked in":session.status}</p>
        <AccountForm action={updateRunnerCheckin} submit="Save workout check-in">
          <input type="hidden" name="session_id" value={session.id}/>
          <label>What happened?<select name="status" defaultValue={session.status==="planned"?"completed":session.status}><option value="completed">Completed</option><option value="modified">Modified</option><option value="missed">Missed</option></select></label>
          <label>Note for your coach<textarea name="runner_note" defaultValue={session.runner_note} maxLength={1000} rows={2} placeholder="How did it feel? Anything the coach should know?"/></label>
          <label>Distance (km)<input name="actual_distance_km" type="number" min="0" max="500" step="0.01" defaultValue={session.actual_distance_km??""} placeholder="e.g. 8.5"/></label>
          <label>Duration (minutes)<input name="actual_duration_minutes" type="number" min="1" max="1440" step="1" defaultValue={session.actual_duration_minutes??""} placeholder="e.g. 42"/></label>
          <label>Average pace<input name="actual_pace" defaultValue={session.actual_pace} placeholder="e.g. 4:30/km" maxLength={30}/></label>
        </AccountForm>
      </div>)}
    </article>)}
  </section>;
}
