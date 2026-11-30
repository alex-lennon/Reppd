alter table public.training_plan_offers
  add column if not exists default_duration_weeks integer not null default 10
  check (default_duration_weeks between 1 and 52);
