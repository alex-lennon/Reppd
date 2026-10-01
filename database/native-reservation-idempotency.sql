-- Native booking requests are private; callers can only use the authenticated RPC.
begin;

create table if not exists private.native_reservation_requests (
  runner_id uuid not null references public.members(id) on delete cascade,
  request_key uuid not null,
  session_id uuid not null references public.session_types(id),
  starts_at timestamptz not null,
  notes text not null check (length(notes) <= 1000),
  expected_price_pence integer not null check (expected_price_pence > 0),
  terms_accepted_at timestamptz not null,
  transcription_consent_at timestamptz,
  booking_id uuid references public.bookings(id) on delete set null,
  amount_pence integer,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (runner_id, request_key)
);
alter table private.native_reservation_requests add column if not exists processed_at timestamptz;
alter table private.native_reservation_requests alter column transcription_consent_at drop not null;
alter table private.native_reservation_requests enable row level security;
revoke all on private.native_reservation_requests from public, anon, authenticated;

drop function if exists public.create_native_reservation(uuid,timestamptz,text,integer,uuid,boolean,boolean);

create or replace function public.create_native_reservation(
  p_session uuid,
  p_start timestamptz,
  p_notes text,
  p_expected_price integer,
  p_request_key uuid,
  p_terms_accepted boolean
)
returns table(booking_id uuid, amount_pence integer, starts_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_runner uuid := auth.uid();
  v_request private.native_reservation_requests;
  v_booking uuid;
  v_amount integer;
begin
  if v_runner is null then raise exception 'Sign in to reserve a session'; end if;
  if p_request_key is null or p_session is null or p_start is null
     or p_notes is null or length(p_notes) > 1000
     or p_expected_price is null or p_expected_price <= 0
     or p_terms_accepted is distinct from true then
    raise exception 'Invalid reservation request';
  end if;

  insert into private.native_reservation_requests(
    runner_id, request_key, session_id, starts_at, notes, expected_price_pence,
    terms_accepted_at, transcription_consent_at
  ) values (
    v_runner, p_request_key, p_session, p_start, p_notes, p_expected_price, now(), null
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
    return query select v_request.booking_id, v_request.amount_pence, v_request.starts_at;
    return;
  end if;

  -- reserve_session enforces the authenticated user's identity, listed price,
  -- approved athlete, current slot availability, and booking exclusion rules.
  v_booking := public.reserve_session(p_session, p_start, p_notes, p_expected_price);
  select b.price_pence into v_amount from public.bookings b where b.id = v_booking;
  update private.native_reservation_requests r
  set booking_id = v_booking, amount_pence = v_amount
  where r.runner_id = v_runner and r.request_key = p_request_key;

  return query select v_booking, v_amount, p_start;
end;
$$;

revoke all on function public.create_native_reservation(uuid,timestamptz,text,integer,uuid,boolean) from public, anon;
grant execute on function public.create_native_reservation(uuid,timestamptz,text,integer,uuid,boolean) to authenticated;

commit;
