-- Allow an unpublished runner draft and its sessions to be edited as one transaction.
begin;
alter table public.training_plans
  add column if not exists draft_revision integer not null default 0 check (draft_revision >= 0),
  add column if not exists draft_approval_started_at timestamptz;

create or replace function public.edit_training_plan_draft(
  p_coach_id uuid, p_plan_id uuid, p_runner_id uuid, p_revision integer,
  p_title text, p_weeks integer, p_starts_on date, p_support_days integer, p_sessions jsonb
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare v_plan public.training_plans%rowtype;
begin
  if (select auth.uid()) is distinct from p_coach_id or p_coach_id is null
    or not exists (select 1 from public.members m where m.id = p_coach_id and m.role = 'athlete')
  then return false; end if;

  select p.* into v_plan from public.training_plans p
    where p.id = p_plan_id and p.coach_id = p_coach_id and p.runner_id = p_runner_id
    for update;
  if not found then return false; end if;
  if v_plan.status <> 'draft' or v_plan.draft_revision is distinct from p_revision
    or v_plan.draft_approval_started_at is not null
    or exists (select 1 from public.training_plan_email_sends e where e.plan_id = p_plan_id)
  then return false; end if;

  if p_weeks is null or p_weeks not between 1 and 52
    or p_starts_on is null or extract(isodow from p_starts_on) <> 1
    or jsonb_typeof(p_sessions) is distinct from 'array'
  then return false; end if;
  if jsonb_array_length(p_sessions) > 728 or exists (
    select 1 from jsonb_to_recordset(p_sessions) as s(week_number integer)
    where s.week_number is null or s.week_number not between 1 and p_weeks
  ) then return false; end if;

  update public.training_plans set title = p_title, duration_weeks = p_weeks,
    starts_on = p_starts_on, support_days = p_support_days,
    draft_revision = draft_revision + 1
    where id = p_plan_id;
  delete from public.training_plan_sessions where plan_id = p_plan_id;
  insert into public.training_plan_sessions (plan_id, week_number, day_of_week, time_of_day, title, details)
    select p_plan_id, s.week_number, s.day_of_week, s.time_of_day, s.title, s.details
    from jsonb_to_recordset(p_sessions)
      as s(week_number integer, day_of_week integer, time_of_day text, title text, details text);
  return true;
end;
$$;
revoke all on function public.edit_training_plan_draft(uuid, uuid, uuid, integer, text, integer, date, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.edit_training_plan_draft(uuid, uuid, uuid, integer, text, integer, date, integer, jsonb)
  to authenticated;
commit;
