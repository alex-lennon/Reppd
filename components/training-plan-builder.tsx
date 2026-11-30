"use client";
import { useActionState, useMemo, useState } from "react";
import type { FormResult } from "@/app/auth/actions";
import styles from "./training-plan-builder.module.css";

type Session = { week_number:number; day_of_week:number; time_of_day:"AM"|"PM"; title:string; details:string };
type Template = { id:string; title:string; duration_weeks:number; sessions:Session[] };
type Runner = { id:string; name:string };
const days = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function nextMonday(){const d=new Date();d.setDate(d.getDate()+((8-d.getDay())%7||7));return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
export function TrainingPlanBuilder({ savePlan, templates, runners, defaultWeeks = 10 }: { savePlan:(state:FormResult,data:FormData)=>Promise<FormResult>; templates:Template[]; runners:Runner[]; defaultWeeks?: number }) {
  const [state, action, pending] = useActionState(savePlan, {});
  const [week,setWeek]=useState(1); const [weeks,setWeeks]=useState(defaultWeeks); const [title,setTitle]=useState(""); const [runner,setRunner]=useState(""); const [supportDays,setSupportDays]=useState(28); const [startsOn,setStartsOn]=useState(nextMonday); const [sessions,setSessions]=useState<Session[]>([]);
  const payload=useMemo(()=>JSON.stringify(sessions),[sessions]);
  function addSlot(day:number,time:"AM"|"PM") { if(sessions.some(s=>s.week_number===week&&s.day_of_week===day&&s.time_of_day===time)) return; setSessions(prev=>[...prev,{week_number:week,day_of_week:day,time_of_day:time,title:"",details:""}]); }
  function edit(index:number,key:"title"|"details",value:string) { setSessions(prev=>prev.map((s,i)=>i===index?{...s,[key]:value}:s)); }
  function importPlan(id:string) { const t=templates.find(x=>x.id===id); if(!t)return; setTitle(`${t.title} (copy)`); setWeeks(t.duration_weeks); setSessions(t.sessions.map(s=>({...s}))); setWeek(1); }
  return <section className={styles.wrap}>
    <div className={styles.intro}><p className="eyebrow">COACH WORKSPACE</p><h2>Build a training plan</h2><p>Create a fresh plan for a runner, or copy one of your saved plans and adjust it. Each day has an AM and PM slot for double sessions.</p></div>
    <form action={action}>
      <div className={styles.controls}>
        <label>Plan name<input value={title} onChange={e=>setTitle(e.target.value)} name="title" placeholder="e.g. 10K build — spring race" required maxLength={120}/></label>
        <label>Length in weeks<input type="number" min="1" max="52" value={weeks} onChange={e=>setWeeks(Number(e.target.value))} name="duration_weeks" required/></label>
        <label>Plan starts on<input type="date" value={startsOn} onChange={e=>setStartsOn(e.target.value)} name="starts_on" required/></label>
        <label>Runner <span>(optional; leave blank to save a template)</span><select value={runner} onChange={e=>setRunner(e.target.value)} name="runner_id"><option value="">Reusable plan template</option>{runners.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label>Support period (days)<input type="number" min="1" max="365" value={supportDays} onChange={e=>setSupportDays(Number(e.target.value))} name="support_days"/></label>
        <label>Save as<select name="save_mode"><option value={runner?"draft":"template"}>{runner?"Runner-specific draft":"Reusable plan"}</option><option value={runner?"template":"draft"}>{runner?"Reusable plan":"Runner-specific draft"}</option></select></label>
        <label>Start from a saved plan<select defaultValue="" onChange={e=>importPlan(e.target.value)}><option value="">Blank plan</option>{templates.map(t=><option value={t.id} key={t.id}>{t.title} · {t.duration_weeks} weeks</option>)}</select></label>
      </div>
      <input type="hidden" name="sessions" value={payload}/>
      <div className={styles.weekNav}><button type="button" className="button light" disabled={week<=1} onClick={()=>setWeek(week-1)}>← Previous</button><strong>WEEK {week} OF {weeks}</strong><button type="button" className="button light" disabled={week>=weeks} onClick={()=>setWeek(week+1)}>Next →</button></div>
      <div className={styles.calendar}>{days.map((day,d)=><div className={styles.day} key={day}><h3>{day}</h3>{(["AM","PM"] as const).map(time=>{const idx=sessions.findIndex(s=>s.week_number===week&&s.day_of_week===d&&s.time_of_day===time);return <div className={styles.slot} key={time}><b>{time}</b>{idx<0?<button type="button" onClick={()=>addSlot(d,time)}>＋ Add session</button>:<><input aria-label={`${day} ${time} workout`} placeholder="Workout title" value={sessions[idx].title} onChange={e=>edit(idx,"title",e.target.value)}/><textarea aria-label={`${day} ${time} details`} placeholder="Distance, effort, reps, notes…" value={sessions[idx].details} onChange={e=>edit(idx,"details",e.target.value)}/><button type="button" onClick={()=>setSessions(sessions.filter((_,i)=>i!==idx))}>Remove</button></>}</div>})}</div>)}</div>
      <button className="button dark" disabled={pending}>{pending?"Saving…":"Save plan"}</button>
      {state.error&&<p role="alert">{state.error}</p>}{state.message&&<p role="status">{state.message}</p>}
    </form>
  </section>;
}
