create table if not exists public.rate_limit_buckets (
  key text primary key,
  window_started_at timestamptz not null,
  count integer not null check (count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.rate_limit_buckets enable row level security;
revoke all on public.rate_limit_buckets from public, anon, authenticated;

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window interval
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_bucket public.rate_limit_buckets;
begin
  if length(trim(p_key)) = 0 or p_limit < 1 or p_window <= interval '0 seconds' then
    return false;
  end if;
  select * into current_bucket
  from public.rate_limit_buckets
  where key = p_key
  for update;
  if not found or current_bucket.window_started_at + p_window <= now() then
    insert into public.rate_limit_buckets(key, window_started_at, count, updated_at)
    values (p_key, now(), 1, now())
    on conflict (key) do update
      set window_started_at = excluded.window_started_at,
          count = 1,
          updated_at = excluded.updated_at;
    return true;
  end if;
  if current_bucket.count >= p_limit then
    return false;
  end if;
  update public.rate_limit_buckets
  set count = count + 1, updated_at = now()
  where key = p_key;
  return true;
end;
$$;
revoke all on function public.consume_rate_limit(text, integer, interval) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, interval) to service_role;
