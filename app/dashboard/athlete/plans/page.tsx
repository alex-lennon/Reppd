import { redirect } from "next/navigation";
import Link from "next/link";
import { requireAccount } from "@/lib/account";
import { AccountForm } from "@/components/account-form";
import { TrainingPlanBuilder } from "@/components/training-plan-builder";
import { markPlanReady, saveCoachReply, saveGeneralCoachNote, savePlan, saveTrainingOffer, saveWeeklyPlanEmail } from "./actions";
import styles from "../../dashboard.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Training plans" };
export default async function PlansPage() {
  const { client,user,profile } = await requireAccount();
  if(profile.role!=="athlete") redirect("/dashboard");
  const [{data:offer,error:offerError},{data:plans,error:plansError},{data:bookings}] = await Promise.all([
    client.from("training_plan_offers").select("one_time_price_pence,support_days,monthly_price_pence").eq("athlete_id",user.id).maybeSingle(),
    client.from("training_plans").select("id,title,duration_weeks,status,runner_id,coach_notes,weekly_email_enabled,weekly_email_day_of_week,weekly_email_hour").eq("coach_id",user.id).in("status",["template","draft","active"]).order("created_at",{ascending:false}),
    client.from("bookings").select("runner_id,runner_name").eq("athlete_id",user.id).not("runner_id","is",null)
  ]);
  const runners=[...new Map((bookings??[]).filter(b=>b.runner_id).map(b=>[b.runner_id!,{id:b.runner_id!,name:b.runner_name||"Runner"}])).values()];
  let templates:{id:string;title:string;duration_weeks:number;sessions:never[]}[]=[];
  if(plans?.length){ const {data:rows}=await client.from("training_plan_sessions").select("plan_id,week_number,day_of_week,time_of_day,title,details").in("plan_id",plans.filter(p=>p.status==="template").map(p=>p.id)); templates=plans.filter(p=>p.status==="template").map(p=>({id:p.id,title:p.title,duration_weeks:p.duration_weeks,sessions:(rows??[]).filter(s=>s.plan_id===p.id).map(({plan_id:_,...s})=>s)})); }
  return <div className={styles.page}>
    <header><div><p>ATHLETE WORKSPACE / COACHING</p><h1>Training plans</h1><p>Set up your personalised-plan offer and build runner-specific plans.</p></div><Link href="/dashboard/athlete" className="button light">Back to workspace</Link></header>
    <div className={styles.grid}>
      <section><h2>Your coaching offer</h2><p>Set a one-off plan price and your own support period. Add an optional discounted monthly offer; runners can cancel at any time.</p>
        <AccountForm action={saveTrainingOffer} submit="Save offer">
          <label>One-off personalised plan price (pence)<input type="number" name="one_time_price_pence" min="1" max="999999" defaultValue={offer?.one_time_price_pence} required/></label>
          <label>Support period in days<input type="number" name="support_days" min="1" max="365" defaultValue={offer?.support_days??28} required/></label>
          <label>Optional monthly coaching price (pence)<input type="number" name="monthly_price_pence" min="1" max="999999" defaultValue={offer?.monthly_price_pence??""} placeholder="Leave blank to not offer monthly coaching"/></label>
        </AccountForm>
        {(offerError||plansError)&&<p role="alert">The training-plan database migration has not been applied yet. Apply <code>database/training-plans.sql</code> to enable saving.</p>}
      </section>
      <section><h2>Your saved plans</h2><p>Templates can be imported into a new plan. Runner drafts stay private until you mark them ready.</p>{templates.length?templates.map(t=><p key={t.id}><strong>{t.title}</strong> · {t.duration_weeks} weeks · reusable template</p>):<p>No reusable plans saved yet.</p>}{plans?.filter(p=>p.status==="draft").map(p=><div key={p.id}><p><strong>{p.title}</strong> · {p.duration_weeks} weeks · draft (runner can’t see this yet)</p><form action={markPlanReady}><input type="hidden" name="plan_id" value={p.id}/><button className="button dark">Mark ready to send</button></form></div>)}</section>
      {plans?.filter(p=>p.status==="active").map(p=><section key={p.id}><h2>{p.title}</h2><p>Runner plan · {p.duration_weeks} weeks</p><h3>Weekly plan email · UK time</h3><AccountForm action={saveWeeklyPlanEmail} submit="Save email schedule"><input type="hidden" name="plan_id" value={p.id}/><label className="check-label"><input type="checkbox" name="weekly_email_enabled" defaultChecked={p.weekly_email_enabled}/>Email this runner their upcoming week</label><label>Send day<select name="weekly_email_day_of_week" defaultValue={p.weekly_email_day_of_week??0}>{["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map((d,i)=><option key={d} value={i}>{d}</option>)}</select></label><label>Send time<select name="weekly_email_hour" defaultValue={p.weekly_email_hour??18}>{Array.from({length:24},(_,i)=><option key={i} value={i}>{String(i).padStart(2,"0")}:00</option>)}</select></label></AccountForm><h3>General note for runner</h3><AccountForm action={saveGeneralCoachNote} submit="Save general note"><input type="hidden" name="plan_id" value={p.id}/><label>Plan note<textarea name="coach_notes" defaultValue={p.coach_notes} maxLength={2000} rows={3} placeholder="A message about the plan overall…"/></label></AccountForm>{(await client.from("training_plan_sessions").select("id,week_number,day_of_week,time_of_day,title,status,runner_note,actual_distance_km,actual_duration_minutes,actual_pace,coach_reply").eq("plan_id",p.id).order("week_number").order("day_of_week")).data?.map(s=><div key={`${p.id}-${s.week_number}-${s.day_of_week}-${s.time_of_day}`}><p><strong>Week {s.week_number} · {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][s.day_of_week]} · {s.time_of_day}</strong>: {s.title} · {s.status}</p>{(s.actual_distance_km||s.actual_duration_minutes||s.actual_pace)&&<p>Runner logged: {[s.actual_distance_km&&`${s.actual_distance_km} km`,s.actual_duration_minutes&&`${s.actual_duration_minutes} min`,s.actual_pace].filter(Boolean).join(' · ')}</p>}{s.runner_note&&<p>Runner note: {s.runner_note}</p>}<p>Coach reply: {s.coach_reply||"No reply yet"}</p><AccountForm action={saveCoachReply} submit="Save workout reply"><input type="hidden" name="session_id" value={s.id}/><label>Reply to this workout<textarea name="coach_reply" defaultValue={s.coach_reply} maxLength={1000} rows={2}/></label></AccountForm></div>)}</section>)}
      <TrainingPlanBuilder savePlan={savePlan} templates={templates} runners={runners}/>
    </div>
  </div>;
}
