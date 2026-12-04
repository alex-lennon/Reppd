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

export async function saveWorkoutCheckIn(workout: Workout, status: CheckIn, note: string): Promise<Workout> {
  if (!['completed','modified','missed'].includes(status) || note.trim().length > 1000) throw new Error('Invalid check-in.');
  const { data, error } = await supabase.from('training_plan_sessions')
    .update({ status, runner_note: note.trim() }).eq('id', workout.id).eq('plan_id', workout.plan_id)
    .eq('week_number', workout.week_number).select(workoutFields).maybeSingle<Workout>();
  if (error || !data) throw new Error('Could not save check-in.');
  return data;
}
