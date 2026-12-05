type CheckIn = {
  week_number: number;
  status: string;
  runner_note: string | null;
  actual_distance_km: number | null;
  actual_duration_minutes: number | null;
  actual_pace: string | null;
  coach_reply: string | null;
};

export function runnerWorkoutLogged(workout: CheckIn) {
  return ["completed", "modified", "missed"].includes(workout.status)
    || Boolean(workout.runner_note?.trim())
    || workout.actual_distance_km != null
    || workout.actual_duration_minutes != null
    || Boolean(workout.actual_pace?.trim());
}

export function organiseCheckIns<T extends CheckIn>(workouts: T[], sent: ReadonlySet<number>) {
  const awaiting: T[] = [];
  const history: T[] = [];
  for (const workout of workouts) {
    if (workout.coach_reply?.trim()) history.push(workout);
    else if (sent.has(workout.week_number) && runnerWorkoutLogged(workout)) awaiting.push(workout);
  }
  return { awaiting, history };
}
