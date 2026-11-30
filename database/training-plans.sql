-- Reppd coaching plans: coach-owned offers, reusable templates, and runner plans.
begin;
create table public.training_plan_offers (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.members(id) on delete cascade,
  one_time_price_pence integer not null check (one_time_price_pence between 1 and 999999),
  default_duration_weeks integer not null default 10 check (default_duration_weeks between 1 and 52),
  support_days integer not null check (support_days between 1 and 365),
  monthly_price_pence integer check (monthly_price_pence between 1 and 999999),
  updated_at timestamptz not null default now(),
  unique(athlete_id)
);
alter table public.training_plan_offers enable row level security;
revoke all on public.training_plan_offers from anon, authenticated;
grant select on public.training_plan_offers to anon, authenticated;
grant insert, update on public.training_plan_offers to authenticated;
create policy public_plan_offers on public.training_plan_offers for select to anon, authenticated
  using (exists(select 1 from public.athlete_profiles p where p.athlete_id=training_plan_offers.athlete_id and p.status='approved'));
create policy own_plan_offers on public.training_plan_offers for all to authenticated
  using (athlete_id=(select auth.uid()) and exists(select 1 from public.members m where m.id=(select auth.uid()) and m.role='athlete'))
  with check (athlete_id=(select auth.uid()) and exists(select 1 from public.members m where m.id=(select auth.uid()) and m.role='athlete'));

create table public.training_plans (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.members(id) on delete cascade,
  runner_id uuid references public.members(id) on delete cascade,
  title text not null check(length(trim(title)) between 1 and 120),
  duration_weeks integer not null check(duration_weeks between 1 and 52),
  starts_on date not null default current_date,
  support_days integer not null default 0 check(support_days between 0 and 365),
  coach_notes text not null default '' check(length(coach_notes)<=2000),
  weekly_email_enabled boolean not null default false,
  weekly_email_day_of_week integer check(weekly_email_day_of_week between 0 and 6),
  weekly_email_hour integer check(weekly_email_hour between 0 and 23),
  weekly_email_week_key text not null default '',
  status text not null default 'template' check(status in ('template','draft','active','completed')),
  source_plan_id uuid references public.training_plans(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((status='template' and runner_id is null) or (status<>'template' and runner_id is not null)),
  check (not weekly_email_enabled or (weekly_email_day_of_week is not null and weekly_email_hour is not null))
);
alter table public.training_plans enable row level security;
revoke all on public.training_plans from anon, authenticated;
grant select, insert, update on public.training_plans to authenticated;
create policy plan_participants on public.training_plans for select to authenticated using(coach_id=(select auth.uid()) or (runner_id=(select auth.uid()) and status in ('active','completed')));
create policy coach_create_plans on public.training_plans for insert to authenticated with check(coach_id=(select auth.uid()) and exists(select 1 from public.members m where m.id=(select auth.uid()) and m.role='athlete'));
create policy coach_update_plans on public.training_plans for update to authenticated using(coach_id=(select auth.uid())) with check(coach_id=(select auth.uid()));
create index training_plans_coach on public.training_plans(coach_id,status,created_at desc);
create index training_plans_runner on public.training_plans(runner_id,status);

create table public.training_plan_sessions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.training_plans(id) on delete cascade,
  week_number integer not null check(week_number between 1 and 52),
  day_of_week integer not null check(day_of_week between 0 and 6),
  time_of_day text not null check(time_of_day in ('AM','PM')),
  title text not null check(length(trim(title)) between 1 and 120),
  details text not null default '' check(length(details)<=2000),
  status text not null default 'planned' check(status in ('planned','completed','modified','missed')),
  runner_note text not null default '' check(length(runner_note)<=1000),
  actual_distance_km numeric(6,2) check(actual_distance_km is null or actual_distance_km between 0 and 500),
  actual_duration_minutes integer check(actual_duration_minutes is null or actual_duration_minutes between 1 and 1440),
  actual_pace text not null default '' check(length(actual_pace)<=30),
  coach_reply text not null default '' check(length(coach_reply)<=1000),
  unique(plan_id,week_number,day_of_week,time_of_day)
);
alter table public.training_plan_sessions enable row level security;
revoke all on public.training_plan_sessions from anon, authenticated;
grant select, insert, update, delete on public.training_plan_sessions to authenticated;
create policy plan_session_participants on public.training_plan_sessions for select to authenticated
  using(exists(select 1 from public.training_plans p where p.id=plan_id and (p.coach_id=(select auth.uid()) or (p.runner_id=(select auth.uid()) and p.status in ('active','completed')))));
create policy coach_manage_plan_sessions on public.training_plan_sessions for all to authenticated
  using(exists(select 1 from public.training_plans p where p.id=plan_id and p.coach_id=(select auth.uid())))
  with check(exists(select 1 from public.training_plans p where p.id=plan_id and p.coach_id=(select auth.uid())));
create policy runner_checkin on public.training_plan_sessions for update to authenticated
  using(exists(select 1 from public.training_plans p where p.id=plan_id and p.runner_id=(select auth.uid()) and p.status='active'))
  with check(exists(select 1 from public.training_plans p where p.id=plan_id and p.runner_id=(select auth.uid()) and p.status='active'));

create function private.guard_training_plan_session_updates() returns trigger
language plpgsql security invoker set search_path='' as $$
declare plan_coach uuid; plan_runner uuid;
begin
  select coach_id,runner_id into plan_coach,plan_runner from public.training_plans where id=new.plan_id;
  if tg_op='INSERT' then
    if auth.uid() is distinct from plan_coach or new.status<>'planned' or new.runner_note<>'' or new.coach_reply<>''
      or new.actual_distance_km is not null or new.actual_duration_minutes is not null or new.actual_pace<>'' then
      raise exception 'Only the coach may create a planned workout';
    end if;
    return new;
  end if;
  if auth.uid()=plan_runner then
    if new.coach_reply is distinct from old.coach_reply
      or new.plan_id is distinct from old.plan_id
      or new.week_number is distinct from old.week_number
      or new.day_of_week is distinct from old.day_of_week
      or new.time_of_day is distinct from old.time_of_day
      or new.title is distinct from old.title
      or new.details is distinct from old.details then
      raise exception 'Runners may only update their workout check-in';
    end if;
  elsif auth.uid()=plan_coach then
    if new.status is distinct from old.status
      or new.runner_note is distinct from old.runner_note
      or new.actual_distance_km is distinct from old.actual_distance_km
      or new.actual_duration_minutes is distinct from old.actual_duration_minutes
      or new.actual_pace is distinct from old.actual_pace then
      raise exception 'Coaches may not edit runner workout check-ins';
    end if;
  else
    raise exception 'Not a participant in this plan';
  end if;
  return new;
end; $$;
revoke all on function private.guard_training_plan_session_updates() from public,anon,authenticated;
create trigger guard_training_plan_session_updates before insert or update on public.training_plan_sessions
  for each row execute function private.guard_training_plan_session_updates();
commit;
