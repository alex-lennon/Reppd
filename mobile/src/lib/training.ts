import { supabase } from '@/lib/supabase';

export type RunnerPlan = { id: string; title: string; duration_weeks: number; coach_notes: string };
export type CheckIn = 'completed' | 'modified' | 'missed';
export type Workout = {
  id: string;
  plan_id: string;
  week_number: number;
  day_of_week: number;
  time_of_day: 'AM' | 'PM';
  title: string;
  details: string;
  status: 'planned' | CheckIn;
  runner_note: string;
  actual_distance_km: number | null;
  actual_duration_minutes: number | null;
  actual_pace: string;
  coach_reply: string;
};
export type ApprovedWeek = { number: number; workouts: Workout[] };
export type RunnerRequest = {
  id: string;
  athlete_name: string;
  offer_name: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
};
const workoutFields = 'id,plan_id,week_number,day_of_week,time_of_day,title,details,status,runner_note,actual_distance_km,actual_duration_minutes,actual_pace,coach_reply' as const;

export async function getRunnerTraining(userId: string) {
  const [plans, requests] = await Promise.all([
    supabase.from('training_plans').select('id,title,duration_weeks,coach_notes')
      .eq('runner_id', userId).eq('status', 'active').order('created_at', { ascending: false }).limit(50).returns<RunnerPlan[]>(),
    supabase.from('training_plan_requests').select('id,athlete_name,offer_name,status')
      .eq('runner_id', userId).order('created_at', { ascending: false }).limit(50).returns<RunnerRequest[]>(),
  ]);
  if (plans.error || requests.error) throw new Error('Could not load runner training.');
  return { plans: plans.data ?? [], requests: requests.data ?? [] };
}

export async function getApprovedWorkouts(plan: RunnerPlan): Promise<ApprovedWeek[]> {
  // RLS on both tables is authoritative. Also restrict the session query to
  // the exact approved weeks so unpublished sessions are never requested.
  const approved = await supabase.from('training_plan_email_sends').select('week_number').eq('plan_id', plan.id);
  if (approved.error) throw new Error('Could not load approved weeks.');
  const numbers = [...new Set((approved.data ?? []).map(({ week_number }) => Number(week_number)))]
    .filter(n => Number.isInteger(n) && n > 0 && n <= plan.duration_weeks && n <= 52).sort((a,b) => a-b);
  if (!numbers.length) return [];
  const { data, error } = await supabase.from('training_plan_sessions').select(workoutFields)
    .eq('plan_id', plan.id).in('week_number', numbers).order('day_of_week').order('time_of_day').returns<Workout[]>();
  if (error) throw new Error('Could not load workouts.');
  return numbers.map(number => ({
    number,
    workouts: (data ?? []).filter(workout => workout.plan_id === plan.id && workout.week_number === number),
  }));
}

export type CheckInMetrics = { distance: string; duration: string; pace: string };

export function checkInValues(status: CheckIn, note: string, metrics: CheckInMetrics) {
  if (!['completed','modified','missed'].includes(status) || note.trim().length > 1000) throw new Error('Choose a status and keep the note under 1,000 characters.');
  const distance = metrics.distance.trim() === '' ? null : Number(metrics.distance);
  const duration = metrics.duration.trim() === '' ? null : Number(metrics.duration);
  const pace = metrics.pace.trim();
  if (distance !== null && (!Number.isFinite(distance) || distance < 0 || distance > 500))
    throw new Error('Enter a distance between 0 and 500 km, or leave it blank.');
  if (duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 1440))
    throw new Error('Enter a duration between 1 and 1,440 minutes, or leave it blank.');
  if (pace && !/^\d{1,2}:\d{2}(?:\/km)?$/i.test(pace)) throw new Error('Enter pace as minutes:seconds per km, for example 4:30/km.');
  return { status, runner_note: note.trim(), actual_distance_km: distance, actual_duration_minutes: duration, actual_pace: pace };
}

export async function saveWorkoutCheckIn(workout: Workout, values: ReturnType<typeof checkInValues>): Promise<Workout> {
  const { data, error } = await supabase.from('training_plan_sessions')
    .update(values).eq('id', workout.id).eq('plan_id', workout.plan_id)
    .eq('week_number', workout.week_number).select(workoutFields).maybeSingle<Workout>();
  if (error || !data) throw new Error('Could not save check-in.');
  return data;
}
