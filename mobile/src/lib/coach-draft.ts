import type { SupabaseClient } from '@supabase/supabase-js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const planFields = 'id,coach_id,runner_id,status,title,duration_weeks,starts_on,support_days,draft_revision,draft_approval_started_at';
const sessionFields = 'id,plan_id,week_number,day_of_week,time_of_day,title,details';
const unavailable = 'This draft is no longer available to edit.';
const conflict = 'This draft changed or approval started. Your edits are still here. Open the latest saved draft before trying again.';

export type DraftWorkout = {
  week_number: number; day_of_week: number; time_of_day: 'AM' | 'PM'; title: string; details: string;
};
export type DraftPlan = {
  id: string; coach_id: string; runner_id: string; status: 'draft'; title: string;
  duration_weeks: number; starts_on: string; support_days: number;
  draft_revision: number; draft_approval_started_at: null;
};
export type DraftEdits = Pick<DraftPlan, 'title' | 'duration_weeks' | 'starts_on' | 'support_days'> & {
  workouts: DraftWorkout[];
};
export type DraftSnapshot = { plan: DraftPlan; workouts: DraftWorkout[] };
type DraftSessionRow = DraftWorkout & { id: string; plan_id: string };

const integer = (n: unknown, min: number, max: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
const isCalendarDate = (s: unknown, monday = false): s is string => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const date = new Date(s + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(s) && (!monday || date.getUTCDay() === 1);
};
const validPlan = (p: DraftPlan | null, coachId: string, planId: string): p is DraftPlan =>
  !!p && p.id === planId && p.coach_id === coachId && uuid.test(p.runner_id ?? '') && p.status === 'draft' &&
  p.draft_approval_started_at === null && integer(p.draft_revision, 0, 999_999_999) &&
  integer(p.duration_weeks, 1, 52) && typeof p.title === 'string' && !!p.title.trim() && p.title.length <= 120 &&
  isCalendarDate(p.starts_on) && integer(p.support_days, 0, 365);

export function validateDraftEdits(edits: DraftEdits): string | null {
  if (typeof edits.title !== 'string' || !edits.title.trim() || edits.title.trim().length > 120) return 'Add a plan name (up to 120 characters).';
  if (!integer(edits.duration_weeks, 1, 52)) return 'Choose a duration from 1 to 52 weeks.';
  if (!isCalendarDate(edits.starts_on, true)) return 'Choose a Monday as the plan start date (YYYY-MM-DD).';
  if (!integer(edits.support_days, 0, 365)) return 'Choose a support period from 0 to 365 days.';
  return validateWorkouts(edits.workouts, edits.duration_weeks);
}

function validateWorkouts(workouts: DraftWorkout[], weeks: number): string | null {
  if (!Array.isArray(workouts) || workouts.length > 728) return 'Too many workouts.';
  const slots = new Set<string>();
  for (const w of workouts) {
    if (!w || !integer(w.week_number, 1, weeks) || !integer(w.day_of_week, 0, 6) ||
      !['AM', 'PM'].includes(w.time_of_day) || typeof w.title !== 'string' ||
      !w.title.trim() || w.title.length > 120 || typeof w.details !== 'string' || w.details.length > 2000)
      return 'Check the workouts, including any beyond the selected plan length.';
    const slot = [w.week_number, w.day_of_week, w.time_of_day].join(':');
    if (slots.has(slot)) return 'Use one workout per AM or PM slot.';
    slots.add(slot);
  }
  return null;
}

// Copy the local schedule only, never a persisted row ID or other metadata.
export function copyDraftWeek(workouts: DraftWorkout[], duration: number, source: number, target: number): DraftWorkout[] | null {
  if (!integer(duration, 1, 52) || !integer(source, 1, duration) || !integer(target, 1, duration) || source === target)
    return null;
  if (workouts.some(w => w.week_number === target)) return null;
  const from = workouts.filter(w => w.week_number === source);
  if (!from.length || validateWorkouts(from, duration) || workouts.length + from.length > 728) return null;
  return [...workouts, ...from.map(({day_of_week, time_of_day, title, details}) =>
    ({week_number: target, day_of_week, time_of_day, title, details}))];
}

async function requireCoach(client: SupabaseClient, coachId: string) {
  if (!uuid.test(coachId)) throw new Error(unavailable);
  const auth = await client.auth.getUser();
  if (auth.error || auth.data.user?.id !== coachId) throw new Error(unavailable);
  const member = await client.from('members').select('id,role').eq('id', coachId).maybeSingle<{id: string; role: string}>();
  if (member.error || member.data?.id !== coachId || member.data.role !== 'athlete') throw new Error(unavailable);
}

const templateFields = 'id,coach_id,runner_id,status,title,duration_weeks';
export type DraftTemplate = { id: string; coach_id: string; runner_id: null; status: 'template'; title: string; duration_weeks: number };
export type DraftTemplateCopy = { template: DraftTemplate; workouts: DraftWorkout[] };
const templateUnavailable = 'Could not verify this reusable template. Your draft has not changed.';

function validTemplate(t: DraftTemplate | null, coachId: string): t is DraftTemplate {
  return !!t && typeof t.id === 'string' && uuid.test(t.id) && t.coach_id === coachId && t.runner_id === null &&
    t.status === 'template' && typeof t.title === 'string' && !!t.title.trim() && t.title.length <= 120 &&
    integer(t.duration_weeks, 1, 52);
}

export async function listDraftTemplates(client: SupabaseClient, coachId: string): Promise<DraftTemplate[]> {
  await requireCoach(client, coachId);
  const result = await client.from('training_plans').select(templateFields).eq('coach_id', coachId)
    .eq('status', 'template').is('runner_id', null).order('created_at', {ascending:false}).limit(50).returns<DraftTemplate[]>();
  if (result.error || !Array.isArray(result.data) || result.data.length > 50 ||
    result.data.some(t => !validTemplate(t, coachId)) || new Set(result.data.map(t => t.id)).size !== result.data.length)
    throw new Error(templateUnavailable);
  await requireCoach(client, coachId);
  return result.data;
}

export async function getDraftTemplateCopy(client: SupabaseClient, coachId: string, templateId: string): Promise<DraftTemplateCopy> {
  if (!uuid.test(templateId)) throw new Error(templateUnavailable);
  await requireCoach(client, coachId);
  const read = async () => {
    const result = await client.from('training_plans').select(templateFields).eq('id', templateId).eq('coach_id', coachId)
      .eq('status', 'template').is('runner_id', null).maybeSingle<DraftTemplate>();
    if (result.error || !validTemplate(result.data, coachId) || result.data.id !== templateId) throw new Error(templateUnavailable);
    return result.data;
  };
  const template = await read();
  const rows = await client.from('training_plan_sessions').select(sessionFields, {count:'exact'})
    .eq('plan_id', templateId).order('week_number').order('day_of_week').order('time_of_day')
    .limit(729).returns<DraftSessionRow[]>();
  if (rows.error || !Array.isArray(rows.data) || rows.count !== rows.data.length || rows.data.length > 728 ||
    rows.data.some(w => !w || w.plan_id !== templateId || !uuid.test(w.id)))
    throw new Error(templateUnavailable);
  const workouts = rows.data.map(({week_number, day_of_week, time_of_day, title, details}) =>
    ({week_number, day_of_week, time_of_day, title, details}));
  if (validateWorkouts(workouts, template.duration_weeks)) throw new Error(templateUnavailable);
  const current = await read();
  if ((Object.keys(template) as (keyof DraftTemplate)[]).some(key => current[key] !== template[key])) throw new Error(templateUnavailable);
  await requireCoach(client, coachId);
  return {template, workouts};
}

export function templateCopyTitle(title: string): string {
  return title.trim().slice(0, 113) + ' (copy)';
}

async function readPlan(client: SupabaseClient, coachId: string, planId: string): Promise<DraftPlan> {
  const result = await client.from('training_plans').select(planFields)
    .eq('id', planId).eq('coach_id', coachId).eq('status', 'draft').maybeSingle<DraftPlan>();
  if (result.error || !validPlan(result.data, coachId, planId)) throw new Error(unavailable);
  const sent = await client.from('training_plan_email_sends').select('plan_id').eq('plan_id', planId).limit(1);
  if (sent.error || !Array.isArray(sent.data) || sent.data.length) throw new Error(unavailable);
  return result.data;
}

// Load the complete draft or nothing. The save RPC replaces the session list,
// so partial, mismatched or duplicate data must never enter the editor.
export async function getDraftSnapshot(client: SupabaseClient, coachId: string, planId: string): Promise<DraftSnapshot> {
  if (!uuid.test(planId)) throw new Error(unavailable);
  await requireCoach(client, coachId);
  const plan = await readPlan(client, coachId, planId);
  const rows = await client.from('training_plan_sessions').select(sessionFields, { count: 'exact' })
    .eq('plan_id', planId).order('week_number').order('day_of_week').order('time_of_day')
    .limit(729).returns<DraftSessionRow[]>();
  if (rows.error || !Array.isArray(rows.data) || rows.count !== rows.data.length || rows.data.length > 728)
    throw new Error('Could not load every workout. Reopen the draft and try again.');
  if (rows.data.some(w => !w || w.plan_id !== planId || !uuid.test(w.id))) throw new Error(unavailable);
  const workouts = rows.data.map(({ week_number, day_of_week, time_of_day, title, details }) =>
    ({ week_number, day_of_week, time_of_day, title, details }));
  // Older non-Monday dates may need a correction, but a malformed schedule
  // must not be silently dropped.
  if (validateWorkouts(workouts, plan.duration_weeks)) throw new Error('Could not verify all draft workouts.');
  const current = await readPlan(client, coachId, planId);
  if ((Object.keys(plan) as (keyof DraftPlan)[]).some(key => current[key] !== plan[key])) throw new Error(conflict);
  await requireCoach(client, coachId);
  return { plan, workouts };
}

// Use exactly the same authenticated revision-locked transaction as the web
// editor. It restricts coach/runner/plan, rejects approved or stale drafts and
// changes only plan metadata and unpublished sessions. No separate table writes.
export async function saveDraftSnapshot(client: SupabaseClient, coachId: string, snapshot: DraftSnapshot, edits: DraftEdits): Promise<void> {
  const plan = snapshot.plan;
  if (!uuid.test(plan.id) || !validPlan(plan, coachId, plan.id)) throw new Error(unavailable);
  const invalid = validateDraftEdits(edits);
  if (invalid) throw new Error(invalid);
  await requireCoach(client, coachId);
  const { data, error } = await client.rpc('edit_training_plan_draft', {
    p_coach_id: coachId, p_plan_id: plan.id, p_runner_id: plan.runner_id, p_revision: plan.draft_revision,
    p_title: edits.title.trim(), p_weeks: edits.duration_weeks, p_starts_on: edits.starts_on,
    p_support_days: edits.support_days,
    p_sessions: edits.workouts.map(({ week_number, day_of_week, time_of_day, title, details }) =>
      ({ week_number, day_of_week, time_of_day, title, details })),
  });
  if (error || (data !== true && data !== false))
    throw new Error('Could not confirm the save. Your edits are still here. Check the latest saved draft before trying again.');
  if (data === false) throw new Error(conflict);
}
