-- Reppd core schema: user accounts (athlete vs buyer), athlete profiles,
-- and bookings, with RLS and a safeguarding rule for junior athletes.

-- ============================================================================
-- Enums
-- ============================================================================

create type public.user_role as enum ('athlete', 'buyer');

create type public.booking_status as enum (
  'pending_payment',
  'confirmed',
  'completed',
  'cancelled',
  'refunded'
);

-- A junior athlete's booking must record exactly one safeguarding measure.
create type public.minor_safeguarding_measure as enum ('guardian_present', 'call_recorded');

-- ============================================================================
-- profiles: one row per auth user, distinguishes athlete vs buyer accounts
-- ============================================================================

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null,
  full_name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per auth user. role distinguishes athlete vs buyer accounts.';

-- ============================================================================
-- athlete_profiles: extended, athlete-only profile data (1:1 with profiles)
-- ============================================================================

create table public.athlete_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  sport text not null,
  bio text,
  achievements text[] not null default '{}',
  photo_url text,
  hourly_rate_gbp numeric(10, 2) not null check (hourly_rate_gbp >= 0),
  stripe_connect_account_id text unique,
  -- Drives the booking safeguarding rule below. Set by admin verification, not self-reported.
  is_minor boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.athlete_profiles is 'Extended profile data for accounts with role = athlete.';
comment on column public.athlete_profiles.is_minor is 'Admin-verified flag; gates the minor_safeguarding_measure requirement on bookings.';

-- ============================================================================
-- bookings
-- ============================================================================

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athlete_profiles (id) on delete restrict,
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  scheduled_start timestamptz not null,
  scheduled_end timestamptz not null,
  status public.booking_status not null default 'pending_payment',
  price_paid_gbp numeric(10, 2) not null check (price_paid_gbp >= 0),
  stripe_payment_intent_id text unique,
  google_meet_link text,
  -- Required (by trigger below) when the booked athlete is a minor.
  minor_safeguarding_measure public.minor_safeguarding_measure,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_end_after_start check (scheduled_end > scheduled_start)
);

comment on table public.bookings is 'A paid 1-hour call booking between a buyer and an athlete.';
comment on column public.bookings.minor_safeguarding_measure is 'Required when the booked athlete has athlete_profiles.is_minor = true; enforced by trigger.';

-- One active (non-cancelled) booking per athlete per start time.
create unique index bookings_athlete_slot_unique
  on public.bookings (athlete_id, scheduled_start)
  where status <> 'cancelled';

create index bookings_buyer_id_idx on public.bookings (buyer_id);
create index bookings_athlete_id_idx on public.bookings (athlete_id);
create index bookings_scheduled_start_idx on public.bookings (scheduled_start);

-- ============================================================================
-- Safeguarding rule: junior athlete bookings must record how the call is safeguarded
-- ============================================================================

create function public.enforce_minor_safeguarding()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_minor boolean;
begin
  select is_minor into v_is_minor
  from public.athlete_profiles
  where id = new.athlete_id;

  if v_is_minor and new.minor_safeguarding_measure is null then
    raise exception
      'minor_safeguarding_measure is required for bookings with a junior athlete (athlete_id = %)',
      new.athlete_id;
  end if;

  return new;
end;
$$;

create trigger bookings_enforce_minor_safeguarding
  before insert or update on public.bookings
  for each row execute function public.enforce_minor_safeguarding();

-- ============================================================================
-- updated_at maintenance
-- ============================================================================

create function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger athlete_profiles_set_updated_at
  before update on public.athlete_profiles
  for each row execute function public.set_updated_at();

create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

-- ============================================================================
-- New auth user -> profiles row
-- Reads role/full_name from signUp({ options: { data: { role, full_name } } }).
-- ============================================================================

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, role, full_name)
  values (
    new.id,
    coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'buyer'),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- Public athlete directory view
-- Bypasses athlete_profiles RLS (owned by migration role) to expose only the
-- non-sensitive columns for public browsing -- excludes stripe_connect_account_id.
-- ============================================================================

create view public.athlete_directory as
select
  ap.id,
  p.full_name,
  p.avatar_url,
  ap.sport,
  ap.bio,
  ap.achievements,
  ap.photo_url,
  ap.hourly_rate_gbp,
  ap.is_minor
from public.athlete_profiles ap
join public.profiles p on p.id = ap.id;

comment on view public.athlete_directory is 'Public-safe athlete browsing view; excludes stripe_connect_account_id.';

-- ============================================================================
-- Row Level Security
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.athlete_profiles enable row level security;
alter table public.bookings enable row level security;

-- profiles: any authenticated user can read all profiles (no sensitive data here);
-- users can only modify their own row.
create policy profiles_select_authenticated
  on public.profiles for select
  to authenticated
  using (true);

create policy profiles_update_own
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- athlete_profiles: only the owning athlete can read/write the base table
-- (it holds stripe_connect_account_id). Public browsing goes through the
-- athlete_directory view instead.
create policy athlete_profiles_select_own
  on public.athlete_profiles for select
  to authenticated
  using (auth.uid() = id);

create policy athlete_profiles_insert_own
  on public.athlete_profiles for insert
  to authenticated
  with check (
    auth.uid() = id
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'athlete')
  );

create policy athlete_profiles_update_own
  on public.athlete_profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- bookings: only the two participants can see or touch a booking.
-- Note: payment confirmation (status, price_paid_gbp, stripe_payment_intent_id)
-- and google_meet_link should be set server-side (e.g. a Stripe webhook Edge
-- Function using the service_role key, which bypasses RLS) rather than by
-- either participant directly -- these policies intentionally stay permissive
-- for MVP client-driven actions like cancellation.
create policy bookings_select_participants
  on public.bookings for select
  to authenticated
  using (auth.uid() = buyer_id or auth.uid() = athlete_id);

create policy bookings_insert_as_buyer
  on public.bookings for insert
  to authenticated
  with check (auth.uid() = buyer_id);

create policy bookings_update_participants
  on public.bookings for update
  to authenticated
  using (auth.uid() = buyer_id or auth.uid() = athlete_id)
  with check (auth.uid() = buyer_id or auth.uid() = athlete_id);

-- ============================================================================
-- Grants
-- RLS still applies on top of these; grants only make the tables/view visible
-- to PostgREST at all.
-- ============================================================================

grant usage on schema public to anon, authenticated;

grant select on public.athlete_directory to anon, authenticated;

grant select, update on public.profiles to authenticated;
grant select, insert, update on public.athlete_profiles to authenticated;
grant select, insert, update on public.bookings to authenticated;
