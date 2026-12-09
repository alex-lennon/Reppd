"use client";
import { useActionState, useMemo, useState } from "react";
import { copyTrainingWeek } from "@/lib/training-week-copy";
import type { PlanSaveResult } from "@/app/dashboard/athlete/plans/actions";
import styles from "./training-plan-builder.module.css";

type Session = { week_number:number; day_of_week:number; time_of_day:"AM"|"PM"; title:string; details:string };
type Template = { id:string; title:string; duration_weeks:number; sessions:Session[] };
type Runner = { id:string; name:string };
type InitialPlan = { runnerId: string; weeks?: number; request?: { id: string; name: string }; draft?: { id: string; revision: number; title: string; startsOn: string; supportDays: number; sessions: Session[] } };
const days = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function nextMonday(){const d=new Date();d.setDate(d.getDate()+((8-d.getDay())%7||7));return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
export function TrainingPlanBuilder({ savePlan, templates, runners, defaultWeeks = 10, initialPlan }: { savePlan:(state:PlanSaveResult,data:FormData)=>Promise<PlanSaveResult>; templates:Template[]; runners:Runner[]; defaultWeeks?: number; initialPlan?: InitialPlan }) {
  const [state, action, pending] = useActionState(savePlan, {});
  const draft = initialPlan?.draft;
  const request = initialPlan?.request;
  const [week,setWeek]=useState(1); const [weeks,setWeeks]=useState(initialPlan?.weeks ?? defaultWeeks); const [title,setTitle]=useState(draft?.title ?? request?.name ?? ""); const [runner,setRunner]=useState(initialPlan?.runnerId ?? ""); const [supportDays,setSupportDays]=useState(draft?.supportDays ?? 28); const [startsOn,setStartsOn]=useState(draft?.startsOn ?? nextMonday); const [sessions,setSessions]=useState<Session[]>(draft?.sessions ?? []);
  const [copyFrom, setCopyFrom] = useState(0);
  const [copyMessage, setCopyMessage] = useState("");
  const validDuration = Number.isInteger(weeks) && weeks >= 1 && weeks <= 52;
  const lastSessionWeek = sessions.reduce((latest, session) => Math.max(latest, session.week_number), 0);
  const durationBlocked = validDuration && lastSessionWeek > weeks;
  const visibleWeeks = validDuration ? weeks : Math.max(1, week);
  const sourceWeeks = [...new Set(sessions.filter(s => s.week_number !== week && s.week_number >= 1
    && s.week_number <= weeks && s.title.trim()).map(s => s.week_number))].sort((a,b) => a-b);
  const canCopy = week >= 1 && week <= weeks && sourceWeeks.length > 0 && !sessions.some(s => s.week_number === week);
  const moveWeek = (next: number) => { setWeek(next); setCopyFrom(0); setCopyMessage(""); };
  function changeDuration(next: number) {
    setWeeks(next);
    if (Number.isInteger(next) && next >= 1 && next <= 52 && week > next) moveWeek(next);
    else { setCopyFrom(0); setCopyMessage(""); }
  }
  const payload=useMemo(()=>JSON.stringify(sessions),[sessions]);
  function addSlot(day:number,time:"AM"|"PM") { if(sessions.some(s=>s.week_number===week&&s.day_of_week===day&&s.time_of_day===time)) return; setSessions(prev=>[...prev,{week_number:week,day_of_week:day,time_of_day:time,title:"",details:""}]); }
  function edit(index:number,key:"title"|"details",value:string) { setSessions(prev=>prev.map((s,i)=>i===index?{...s,[key]:value}:s)); }
  function importPlan(id:string) { const t=templates.find(x=>x.id===id); if(!t)return; setTitle(`${t.title} (copy)`); setWeeks(t.duration_weeks); setSessions(t.sessions.map(s=>({...s}))); moveWeek(1); }
  return <section id="plan-builder" className={styles.wrap}>
    <div className={styles.intro}><p className="eyebrow">COACH WORKSPACE</p><h2>{draft ? "Edit runner draft" : "Build a training plan"}</h2><p>{draft ? "Update workouts before approving week one." : "Create a fresh plan for a runner, or copy one of your saved plans and adjust it. Each day has an AM and PM slot for double sessions."}</p></div>
    <form action={action} onSubmit={event => { if (!validDuration || durationBlocked) event.preventDefault(); }}>
      <div className={styles.controls}>
        <label>Plan name<input value={title} onChange={e=>setTitle(e.target.value)} name="title" placeholder="e.g. 10K build — spring race" required maxLength={120}/></label>
        <label>Weeks<input type="number" min="1" max="52" value={weeks || ""} onChange={e=>changeDuration(Number(e.target.value))}
          name="duration_weeks" aria-describedby={durationBlocked ? "plan-duration-warning" : undefined} required/></label>
        <label>Start date<input type="date" value={startsOn} onChange={e=>setStartsOn(e.target.value)} name="starts_on" required/></label>
        <label>Runner<select value={runner} onChange={e=>setRunner(e.target.value)} name="runner_id" disabled={!!(draft || request)}><option value="">Reusable plan template</option>{runners.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label>Support days<input type="number" min="0" max="365" value={supportDays} onChange={e=>setSupportDays(Number(e.target.value))} name="support_days"/></label>
        {draft ? <><input type="hidden" name="save_mode" value="draft" /><input type="hidden" name="runner_id" value={runner} /><input type="hidden" name="draft_id" value={draft.id} /><input type="hidden" name="revision" value={draft.revision} /></> : request ? <><input type="hidden" name="save_mode" value="draft" /><input type="hidden" name="runner_id" value={runner}/><input type="hidden" name="request_id" value={request.id}/></> : <label>Save as<select name="save_mode"><option value={runner?"draft":"template"}>{runner?"Runner-specific draft":"Reusable plan"}</option><option value={runner?"template":"draft"}>{runner?"Reusable plan":"Runner-specific draft"}</option></select></label>}
        <label>Use template<select defaultValue="" onChange={e=>importPlan(e.target.value)}><option value="">Blank plan</option>{templates.map(t=><option value={t.id} key={t.id}>{t.title} · {t.duration_weeks} weeks</option>)}</select></label>
      </div>
      <input type="hidden" name="sessions" value={payload}/>
      {durationBlocked && <div className={styles.durationWarning}>
        <p role="status" id="plan-duration-warning">Week {lastSessionWeek} still has sessions. Restore the plan length to review or remove them before shortening it.</p>
        <button type="button" onClick={() => { changeDuration(lastSessionWeek); moveWeek(lastSessionWeek); }}>Restore to {lastSessionWeek} weeks</button>
      </div>}
      <div className={styles.weekNav}>
        <button type="button" className="button light" disabled={week<=1} onClick={()=>moveWeek(week-1)}>← Previous</button>
        <div className={styles.weekPicker}>
          <select aria-label="Jump to week" value={week} disabled={!validDuration} onChange={e=>moveWeek(Number(e.target.value))}>
            {Array.from({ length: visibleWeeks }, (_, index) => <option value={index + 1} key={index + 1}>Week {index + 1}</option>)}
          </select>
          <span>of {visibleWeeks}</span>
        </div>
        <button type="button" className="button light" disabled={!validDuration || week>=weeks} onClick={()=>moveWeek(week+1)}>Next →</button>
      </div>
      {canCopy && <div className={styles.copyWeek}>
        <label>Copy workouts from
          <select value={sourceWeeks.includes(copyFrom) ? copyFrom : 0} onChange={e => setCopyFrom(Number(e.target.value))}>
            <option value={0}>Choose a week</option>
            {sourceWeeks.map(number => <option key={number} value={number}>Week {number}</option>)}
          </select>
        </label>
        <button type="button" className="button light" disabled={!sourceWeeks.includes(copyFrom) || pending} onClick={() => {
          const copy = copyTrainingWeek(sessions, copyFrom, week, weeks);
          if (!copy) return;
          setSessions(previous => copyTrainingWeek(previous, copyFrom, week, weeks)?.sessions ?? previous);
          setCopyMessage(`Copied ${copy.count} ${copy.count === 1 ? "workout" : "workouts"} from week ${copyFrom}. Save the plan to keep them.`);
          setCopyFrom(0);
        }}>Copy workouts</button>
      </div>}
      {copyMessage && <p role="status">{copyMessage}</p>}
      <div className={styles.calendar}>{days.map((day,d)=><div className={styles.day} key={day}><h3>{day}</h3>{(["AM","PM"] as const).map(time=>{const idx=sessions.findIndex(s=>s.week_number===week&&s.day_of_week===d&&s.time_of_day===time);return <div className={styles.slot} key={time}><b>{time}</b>{idx<0?<button type="button" onClick={()=>addSlot(d,time)}>＋ Add session</button>:<><input aria-label={`${day} ${time} workout`} placeholder="Workout title" value={sessions[idx].title} onChange={e=>edit(idx,"title",e.target.value)}/><textarea aria-label={`${day} ${time} details`} placeholder="Distance, effort, reps, notes…" value={sessions[idx].details} onChange={e=>edit(idx,"details",e.target.value)}/><button type="button" onClick={()=>setSessions(sessions.filter((_,i)=>i!==idx))}>Remove</button></>}</div>})}</div>)}</div>
      <button className="button dark" disabled={pending || !validDuration || durationBlocked}>{pending?"Saving…":"Save plan"}</button>
      {draft && <a href="/dashboard/athlete/plans#runner-drafts">Back to drafts</a>}
      {state.error&&<p role="alert">{state.error}</p>}
      {draft && state.recoverDraft && <p><a href={`/dashboard/athlete/plans?draft=${draft.id}#plan-builder`} target="_blank" rel="noopener noreferrer">Open latest version in a new tab</a></p>}
      {state.message&&<p role="status">{state.message}</p>}
    </form>
  </section>;
}
