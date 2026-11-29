begin;
alter table public.training_plan_offers
  add column if not exists additional_checkin_call_price_pence integer
    check (additional_checkin_call_price_pence between 1 and 999999);

create table if not exists public.training_plan_email_sends (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.training_plans(id) on delete cascade,
  week_number integer not null check (week_number between 1 and 52),
  sent_by uuid not null references public.members(id) on delete cascade,
  sent_at timestamptz not null default now(),
  unique (plan_id, week_number)
);
alter table public.training_plan_email_sends enable row level security;
revoke all on public.training_plan_email_sends from anon, authenticated;
grant select on public.training_plan_email_sends to authenticated;
grant all on public.training_plan_email_sends to service_role;
create policy coach_view_plan_email_sends on public.training_plan_email_sends
  for select to authenticated
  using (exists (select 1 from public.training_plans p where p.id=plan_id and p.coach_id=(select auth.uid())));
create policy runner_view_approved_plan_weeks on public.training_plan_email_sends
  for select to authenticated
  using (exists (select 1 from public.training_plans p where p.id=plan_id and p.runner_id=(select auth.uid()) and p.status='active'));

commit;
