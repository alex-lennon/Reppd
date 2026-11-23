-- Applied as account_foundation to REPPD Website (vimkqydfggdagwriwrkl).
-- Existing REPPD tables and records are deliberately not used.
begin;
create schema if not exists private;
revoke all on schema private from public;

create table public.members (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 100),
  role text not null default 'runner' check (role in ('runner','athlete')),
  bio text not null default '' check (length(bio) <= 2000),
  date_of_birth date,
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;
revoke all on public.members from anon, authenticated;
grant select on public.members to authenticated;
grant update(full_name,bio) on public.members to authenticated;
create policy own_member_read on public.members for select to authenticated using ((select auth.uid()) = id);
create policy own_member_update on public.members for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Internal auth trigger: no user identity exists yet at signup. Authorization
-- NEVER comes from raw_user_meta_data. Every public signup is a runner.
create function private.create_member() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_birth_date date;
  v_today date := (now() at time zone 'Europe/London')::date;
begin
  if new.raw_user_meta_data ? 'birth_date' then
    begin
      v_birth_date := (new.raw_user_meta_data ->> 'birth_date')::date;
    exception when others then raise exception 'Enter a valid date of birth';
    end;
    if v_birth_date > v_today or v_birth_date > (v_today - interval '13 years')::date then
      raise exception 'You must be at least 13 to create an account';
    end if;
  end if;
  insert into public.members(id,full_name,date_of_birth) values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name',''),100),
    v_birth_date
  );
  return new;
end;
$$;
revoke all on function private.create_member() from public,anon,authenticated;
create trigger create_reppd_member after insert on auth.users for each row execute function private.create_member();

create function public.complete_my_profile(p_full_name text,p_birth_date date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_name text := btrim(coalesce(p_full_name,''));
  v_today date := (now() at time zone 'Europe/London')::date;
begin
  if v_user is null then raise exception 'Sign in to complete your account'; end if;
  if length(v_name) not between 1 and 100 then raise exception 'Enter your name'; end if;
  if p_birth_date is null or p_birth_date > v_today
     or p_birth_date > (v_today - interval '13 years')::date
     or p_birth_date < (v_today - interval '120 years')::date then
    raise exception 'Enter a valid date of birth. You must be at least 13';
  end if;
  update public.members set full_name=v_name,date_of_birth=p_birth_date
  where id=v_user and (date_of_birth is null or date_of_birth=p_birth_date);
  if not found then raise exception 'A different birth date is already saved on your account'; end if;
end;
$$;
revoke all on function public.complete_my_profile(text,date) from public,anon,authenticated;
grant execute on function public.complete_my_profile(text,date) to authenticated;

create table public.session_types (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.members(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 80),
  description text not null default '' check (length(description) <= 500),
  minutes integer not null check (minutes in (15,30,60)),
  price_pence integer not null check (price_pence between 1 and 999999),
  created_at timestamptz not null default now()
);
alter table public.session_types enable row level security;
revoke all on public.session_types from anon,authenticated;
grant select,insert,delete on public.session_types to authenticated;
create policy own_sessions on public.session_types for all to authenticated
  using (athlete_id=(select auth.uid()) and exists(select 1 from public.members where id=(select auth.uid()) and role='athlete'))
  with check (athlete_id=(select auth.uid()) and exists(select 1 from public.members where id=(select auth.uid()) and role='athlete'));
create index on public.session_types(athlete_id);

create table public.weekly_availability (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.members(id) on delete cascade,
  day_of_week integer not null check(day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  check(start_time < end_time)
);
alter table public.weekly_availability enable row level security;
revoke all on public.weekly_availability from anon,authenticated;
grant select,insert,delete on public.weekly_availability to authenticated;
create policy own_availability on public.weekly_availability for all to authenticated
  using (athlete_id=(select auth.uid()) and exists(select 1 from public.members where id=(select auth.uid()) and role='athlete'))
  with check (athlete_id=(select auth.uid()) and exists(select 1 from public.members where id=(select auth.uid()) and role='athlete'));
create index on public.weekly_availability(athlete_id);
-- Serialize each athlete's window writes to reject overlaps, including concurrent inserts.
create function private.check_availability() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.athlete_id::text,0));
  if exists(select 1 from public.weekly_availability where athlete_id=new.athlete_id and day_of_week=new.day_of_week and id<>new.id and start_time<new.end_time and end_time>new.start_time) then
    raise exception 'Availability overlaps' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function private.check_availability() from public,anon,authenticated;
create trigger check_reppd_availability before insert or update on public.weekly_availability for each row execute function private.check_availability();
commit;
