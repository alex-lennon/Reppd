begin;

-- Keep older app versions working while the new signup flow collects these
-- details on the separate authenticated profile page.
create or replace function private.create_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_birth_date date;
  v_today date := (now() at time zone 'Europe/London')::date;
begin
  if new.raw_user_meta_data ? 'birth_date' then
    begin
      v_birth_date := (new.raw_user_meta_data ->> 'birth_date')::date;
    exception when others then
      raise exception 'Enter a valid date of birth';
    end;
    if v_birth_date > v_today or v_birth_date > (v_today - interval '13 years')::date then
      raise exception 'You must be at least 13 to create an account';
    end if;
  end if;
  insert into public.members(id, full_name, date_of_birth)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100),
    v_birth_date
  );
  return new;
end;
$$;

create or replace function public.reserve_session(
  p_session uuid,
  p_start timestamptz,
  p_notes text default ''::text,
  p_expected_price integer default null,
  p_minor_supervision_confirmed boolean default false
) returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  s public.session_types;
  p public.athlete_profiles;
  finish timestamptz;
  result uuid;
  participant uuid;
  v_birth_date date;
  v_full_name text;
  v_today date := (now() at time zone 'Europe/London')::date;
  v_under_16 boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to reserve a session'; end if;
  select date_of_birth, full_name into v_birth_date, v_full_name
  from public.members where id = auth.uid();
  if v_full_name is null or btrim(v_full_name) = '' or v_birth_date is null then
    raise exception 'Complete your account details before booking';
  end if;
  if v_birth_date > v_today or v_birth_date > (v_today - interval '13 years')::date then
    raise exception 'You must be at least 13 to book a session';
  end if;
  v_under_16 := v_birth_date > (v_today - interval '16 years')::date;
  if v_under_16 and p_minor_supervision_confirmed is distinct from true then
    raise exception 'Confirm that a parent will be with you throughout the call';
  end if;
  select * into s from public.session_types where id = p_session for share;
  if not found or s.athlete_id = auth.uid() then raise exception 'Choose another athlete'; end if;
  for participant in select x from unnest(array[s.athlete_id, auth.uid()]) x order by x loop
    perform pg_advisory_xact_lock(hashtextextended(participant::text, 1));
  end loop;
  select * into p from public.athlete_profiles
    where athlete_id = s.athlete_id and status = 'approved' for share;
  if not found then raise exception 'This athlete is not accepting reservations'; end if;
  if s.price_pence is distinct from p_expected_price then
    raise exception 'The price changed. Refresh and review the session';
  end if;
  select a.ends_at into finish from public.available_slots(
    p_session, (p_start at time zone 'Europe/London')::date, 1
  ) a where a.starts_at = p_start;
  if finish is null then raise exception 'That time is no longer available. Choose another'; end if;
  if exists (
    select 1 from public.bookings b
    where auth.uid() in (b.athlete_id, b.runner_id)
      and b.status in ('requested', 'confirmed')
      and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(p_start, finish, '[)')
  ) then raise exception 'You already have a reservation at that time'; end if;

  insert into public.bookings(
    athlete_id, runner_id, session_id, starts_at, ends_at, title, price_pence,
    athlete_name, runner_name, notes, status, payment_status, minor_supervision_confirmed
  ) values (
    s.athlete_id, auth.uid(), s.id, p_start, finish, s.title, s.price_pence,
    p.display_name, v_full_name,
    coalesce(p_notes, ''), 'confirmed',
    case when s.price_pence = 0 then 'not_required' else 'unpaid' end,
    v_under_16 and p_minor_supervision_confirmed
  ) returning id into result;
  return result;
end;
$function$;

commit;
