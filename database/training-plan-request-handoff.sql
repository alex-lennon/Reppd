-- Associate new drafts started from a request with that exact accepted offer.
-- Existing plans are not inferred or backfilled.
begin;

alter table public.training_plans
  add column if not exists request_id uuid references public.training_plan_requests(id);
create unique index if not exists training_plan_one_per_request
  on public.training_plans (request_id);

create or replace function private.guard_training_plan_request_link() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.request_id is not null and (
    new.request_id is distinct from old.request_id or new.coach_id is distinct from old.coach_id
    or new.runner_id is distinct from old.runner_id
  ) then raise exception 'A plan cannot change its linked request or participants'; end if;

  if new.request_id is not null and not exists (
    select 1 from public.training_plan_requests r
    where r.id = new.request_id and r.athlete_id = new.coach_id
      and r.runner_id = new.runner_id and r.status = 'accepted'
  ) then raise exception 'A plan must match the accepted request'; end if;
  return new;
end; $$;
revoke all on function private.guard_training_plan_request_link() from public, anon, authenticated;
drop trigger if exists guard_training_plan_request_link on public.training_plans;
create trigger guard_training_plan_request_link
  before insert or update of request_id, coach_id, runner_id on public.training_plans
  for each row execute function private.guard_training_plan_request_link();

create or replace function public.save_training_plan_from_request(
  p_request_id uuid, p_title text, p_weeks integer, p_starts_on date,
  p_support_days integer, p_sessions jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_coach uuid := auth.uid();
  v_runner uuid;
  v_plan uuid;
begin
  if v_coach is null or p_weeks is null or p_weeks not between 1 and 52
    or p_starts_on is null or extract(isodow from p_starts_on) <> 1
    or jsonb_typeof(p_sessions) is distinct from 'array'
  then return null; end if;
  if not exists (select 1 from public.members where id = v_coach and role = 'athlete')
    or jsonb_array_length(p_sessions) > 728
    or exists (
      select 1 from jsonb_to_recordset(p_sessions) as s(week_number integer)
      where s.week_number is null or s.week_number not between 1 and p_weeks
    )
  then return null; end if;

  select r.runner_id into v_runner from public.training_plan_requests r
    where r.id = p_request_id and r.athlete_id = v_coach and r.status = 'accepted';
  if not found then return null; end if;

  insert into public.training_plans
    (coach_id, runner_id, request_id, title, duration_weeks, starts_on, support_days, status)
    values (v_coach, v_runner, p_request_id, p_title, p_weeks, p_starts_on, p_support_days, 'draft')
    on conflict (request_id) do nothing returning id into v_plan;
  if not found then
    select id into v_plan from public.training_plans where request_id = p_request_id and coach_id = v_coach;
    return v_plan;
  end if;

  insert into public.training_plan_sessions (plan_id, week_number, day_of_week, time_of_day, title, details)
    select v_plan, s.week_number, s.day_of_week, s.time_of_day, s.title, s.details
    from jsonb_to_recordset(p_sessions)
      as s(week_number integer, day_of_week integer, time_of_day text, title text, details text);
  return v_plan;
end;
$$;
revoke all on function public.save_training_plan_from_request(uuid, text, integer, date, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_training_plan_from_request(uuid, text, integer, date, integer, jsonb)
  to authenticated;

commit;
