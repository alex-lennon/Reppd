alter table public.bookings
  add column if not exists minor_supervision_confirmed boolean not null default false;

alter table private.native_reservation_requests
  add column if not exists minor_supervision_confirmed_at timestamptz;

drop function if exists public.reserve_session(uuid, timestamptz, text, integer);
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
begin
  if auth.uid() is null then raise exception 'Sign in to reserve a session'; end if;
  if p_minor_supervision_confirmed is distinct from true then
    raise exception 'Confirm that an adult will attend if you are under 18';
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
    p_minor_supervision_confirmed
  ) returning id into result;
  return result;
end;
$function$;
revoke all on function public.reserve_session(uuid, timestamptz, text, integer, boolean) from public, anon;
grant execute on function public.reserve_session(uuid, timestamptz, text, integer, boolean) to authenticated;

drop function if exists public.create_native_reservation(uuid, timestamptz, text, integer, uuid, boolean);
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
begin
  if v_runner is null then raise exception 'Sign in to reserve a session'; end if;
  if p_request_key is null or p_session is null or p_start is null
     or p_notes is null or length(p_notes) > 1000
     or p_expected_price is null or p_expected_price < 0
     or p_terms_accepted is distinct from true
     or p_minor_supervision_confirmed is distinct from true then
    raise exception 'Invalid reservation request: confirm adult supervision if you are under 18';
  end if;

  insert into private.native_reservation_requests(
    runner_id, request_key, session_id, starts_at, notes, expected_price_pence,
    terms_accepted_at, transcription_consent_at, minor_supervision_confirmed_at
  ) values (
    v_runner, p_request_key, p_session, p_start, p_notes, p_expected_price, now(), null, now()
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
    update public.bookings b set minor_supervision_confirmed = true
    where b.id = v_request.booking_id and b.runner_id = v_runner;
    return query select v_request.booking_id, v_request.amount_pence, v_request.starts_at;
    return;
  end if;

  v_booking := public.reserve_session(p_session, p_start, p_notes, p_expected_price, true);
  select b.price_pence into v_amount from public.bookings b where b.id = v_booking;
  update private.native_reservation_requests r
  set booking_id = v_booking, amount_pence = v_amount
  where r.runner_id = v_runner and r.request_key = p_request_key;

  return query select v_booking, v_amount, p_start;
end;
$function$;
revoke all on function public.create_native_reservation(uuid, timestamptz, text, integer, uuid, boolean, boolean) from public, anon;
grant execute on function public.create_native_reservation(uuid, timestamptz, text, integer, uuid, boolean, boolean) to authenticated;

update public.session_types s
set price_pence = 5000
from public.athlete_profiles p
where p.athlete_id = s.athlete_id
  and p.display_name = 'Alex Lennon'
  and s.title = 'Test Session'
  and s.minutes = 30;
