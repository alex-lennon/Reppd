create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (length(trim(event_type)) between 1 and 80),
  actor_id uuid references auth.users(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.audit_events enable row level security;
revoke all on public.audit_events from public, anon, authenticated;
create index if not exists audit_events_created_at on public.audit_events(created_at desc);
create index if not exists audit_events_booking_id on public.audit_events(booking_id);
