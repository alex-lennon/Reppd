-- Apply after training-plan-multiple-options.sql.
begin;
create table if not exists public.training_plan_requests (
  id uuid primary key default gen_random_uuid(),
  runner_id uuid not null references public.members(id) on delete cascade,
  athlete_id uuid not null references public.members(id) on delete cascade,
  runner_name text not null check (length(runner_name) between 1 and 120),
  athlete_name text not null check (length(athlete_name) between 1 and 120),
  offer_key text not null check (offer_key = 'monthly' or offer_key ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'),
  offer_name text not null check (length(offer_name) between 1 and 80),
  duration_weeks integer check (duration_weeks between 1 and 52),
  price_pence integer not null check (price_pence between 1 and 999999),
  runner_note text not null default '' check (length(runner_note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  check (runner_id <> athlete_id),
  check ((offer_key = 'monthly') = (duration_weeks is null))
);
alter table public.training_plan_requests enable row level security;
revoke all on public.training_plan_requests from public, anon, authenticated;
grant select on public.training_plan_requests to authenticated;
grant select, insert, update on public.training_plan_requests to service_role;
drop policy if exists training_plan_request_participants on public.training_plan_requests;
create policy training_plan_request_participants on public.training_plan_requests
  for select to authenticated
  using ((select auth.uid()) in (runner_id, athlete_id));
create index if not exists training_plan_requests_runner
  on public.training_plan_requests (runner_id, created_at desc);
create index if not exists training_plan_requests_athlete
  on public.training_plan_requests (athlete_id, created_at desc);
create unique index if not exists training_plan_requests_open_offer
  on public.training_plan_requests (runner_id, athlete_id, offer_key) where status = 'pending';
commit;
