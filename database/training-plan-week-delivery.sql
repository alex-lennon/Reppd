-- Keep in-flight deliveries separate from approved weeks. No existing sends are changed.
begin;

create table if not exists public.training_plan_week_deliveries (
  plan_id uuid not null references public.training_plans(id) on delete cascade,
  week_number integer not null check (week_number between 1 and 52),
  token uuid not null,
  started_at timestamptz not null default now(),
  primary key (plan_id, week_number)
);
alter table public.training_plan_week_deliveries enable row level security;
revoke all on public.training_plan_week_deliveries from public, anon, authenticated;
grant select (plan_id, week_number) on public.training_plan_week_deliveries to authenticated;
grant all on public.training_plan_week_deliveries to service_role;
drop policy if exists coach_view_pending_week_delivery on public.training_plan_week_deliveries;
create policy coach_view_pending_week_delivery on public.training_plan_week_deliveries
  for select to authenticated using (exists (
    select 1 from public.training_plans p
    where p.id = training_plan_week_deliveries.plan_id and p.coach_id = (select auth.uid())
  ));

-- Internal RPC; the caller validates the signed-in coach before passing their ID.
create or replace function public.change_training_week_delivery(
  p_plan_id uuid, p_week integer, p_coach_id uuid, p_token uuid, p_action text
) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_plan public.training_plans%rowtype;
  v_started_at timestamptz;
begin
  if p_token is null or p_week is null or p_week not between 1 and 52
    or p_action is null or p_action not in ('claim', 'release', 'finish') then
    return 'unavailable';
  end if;
  select p.* into v_plan from public.training_plans p
    where p.id = p_plan_id and p.coach_id = p_coach_id and p.runner_id is not null
    for update;
  if not found or p_week > v_plan.duration_weeks or v_plan.status not in ('draft', 'active') then
    return 'unavailable';
  end if;
  if exists (
    select 1 from public.training_plan_email_sends s where s.plan_id = p_plan_id and s.week_number = p_week
  ) then return 'sent'; end if;
  if v_plan.status = 'draft' and p_week <> 1 then return 'first_week_required'; end if;

  if p_action = 'claim' then
    if v_plan.status = 'draft' and v_plan.draft_approval_started_at is not null then return 'pending'; end if;
    insert into public.training_plan_week_deliveries (plan_id, week_number, token)
      values (p_plan_id, p_week, p_token)
      on conflict (plan_id, week_number) do nothing returning started_at into v_started_at;
    if not found then return 'pending'; end if;
    if v_plan.status = 'draft' then
      update public.training_plans set draft_approval_started_at = v_started_at where id = p_plan_id;
    end if;
    return 'claimed';
  end if;

  select d.started_at into v_started_at from public.training_plan_week_deliveries d
    where d.plan_id = p_plan_id and d.week_number = p_week and d.token = p_token;
  if not found or (
    v_plan.status = 'draft' and v_plan.draft_approval_started_at is distinct from v_started_at
  ) then return 'unavailable'; end if;

  if p_action = 'finish' then
    insert into public.training_plan_email_sends (plan_id, week_number, sent_by)
      values (p_plan_id, p_week, p_coach_id);
  end if;
  if v_plan.status = 'draft' then
    update public.training_plans
      set draft_approval_started_at = null, status = case when p_action = 'finish' then 'active' else 'draft' end
      where id = p_plan_id;
  end if;
  delete from public.training_plan_week_deliveries where plan_id = p_plan_id and week_number = p_week;
  return case when p_action = 'finish' then 'sent' else 'released' end;
end;
$$;
revoke all on function public.change_training_week_delivery(uuid, integer, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.change_training_week_delivery(uuid, integer, uuid, uuid, text)
  to service_role;

commit;
