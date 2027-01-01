import { supabase } from '@/lib/supabase';
import { getApprovedWorkouts, type RunnerPlan, type Workout } from '@/lib/training';
import { nativeCoachRequestResponse } from '@/lib/coach-request-response';
import { nativeRequestDraft } from '@/lib/coach-request-draft';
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
  runner_id?: string;
  price_pence?: number;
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
    supabase.from('training_plan_requests').select('id,athlete_id,runner_name,offer_name,status,runner_note,duration_weeks' + (nativeRequestDraft || nativeCoachRequestResponse ? ',runner_id' : '') + (nativeCoachRequestResponse ? ',price_pence' : ''))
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

export type CoachInboxSection = {
  plan: CoachPlan;
  awaiting: Workout[];
  failed: boolean;
};

export async function getCoachInbox(coachId: string, plans: CoachPlan[]): Promise<CoachInboxSection[]> {
  if (!bookingIdPattern.test(coachId)) throw new Error('Invalid coach account.');
  const active = [...new Map(plans.filter(plan => plan.coach_id === coachId &&
    plan.status === 'active' && Boolean(plan.runner_id) && bookingIdPattern.test(plan.id))
    .map(plan => [plan.id, plan])).values()];
  // Bound concurrent reads when a coach has a full workspace. Each request
  // still uses the exact plan and only its approved weeks.
  const sections: CoachInboxSection[] = [];
  for (let i = 0; i < active.length; i += 4) {
    sections.push(...await Promise.all(active.slice(i, i + 4).map(async plan => {
      try {
        const { awaiting } = await getCoachCheckIns(coachId, plan);
        return { plan, awaiting, failed: false };
      } catch {
        return { plan, awaiting: [], failed: true };
      }
    })));
  }
  return sections;
}

export async function saveCoachWorkoutReply(coachId: string, plan: CoachPlan, workout: Workout, text: string) {
  const reply = text.trim();
  if (reply.length > 1000) throw new Error('Keep your reply to 1,000 characters or fewer.');
  if (!bookingIdPattern.test(workout.id) || workout.plan_id !== plan.id || !plan.runner_id)
    throw new Error('This workout is unavailable.');
  if (!reply && !workout.coach_reply) throw new Error('Write a reply before saving.');
  // Confirm the workout is still shared and logged. The DB enforces coach
  // ownership and prohibits changing the runner's check-in fields.
  const current = await getCoachCheckIns(coachId, plan);
  const matching = [...current.awaiting, ...current.replied].find(item =>
    item.id === workout.id && item.week_number === workout.week_number);
  if (!matching || matching.coach_reply !== workout.coach_reply)
    throw new Error('This check-in changed. Copy your draft, then reopen the plan to see the latest reply.');
  // Guard against a web edit between reading the workout and saving it.
  const { data, error } = await supabase.from('training_plan_sessions')
    .update({ coach_reply: reply }).eq('id', workout.id).eq('plan_id', plan.id)
    .eq('week_number', workout.week_number).eq('coach_reply', workout.coach_reply)
    .select('id,plan_id,week_number,coach_reply').maybeSingle<Pick<Workout, 'id' | 'plan_id' | 'week_number' | 'coach_reply'>>();
  if (error || !data || data.id !== workout.id || data.plan_id !== plan.id ||
    data.week_number !== workout.week_number || data.coach_reply !== reply)
    throw new Error('Could not confirm your reply was saved. Your draft is still here.');
  return { ...matching, coach_reply: reply };
}

export const nativeCoachNotes = process.env.EXPO_PUBLIC_REPPD_NATIVE_COACH_NOTES === 'true';

type CoachNoteRow = Pick<CoachPlan, 'id' | 'coach_id' | 'runner_id' | 'status' | 'coach_notes'>;
const noteFields = 'id,coach_id,runner_id,status,coach_notes';
const noteUnavailable = 'Could not verify this active plan.';
const noteConflict = 'Could not confirm the note was saved. Your draft is still here. Reload the latest note before saving again.';

async function verifyNoteCoach(coachId: string) {
  if (!bookingIdPattern.test(coachId)) throw new Error(noteUnavailable);
  const auth = await supabase.auth.getUser();
  if (auth.error || auth.data.user?.id !== coachId) throw new Error(noteUnavailable);
  const member = await supabase.from('members').select('id,role').eq('id', coachId).maybeSingle<{id:string; role:string}>();
  if (member.error || member.data?.id !== coachId || member.data.role !== 'athlete')
    throw new Error(noteUnavailable);
}

function validNote(row: CoachNoteRow | null, plan: CoachPlan, coachId: string): row is CoachNoteRow {
  return !!row && row.id === plan.id && row.coach_id === coachId && row.runner_id === plan.runner_id &&
    row.status === 'active' && typeof row.coach_notes === 'string' && row.coach_notes.length <= 2000;
}

export async function getCoachNote(coachId: string, plan: CoachPlan): Promise<string> {
  if (!nativeCoachNotes || plan.coach_id !== coachId || plan.status !== 'active' || !bookingIdPattern.test(plan.id) ||
    !plan.runner_id || !bookingIdPattern.test(plan.runner_id)) throw new Error(noteUnavailable);
  await verifyNoteCoach(coachId);
  const {data,error} = await supabase.from('training_plans').select(noteFields)
    .eq('id',plan.id).eq('coach_id',coachId).eq('runner_id',plan.runner_id).eq('status','active')
    .maybeSingle<CoachNoteRow>();
  if (error || !validNote(data,plan,coachId)) throw new Error(noteUnavailable);
  await verifyNoteCoach(coachId);
  return data.coach_notes;
}

export async function saveCoachNote(coachId: string, plan: CoachPlan, previous: string, text: string): Promise<string> {
  if (!nativeCoachNotes) throw new Error(noteUnavailable);
  const note = text.trim();
  if (note.length > 2000) throw new Error('Keep your note to 2,000 characters or fewer.');
  if (previous === note) return previous;
  // Recheck the plan, role and previous value. The conditional PATCH also
  // guards an intervening edit after that read; never change another field.
  if (await getCoachNote(coachId,plan) !== previous) throw new Error(noteConflict);
  // The previous note may contain private information. Pass both notes
  // in the RPC request body, not as a URL query filter.
  const {data,error} = await supabase.rpc('save_training_plan_coach_note', {
    p_plan_id: plan.id, p_coach_id: coachId, p_runner_id: plan.runner_id,
    p_previous: previous, p_note: note,
  });
  if (error || data !== true || await getCoachNote(coachId,plan) !== note) throw new Error(noteConflict);
  return note;
}

type CoachWeekPlan = Pick<CoachPlan, 'id' | 'coach_id' | 'status' | 'duration_weeks' | 'title'>;
type ScheduledWorkout = Pick<Workout, 'id' | 'plan_id' | 'week_number' | 'day_of_week' | 'time_of_day' | 'title' | 'details'>;
export type CoachWeek = { plan: CoachWeekPlan; week: number; shared: boolean; workouts: ScheduledWorkout[] };

export async function getCoachWeek(coachId: string, planId: string, week: number): Promise<CoachWeek> {
  if (!bookingIdPattern.test(coachId) || !bookingIdPattern.test(planId) || !Number.isInteger(week) || week < 1 || week > 52)
    throw new Error('This week is unavailable.');
  // Confirm this is still the coach's own saved plan before reading even a
  // single scheduled session. Runner-visible approval remains server-owned.
  const { data: plan, error } = await supabase.from('training_plans')
    .select('id,coach_id,status,duration_weeks,title').eq('id', planId).eq('coach_id', coachId)
    .maybeSingle<CoachWeekPlan>();
  if (error || !plan || plan.id !== planId || plan.coach_id !== coachId
    || !['active','draft','template'].includes(plan.status)
    || !Number.isInteger(plan.duration_weeks) || plan.duration_weeks < week || plan.duration_weeks > 52)
    throw new Error('This plan or week is no longer available. Reopen it from your workspace.');
  const [sessions, approvals] = await Promise.all([
    supabase.from('training_plan_sessions').select('id,plan_id,week_number,day_of_week,time_of_day,title,details')
      .eq('plan_id', planId).eq('week_number', week).order('day_of_week').order('time_of_day').limit(14)
      .returns<ScheduledWorkout[]>(),
    plan.status === 'active' ? supabase.from('training_plan_email_sends').select('plan_id,week_number')
      .eq('plan_id', planId).eq('week_number', week).maybeSingle<{plan_id: string; week_number: number}>()
      : Promise.resolve({data: null, error: null}),
  ]);
  if (sessions.error || approvals.error) throw new Error('Could not load this week.');
  if (approvals.data && (approvals.data.plan_id !== planId || approvals.data.week_number !== week))
    throw new Error('Could not verify whether this week is shared.');
  const workouts = (sessions.data ?? []).filter(row => row.plan_id === planId && row.week_number === week
    && bookingIdPattern.test(row.id) && Number.isInteger(row.day_of_week) && row.day_of_week >= 0 && row.day_of_week <= 6
    && ['AM','PM'].includes(row.time_of_day));
  return { plan, week, shared: plan.status === 'active' && Boolean(approvals.data), workouts };
}
