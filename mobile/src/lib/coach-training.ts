import { supabase } from '@/lib/supabase';
import { getApprovedWorkouts, type RunnerPlan } from '@/lib/training';
import { bookingIdPattern } from '@/lib/bookings';

export type CoachPlan = RunnerPlan & {
  coach_id: string;
  runner_id: string | null;
  status: 'template' | 'draft' | 'active';
  request_id: string | null;
};

export type CoachRequest = {
  id: string;
  athlete_id: string;
  runner_name: string;
  offer_name: string;
  runner_note: string;
  duration_weeks: number | null;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
};

export async function getCoachTraining(coachId: string) {
  if (!bookingIdPattern.test(coachId)) throw new Error('Invalid coach account.');
  const [plans, requests] = await Promise.all([
    supabase.from('training_plans').select('id,coach_id,runner_id,title,status,duration_weeks,coach_notes,request_id')
      .eq('coach_id', coachId).in('status', ['active', 'draft', 'template']).order('created_at', { ascending: false }).limit(50).returns<CoachPlan[]>(),
    supabase.from('training_plan_requests').select('id,athlete_id,runner_name,offer_name,status,runner_note,duration_weeks')
      .eq('athlete_id', coachId).order('created_at', { ascending: false }).limit(50).returns<CoachRequest[]>(),
  ]);
  if (plans.error || requests.error) throw new Error('Could not load coaching workspace.');
  return {
    plans: (plans.data ?? []).filter(plan => plan.coach_id === coachId),
    requests: (requests.data ?? []).filter(request => request.athlete_id === coachId),
  };
}

export async function getCoachCheckIns(coachId: string, plan: CoachPlan) {
  if (plan.coach_id !== coachId || plan.status !== 'active') throw new Error('Check-ins are unavailable.');
  const weeks = await getApprovedWorkouts(plan);
  const logged = weeks.flatMap(week => week.workouts).filter(s =>
    ['completed', 'modified', 'missed'].includes(s.status) || Boolean(s.runner_note?.trim()) ||
    s.actual_distance_km != null || s.actual_duration_minutes != null || Boolean(s.actual_pace?.trim()) || Boolean(s.coach_reply?.trim())
  );
  return { awaiting: logged.filter(s => !s.coach_reply?.trim()), replied: logged.filter(s => s.coach_reply?.trim()) };
}
