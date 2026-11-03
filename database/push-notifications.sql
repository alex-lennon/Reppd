create table if not exists public.push_device_tokens (
  expo_push_token text primary key
    check (expo_push_token ~ '^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]{8,256}\]$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  device_name text check (device_name is null or length(device_name) <= 100),
  updated_at timestamptz not null default now()
);

alter table public.push_device_tokens enable row level security;
revoke all on public.push_device_tokens from public, anon, authenticated;
grant all on public.push_device_tokens to service_role;

create table if not exists public.push_notification_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('new_booking', 'call_reminder')),
  title text not null check (length(title) <= 100),
  body text not null check (length(body) <= 500),
  data jsonb not null default '{}'::jsonb,
  scheduled_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent')),
  claimed_at timestamptz,
  sent_at timestamptz,
  last_error text check (last_error is null or length(last_error) <= 1000),
  created_at timestamptz not null default now(),
  unique (booking_id, recipient_id, kind)
);

create index if not exists push_notification_events_pending
  on public.push_notification_events (scheduled_at, created_at)
  where status = 'pending';

alter table public.push_notification_events enable row level security;
revoke all on public.push_notification_events from public, anon, authenticated;
grant all on public.push_notification_events to service_role;
