"use client";

import { startTransition, useActionState, useState } from "react";
import { updateRunnerCheckin } from "@/app/dashboard/athlete/plans/actions";
import styles from "./runner-training-plans.module.css";

export type Session = {
  id: string; plan_id: string; week_number: number; day_of_week: number; time_of_day: string;
  title: string; details: string; status: string; runner_note: string; actual_distance_km: number | null;
  actual_duration_minutes: number | null; actual_pace: string; coach_reply: string;
};

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const checkInLabels = { planned: "Not checked in", completed: "Completed", modified: "Modified", missed: "Missed" };

function RunnerCheckInForm({ session }: { session: Session }) {
  const [result, submit, saving] = useActionState(updateRunnerCheckin, {});
  const [status, setStatus] = useState(session.status === "planned" ? "completed" : session.status);
  const [note, setNote] = useState(session.runner_note ?? "");
  const [distance, setDistance] = useState(session.actual_distance_km?.toString() ?? "");
  const [duration, setDuration] = useState(session.actual_duration_minutes?.toString() ?? "");
  const [pace, setPace] = useState(session.actual_pace ?? "");
  return <form action={submit} onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    startTransition(() => submit(fields));
  }}>
    <fieldset disabled={saving}>
      <input type="hidden" name="session_id" value={session.id} />
      <label>What happened?<select name="status" value={status} onChange={e => setStatus(e.target.value)}><option value="completed">Completed</option><option value="modified">Modified</option><option value="missed">Missed</option></select></label>
      <label>Note for your coach<textarea name="runner_note" value={note} onChange={e => setNote(e.target.value)} maxLength={1000} rows={2} placeholder="How did it feel? Anything the coach should know?" /></label>
      <div className={styles.metrics}>
        <label>Distance (km)<input name="actual_distance_km" type="number" min="0" max="500" step="0.01" value={distance} onChange={e => setDistance(e.target.value)} placeholder="e.g. 8.5" /></label>
        <label>Duration (minutes)<input name="actual_duration_minutes" type="number" min="1" max="1440" step="1" value={duration} onChange={e => setDuration(e.target.value)} placeholder="e.g. 42" /></label>
        <label>Average pace<input name="actual_pace" value={pace} onChange={e => setPace(e.target.value)} placeholder="e.g. 4:30/km" maxLength={30} /></label>
      </div>
      <button className="button dark" type="submit">{saving ? "Saving…" : "Save workout check-in"}</button>
    </fieldset>
    {result.error && <p role="alert">{result.error} Your entries are still here.</p>}
    {result.message && <p role="status">{result.message}</p>}
  </form>;
}

const workoutId = (session: Session) => `workout-${session.plan_id}-${session.id}`;

function openWorkout(session: Session) {
  const target = document.getElementById(workoutId(session));
  if (!(target instanceof HTMLDetailsElement)) return;
  for (let node: HTMLElement | null = target; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) node.open = true;
  }
  target.querySelector("summary")?.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest", behavior: "instant" });
}

function WeekSchedule({ sessions }: { sessions: Session[] }) {
  if (!sessions.length) return <p className={styles.muted}>No workouts this week.</p>;
  return <div className={styles.schedule}>
    {sessions.map(session => <details id={workoutId(session)} className={styles.workout} key={session.id}>
      <summary>
        <span className={styles.when}>{weekdays[session.day_of_week]} · {session.time_of_day}</span>
        <strong>{session.title}</strong>
        <span className={styles.status}>{checkInLabels[session.status as keyof typeof checkInLabels] ?? session.status}</span>
      </summary>
      <div className={styles.workoutBody}>
        {session.details && <p className={styles.details}>{session.details}</p>}
        {session.coach_reply && <p className={styles.details}><strong>Coach reply:</strong> {session.coach_reply}</p>}
        <RunnerCheckInForm key={session.id} session={session} />
      </div>
    </details>)}
  </div>;
}

type Week = { number: number; sessions: Session[] };

function WeekCheckIns({ sessions }: { sessions: Session[] }) {
  if (!sessions.length) return null;
  const logged = sessions.filter(session =>
    session.status === "completed" || session.status === "modified" || session.status === "missed",
  ).length;
  return <span className={styles.muted}>Check-ins: {logged} of {sessions.length}</span>;
}

function WeekDownload({ planTitle, week }: { planTitle: string; week: Week }) {
  if (!week.sessions.length) return null;
  const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();
  // Export only the coach's shared workout prescription. Leave out check-ins,
  // replies, personal notes, IDs and any account information.
  const text = [
    `${oneLine(planTitle)} · Week ${week.number}`,
    ...week.sessions.map(({ day_of_week, time_of_day, title, details }) =>
      [`${weekdays[day_of_week]} ${time_of_day}: ${oneLine(title)}`, details.trim()].filter(Boolean).join("\n")),
  ].join("\n\n") + "\n";
  const slug = planTitle.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48).replace(/^-+|-+$/g, "");
  return <a className={styles.downloadWeek}
    href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
    download={`reppd-${slug || "plan"}-week-${week.number}.txt`}
    aria-label={`Download week ${week.number} for offline use`}>Download week (.txt)</a>;
}

export function RunnerPlanSchedule({ planId, planTitle, weeks }: { planId: string; planTitle: string; weeks: Week[] }) {
  // Plans do not always have a calendar date; blank approved weeks do not block progress.
  const sessions = weeks.flatMap(week => week.sessions);
  const next = sessions.find(session => session.status === "planned");
  const unfinished = weeks.find(week => week.number === next?.week_number);
  const replies = sessions.filter(session => session.coach_reply?.trim()).reverse();
  const latest = weeks.findLast(week => week.sessions.length > 0) ?? weeks.at(-1);
  const suggested = unfinished ?? latest;
  // Hold the opened week in place across a check-in response, even if that save
  // completed the week. Otherwise the form unmounts before showing success.
  const [initialWeekNumber] = useState(suggested?.number);
  const featured = weeks.find(week => week.number === initialWeekNumber) ?? suggested;
  const otherWeeks = weeks.filter(week => week !== featured);

  if (!featured) return <p>No approved weeks yet. Your workouts will appear here when your coach shares them.</p>;
  const heading = featured === unfinished ? "Current week: " : featured === latest && !unfinished ? "Latest week: " : "";
  return <>
    {next && <div className={styles.runnerShortcut}>
      <button className="button dark" type="button" onClick={() => openWorkout(next)}>Go to next workout</button>
      <p className={styles.muted}>{next.title} · Week {next.week_number} · {weekdays[next.day_of_week]} {next.time_of_day}</p>
    </div>}
    {replies.length > 0 && <details className={styles.runnerReplies}>
      <summary>Coach replies ({replies.length})</summary>
      <ul className={styles.replyList}>
        {replies.map(reply => <li key={reply.id}>
          <p><strong>{reply.title}</strong> · Week {reply.week_number}</p>
          <p className={styles.details}>{reply.coach_reply}</p>
          <button type="button" className={styles.openReply} onClick={() => openWorkout(reply)}>Open workout: {reply.title}</button>
        </li>)}
      </ul>
    </details>}
    <section className={styles.week} aria-labelledby={`featured-week-${planId}`}>
      <h3 id={`featured-week-${planId}`}>{heading}Week {featured.number}</h3>
      <WeekCheckIns sessions={featured.sessions} />
      <WeekSchedule sessions={featured.sessions} />
      <WeekDownload planTitle={planTitle} week={featured} />
    </section>
    {otherWeeks.length > 0 && <details className={styles.otherWeeks}>
      <summary>Other approved weeks ({otherWeeks.length})</summary>
      <div className={styles.otherWeekList}>
        {otherWeeks.map(week => <details key={week.number} className={styles.weekDisclosure}>
          <summary>Week {week.number}{" · "}{week.sessions.length
            ? <WeekCheckIns sessions={week.sessions} />
            : <span className={styles.muted}>No workouts</span>}
          </summary>
          <WeekSchedule sessions={week.sessions} />
          <WeekDownload planTitle={planTitle} week={week} />
        </details>)}
      </div>
    </details>}
  </>;
}
