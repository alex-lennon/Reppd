import { saveCoachReply } from "@/app/dashboard/athlete/plans/actions";
import { CoachWorkoutReply } from "./coach-workout-reply";
import styles from "@/app/dashboard/dashboard.module.css";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export type CoachCheckIn = {
  id: string;
  week_number: number;
  day_of_week: number;
  time_of_day: string;
  title: string;
  status: string;
  runner_note: string | null;
  actual_distance_km: number | null;
  actual_duration_minutes: number | null;
  actual_pace: string | null;
  coach_reply: string | null;
};

export function CoachCheckInWorkout({ workout }: { workout: CoachCheckIn }) {
  const s = workout;
  const logged = [
    s.actual_distance_km != null ? s.actual_distance_km + " km" : null,
    s.actual_duration_minutes != null ? s.actual_duration_minutes + " min" : null,
    s.actual_pace?.trim(),
  ].filter(Boolean).join(" · ");
  return <article className={styles.checkInWorkout}>
    <p><strong>Week {s.week_number} · {days[s.day_of_week]} · {s.time_of_day}</strong></p>
    <p><strong>{s.title}</strong> · {s.status}</p>
    {logged && <p>Runner logged: {logged}</p>}
    {s.runner_note?.trim() && <p className={styles.checkInNote}>Runner note: {s.runner_note}</p>}
    <CoachWorkoutReply id={s.id} title={s.title} previousReply={s.coach_reply ?? ""} action={saveCoachReply} />
  </article>;
}
