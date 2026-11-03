-- Private email list for the public REPPD prelaunch page.
begin;

create table if not exists public.prelaunch_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (char_length(email) between 3 and 254),
  created_at timestamptz not null default now()
);

alter table public.prelaunch_signups enable row level security;
revoke all on table public.prelaunch_signups from public, anon, authenticated;
grant all on table public.prelaunch_signups to service_role;

commit;
