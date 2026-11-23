begin;

alter table public.members
  add column if not exists date_of_birth date;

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

create or replace function public.set_my_birth_date(p_birth_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/London')::date;
begin
  if auth.uid() is null then raise exception 'Sign in to add your birth date'; end if;
  if p_birth_date is null or p_birth_date > v_today
     or p_birth_date > (v_today - interval '13 years')::date
     or p_birth_date < (v_today - interval '120 years')::date then
    raise exception 'Enter a valid birth date. You must be at least 13';
  end if;
  update public.members
  set date_of_birth = p_birth_date
  where id = auth.uid()
    and (date_of_birth is null or date_of_birth = p_birth_date);
  if not found then raise exception 'A different birth date is already saved on your account'; end if;
end;
$$;
revoke all on function public.set_my_birth_date(date) from public, anon, authenticated;
grant execute on function public.set_my_birth_date(date) to authenticated;

drop function if exists public.reserve_session(uuid, timestamptz, text, integer, boolean);
create function public.reserve_session(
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
  v_today date := (now() at time zone 'Europe/London')::date;
  v_under_16 boolean;
begin
  if auth.uid() is null then raise exception 'Sign in to reserve a session'; end if;
  select date_of_birth into v_birth_date from public.members where id = auth.uid();
  if v_birth_date is null then raise exception 'Add your birth date to your account before booking'; end if;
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
    p.display_name, (select full_name from public.members where id = auth.uid()),
    coalesce(p_notes, ''), 'confirmed',
    case when s.price_pence = 0 then 'not_required' else 'unpaid' end,
    v_under_16 and p_minor_supervision_confirmed
  ) returning id into result;
  return result;
end;
$function$;
revoke all on function public.reserve_session(uuid, timestamptz, text, integer, boolean) from public, anon;
grant execute on function public.reserve_session(uuid, timestamptz, text, integer, boolean) to authenticated;

drop function if exists public.create_native_reservation(uuid, timestamptz, text, integer, uuid, boolean, boolean);
create function public.create_native_reservation(
  p_session uuid,
  p_start timestamptz,
  p_notes text,
  p_expected_price integer,
  p_request_key uuid,
  p_terms_accepted boolean,
  p_minor_supervision_confirmed boolean default false
) returns table(booking_id uuid, amount_pence integer, starts_at timestamptz)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_runner uuid := auth.uid();
  v_request private.native_reservation_requests;
  v_booking uuid;
  v_amount integer;
  v_birth_date date;
  v_today date := (now() at time zone 'Europe/London')::date;
  v_under_16 boolean;
begin
  if v_runner is null then raise exception 'Sign in to reserve a session'; end if;
  select date_of_birth into v_birth_date from public.members where id = v_runner;
  if v_birth_date is null then raise exception 'Add your birth date to your account before booking'; end if;
  if v_birth_date > v_today or v_birth_date > (v_today - interval '13 years')::date then
    raise exception 'You must be at least 13 to book a session';
  end if;
  v_under_16 := v_birth_date > (v_today - interval '16 years')::date;
  if p_request_key is null or p_session is null or p_start is null
     or p_notes is null or length(p_notes) > 1000
     or p_expected_price is null or p_expected_price < 0
     or p_terms_accepted is distinct from true
     or (v_under_16 and p_minor_supervision_confirmed is distinct from true) then
    raise exception 'Check the reservation details and confirm that a parent will be with you throughout the call if you are under 16';
  end if;

  insert into private.native_reservation_requests(
    runner_id, request_key, session_id, starts_at, notes, expected_price_pence,
    terms_accepted_at, transcription_consent_at, minor_supervision_confirmed_at
  ) values (
    v_runner, p_request_key, p_session, p_start, p_notes, p_expected_price, now(), null,
    case when v_under_16 and p_minor_supervision_confirmed then now() else null end
  ) on conflict (runner_id, request_key) do nothing;

  select r.* into v_request
  from private.native_reservation_requests r
  where r.runner_id = v_runner and r.request_key = p_request_key
  for update;

  if v_request.session_id is distinct from p_session
     or v_request.starts_at is distinct from p_start
     or v_request.notes is distinct from p_notes
     or v_request.expected_price_pence is distinct from p_expected_price then
    raise exception 'Request key was already used for different reservation details';
  end if;

  if v_request.booking_id is not null then
    update public.bookings b set minor_supervision_confirmed = v_under_16 and p_minor_supervision_confirmed
    where b.id = v_request.booking_id and b.runner_id = v_runner;
    return query select v_request.booking_id, v_request.amount_pence, v_request.starts_at;
    return;
  end if;

  v_booking := public.reserve_session(p_session, p_start, p_notes, p_expected_price,
    v_under_16 and p_minor_supervision_confirmed);
  select b.price_pence into v_amount from public.bookings b where b.id = v_booking;
  update private.native_reservation_requests r
  set booking_id = v_booking, amount_pence = v_amount
  where r.runner_id = v_runner and r.request_key = p_request_key;
  return query select v_booking, v_amount, p_start;
end;
$function$;
revoke all on function public.create_native_reservation(uuid, timestamptz, text, integer, uuid, boolean, boolean) from public, anon;
grant execute on function public.create_native_reservation(uuid, timestamptz, text, integer, uuid, boolean, boolean) to authenticated;

commit;
