-- Server-owned coordinator shared by website Checkout and native PaymentSheet.
begin;

create table if not exists public.booking_payment_attempts (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  channel text not null check (channel in ('web','native')),
  state text not null default 'creating' check (state in ('creating','open','processing','reconciling','succeeded','cancelled','expired')),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  amount_pence integer check (amount_pence is null or amount_pence > 0),
  currency text,
  platform_fee_pence integer check (platform_fee_pence is null or platform_fee_pence >= 0),
  destination_account_id text,
  product_name text,
  checkout_success_url text,
  checkout_cancel_url text,
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.booking_payment_attempts add column if not exists checkout_success_url text;
alter table public.booking_payment_attempts add column if not exists checkout_cancel_url text;
alter table public.booking_payment_attempts drop constraint if exists booking_payment_attempts_state_check;
alter table public.booking_payment_attempts
  add constraint booking_payment_attempts_state_check
  check (state in ('creating','open','processing','reconciling','succeeded','cancelled','expired','released'));
create or replace function public.keep_released_payment_attempt_terminal()
returns trigger language plpgsql set search_path='' as $$
begin
  if old.state='released' then new.state:='released'; end if;
  return new;
end; $$;
drop trigger if exists booking_payment_attempts_keep_released_terminal on public.booking_payment_attempts;
create trigger booking_payment_attempts_keep_released_terminal
before update of state on public.booking_payment_attempts
for each row execute function public.keep_released_payment_attempt_terminal();
create unique index if not exists booking_payment_attempts_one_active_per_booking
  on public.booking_payment_attempts(booking_id)
  where state in ('creating','open','processing','reconciling');
alter table public.booking_payment_attempts enable row level security;
revoke all on public.booking_payment_attempts from public, anon, authenticated;
grant all on public.booking_payment_attempts to service_role;

create or replace function public.claim_booking_payment_attempt(
  p_booking uuid,
  p_actor uuid,
  p_channel text
) returns table(claimed boolean, attempt_id uuid, state text, checkout_session_id text, payment_intent_id text, attempt_expires_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare b public.bookings;
declare a public.booking_payment_attempts;
declare v_native_deadline timestamptz;
declare v_expires timestamptz;
begin
  if p_channel not in ('web','native') then raise exception 'Invalid payment channel'; end if;
  select * into b from public.bookings where id=p_booking and runner_id=p_actor for update;
  if not found or b.status <> 'confirmed' or b.starts_at <= now()
     or b.payment_status not in ('unpaid','failed') then
    return query select false, null::uuid, null::text, null::text, null::text, null::timestamptz; return;
  end if;
  select min(r.created_at+interval '30 minutes') into v_native_deadline
    from private.native_reservation_requests r
    where r.booking_id=p_booking and r.processed_at is null;
  if exists (select 1 from private.native_reservation_requests r where r.booking_id=p_booking)
     and (v_native_deadline is null or v_native_deadline<=now()) then
    return query select false, null::uuid, null::text, null::text, null::text, null::timestamptz; return;
  end if;
  select * into a from public.booking_payment_attempts pa
    where pa.booking_id=p_booking and pa.state in ('creating','open','processing','reconciling')
    for update;
  if found then
    if a.expires_at <= now() or a.state='reconciling' then
      return query select false, a.id, a.state, a.stripe_checkout_session_id,
        a.stripe_payment_intent_id, a.expires_at;
      return;
    end if;
    return query select (a.channel=p_channel), a.id, a.state,
      a.stripe_checkout_session_id, a.stripe_payment_intent_id, a.expires_at;
    return;
  end if;
  v_expires:=now()+case when p_channel='web' then interval '24 hours' else interval '30 minutes' end;
  if v_native_deadline is not null then v_expires:=least(v_expires,v_native_deadline); end if;
  insert into public.booking_payment_attempts(booking_id,channel,expires_at)
    values (p_booking,p_channel,v_expires) returning * into a;
  return query select true, a.id, a.state, a.stripe_checkout_session_id, a.stripe_payment_intent_id, a.expires_at;
end; $$;

-- Attach the PaymentIntent only while the booking and attempt remain eligible.
-- This serializes a slow Stripe create with expiry cleanup under the booking lock.
create or replace function public.attach_native_payment_intent(
  p_attempt uuid,p_intent text,p_fee integer
) returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel<>'native' then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state not in ('creating','open') or a.expires_at<=now()
     or (a.stripe_payment_intent_id is not null and a.stripe_payment_intent_id<>p_intent)
     or a.amount_pence<>b.price_pence or a.platform_fee_pence is distinct from p_fee
     or b.status<>'confirmed' or b.starts_at<=now()
     or b.payment_status not in ('unpaid','failed')
     or (exists(select 1 from private.native_reservation_requests r where r.booking_id=b.id)
       and not exists(select 1 from private.native_reservation_requests r
       where r.booking_id=b.id and r.processed_at is null
         and r.created_at>now()-interval '30 minutes')) then
    return false;
  end if;
  if exists(select 1 from public.booking_payment_attempts x where x.booking_id=b.id
      and x.id<>a.id and x.state in ('creating','open','processing','reconciling')) then
    return false;
  end if;
  update public.booking_payment_attempts set stripe_payment_intent_id=p_intent,
    state='open',updated_at=now() where id=a.id;
  update public.bookings set stripe_payment_intent_id=p_intent,platform_fee_pence=p_fee
    where id=b.id;
  return true;
end; $$;

-- Persist the exact create parameters before calling Stripe, so a timed-out
-- request can be safely reconciled with the same idempotency key and payload.
create or replace function public.prepare_native_payment_attempt(
  p_attempt uuid,p_amount integer,p_fee integer,p_destination text,p_product text,p_currency text
) returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel<>'native' then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state not in ('creating','open') or a.expires_at<=now()
     or b.status<>'confirmed' or b.starts_at<=now()
     or b.payment_status not in ('unpaid','failed')
     or b.price_pence<>p_amount or p_fee<0 or p_destination is null or p_product is null or p_currency is null
     or (exists(select 1 from private.native_reservation_requests r where r.booking_id=b.id)
       and not exists(select 1 from private.native_reservation_requests r
       where r.booking_id=b.id and r.processed_at is null
         and r.created_at>now()-interval '30 minutes')) then return false; end if;
  if a.amount_pence is not null then
    return a.amount_pence=p_amount
      and a.platform_fee_pence=p_fee
      and a.destination_account_id=p_destination
      and a.product_name=p_product
      and a.currency=p_currency;
  end if;
  update public.booking_payment_attempts set amount_pence=p_amount,
    platform_fee_pence=p_fee,destination_account_id=p_destination,
    product_name=p_product,currency=p_currency,updated_at=now() where id=a.id;
  return true;
end; $$;

-- Reserve an expired, ID-less native attempt for cleanup before any Stripe call.
-- Once reconciling, the app's attach RPC refuses to return a client secret.
create or replace function public.claim_stale_native_payment_attempt(p_attempt uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel<>'native' then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state not in ('creating','reconciling','expired') or a.stripe_payment_intent_id is not null
     or a.expires_at>now() then return false; end if;
  update public.booking_payment_attempts set state='reconciling',
    expires_at=now()+interval '15 minutes',updated_at=now() where id=a.id;
  return true;
end; $$;

-- A stale attempt with no create snapshot could not have called Stripe under
-- the current API protocol, which prepares this immutable payload first.
create or replace function public.release_unprepared_stale_native_attempt(p_attempt uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel<>'native' then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state<>'reconciling'
     or a.stripe_payment_intent_id is not null
     or a.amount_pence is not null or a.platform_fee_pence is not null
     or a.destination_account_id is not null or a.product_name is not null
     or a.currency is not null then return false; end if;
  if exists(select 1 from public.booking_payment_attempts x where x.booking_id=b.id
     and x.id<>a.id and x.state in ('creating','open','processing','reconciling')) then return false; end if;
  update public.bookings set status='cancelled',payment_status='failed'
    where id=b.id and status='confirmed' and payment_status in ('unpaid','failed');
  update private.native_reservation_requests set processed_at=now()
    where booking_id=b.id and processed_at is null;
  update public.booking_payment_attempts set state='released',updated_at=now() where id=a.id;
  return true;
end; $$;

create or replace function public.release_unprepared_stale_web_attempt(p_attempt uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel<>'web' then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state<>'reconciling'
     or a.stripe_checkout_session_id is not null
     or a.amount_pence is not null or a.platform_fee_pence is not null
     or a.destination_account_id is not null or a.product_name is not null
     or a.currency is not null or a.checkout_success_url is not null
     or a.checkout_cancel_url is not null then return false; end if;
  update public.bookings set status='cancelled',payment_status='failed'
    where id=b.id and status='confirmed' and payment_status in ('unpaid','failed');
  update public.booking_payment_attempts set state='released',updated_at=now() where id=a.id;
  return true;
end; $$;

create or replace function public.prepare_web_checkout_attempt(
  p_attempt uuid,p_amount integer,p_fee integer,p_destination text,p_product text,
  p_currency text,p_success_url text,p_cancel_url text
) returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel<>'web' then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state not in ('creating','open') or a.expires_at<=now()
     or b.status<>'confirmed' or b.starts_at<=now()
     or b.payment_status not in ('unpaid','failed')
     or b.price_pence<>p_amount or p_fee<0 or p_destination is null or p_product is null
     or p_currency is null or p_success_url is null or p_cancel_url is null
     or (exists(select 1 from private.native_reservation_requests r where r.booking_id=b.id)
       and not exists(select 1 from private.native_reservation_requests r
         where r.booking_id=b.id and r.processed_at is null
           and r.created_at>now()-interval '30 minutes')) then return false; end if;
  if a.amount_pence is not null then
    return a.amount_pence=p_amount and a.platform_fee_pence=p_fee
      and a.destination_account_id=p_destination and a.product_name=p_product
      and a.currency=p_currency and a.checkout_success_url=p_success_url
      and a.checkout_cancel_url=p_cancel_url;
  end if;
  update public.booking_payment_attempts set amount_pence=p_amount,
    platform_fee_pence=p_fee,destination_account_id=p_destination,product_name=p_product,
    currency=p_currency,checkout_success_url=p_success_url,checkout_cancel_url=p_cancel_url,
    updated_at=now() where id=a.id;
  return true;
end; $$;

create or replace function public.attach_web_checkout_session(p_attempt uuid,p_session text)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel<>'web' then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state not in ('creating','open') or a.expires_at<=now()
     or (a.stripe_checkout_session_id is not null and a.stripe_checkout_session_id<>p_session)
     or a.amount_pence is distinct from b.price_pence
     or a.platform_fee_pence is null or a.destination_account_id is null
     or a.product_name is null or a.currency is null
     or a.checkout_success_url is null or a.checkout_cancel_url is null
     or b.status<>'confirmed' or b.starts_at<=now()
     or b.payment_status not in ('unpaid','failed')
     or (exists(select 1 from private.native_reservation_requests r where r.booking_id=b.id)
       and not exists(select 1 from private.native_reservation_requests r
         where r.booking_id=b.id and r.processed_at is null
           and r.created_at>now()-interval '30 minutes')) then return false; end if;
  update public.booking_payment_attempts set stripe_checkout_session_id=p_session,
    state='open',updated_at=now() where id=a.id;
  update public.bookings set stripe_checkout_session_id=p_session,
    platform_fee_pence=a.platform_fee_pence where id=b.id;
  return true;
end; $$;

create or replace function public.attach_reconciled_web_checkout_session(p_attempt uuid,p_session text)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel<>'web' then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state<>'reconciling' or a.expires_at<=now()
     or (a.stripe_checkout_session_id is not null and a.stripe_checkout_session_id<>p_session)
     or a.amount_pence is distinct from b.price_pence
     or a.platform_fee_pence is null or a.destination_account_id is null
     or a.product_name is null or a.currency is null
     or a.checkout_success_url is null or a.checkout_cancel_url is null then return false; end if;
  update public.booking_payment_attempts set stripe_checkout_session_id=p_session,
    updated_at=now() where id=a.id;
  update public.bookings set stripe_checkout_session_id=p_session,
    platform_fee_pence=a.platform_fee_pence where id=b.id;
  if b.status<>'confirmed' or b.starts_at<=now()
     or b.payment_status not in ('unpaid','failed')
     or (exists(select 1 from private.native_reservation_requests r where r.booking_id=b.id)
       and not exists(select 1 from private.native_reservation_requests r
         where r.booking_id=b.id and r.processed_at is null
           and r.created_at>now()-interval '30 minutes')) then return false; end if;
  update public.booking_payment_attempts set stripe_checkout_session_id=p_session,
    state='open',updated_at=now() where id=a.id;
  return true;
end; $$;

create or replace function public.claim_stale_web_payment_attempt(p_attempt uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel<>'web' then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state not in ('creating','reconciling','expired') or a.stripe_checkout_session_id is not null
     or a.expires_at>now() then return false; end if;
  update public.booking_payment_attempts set state='reconciling',
    expires_at=now()+interval '15 minutes',updated_at=now() where id=a.id;
  return true;
end; $$;

-- Expire old native reservations that never reached a payment attempt. Claiming
-- a payment attempt also locks the booking, so either claim wins or cancellation wins.
create or replace function public.expire_unpaid_native_reservations(p_before timestamptz)
returns integer language plpgsql security definer set search_path='' as $$
declare r record;
declare req private.native_reservation_requests;
declare b public.bookings;
declare v_released integer:=0;
begin
  for r in select nr.runner_id,nr.request_key,nr.booking_id from private.native_reservation_requests nr
    where nr.booking_id is not null and nr.processed_at is null and nr.created_at<=p_before
      and not exists(select 1 from public.booking_payment_attempts x
        where x.booking_id=nr.booking_id
          and x.state in ('creating','open','processing','reconciling'))
    order by nr.created_at limit 100
  loop
    select * into b from public.bookings where id=r.booking_id for update;
    if not found then
      select nr.* into req from private.native_reservation_requests nr
        where nr.runner_id=r.runner_id and nr.request_key=r.request_key and nr.processed_at is null
        for update;
      if found then
        update private.native_reservation_requests set processed_at=now()
          where runner_id=req.runner_id and request_key=req.request_key;
      end if;
      continue;
    end if;
    select nr.* into req from private.native_reservation_requests nr
      where nr.runner_id=r.runner_id and nr.request_key=r.request_key and nr.processed_at is null
      for update;
    if not found or req.created_at>p_before then continue; end if;
    if b.status<>'confirmed' or b.payment_status not in ('unpaid','failed') then
      update private.native_reservation_requests set processed_at=now()
        where runner_id=req.runner_id and request_key=req.request_key;
      continue;
    end if;
    if exists(select 1 from public.booking_payment_attempts x where x.booking_id=b.id
       and x.state in ('creating','open','processing','reconciling')) then
      continue;
    end if;
    update public.bookings set status='cancelled',payment_status='failed'
      where id=b.id and status='confirmed' and payment_status in ('unpaid','failed');
    if found then v_released:=v_released+1; end if;
    update private.native_reservation_requests set processed_at=now()
      where runner_id=req.runner_id and request_key=req.request_key;
  end loop;
  return v_released;
end; $$;

revoke all on function public.claim_booking_payment_attempt(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.claim_booking_payment_attempt(uuid,uuid,text) to service_role;

-- Lock the booking before touching an attempt so success and cancellation serialize.
drop function if exists public.settle_native_payment_attempt(uuid,text);
create or replace function public.settle_native_payment_attempt(p_attempt uuid,p_intent text,p_provider_created_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  if p_provider_created_at is null then return 'ignored'; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel <> 'native' then return 'ignored'; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return 'ignored'; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.stripe_payment_intent_id is not null and a.stripe_payment_intent_id <> p_intent then return 'refund'; end if;
  if b.payment_status='paid' and b.stripe_payment_intent_id=p_intent then
    update public.booking_payment_attempts set stripe_payment_intent_id=p_intent,state='succeeded',updated_at=now() where id=p_attempt;
    return 'paid';
  end if;
  if b.stripe_payment_intent_id=p_intent and b.payment_status in ('refund_pending','refunded','refund_failed') then
    update public.booking_payment_attempts set stripe_payment_intent_id=p_intent,state='succeeded',updated_at=now() where id=p_attempt;
    return 'done';
  end if;
  if exists(select 1 from private.native_reservation_requests r where r.booking_id=b.id)
     and not exists(select 1 from private.native_reservation_requests r
       where r.booking_id=b.id
         and r.created_at+interval '30 minutes'>p_provider_created_at) then
    update public.bookings set status='cancelled' where id=b.id
      and status='confirmed' and payment_status in ('unpaid','failed');
    update public.booking_payment_attempts set stripe_payment_intent_id=p_intent,state='succeeded',updated_at=now() where id=p_attempt;
    return 'refund';
  end if;
  if b.status='confirmed' and b.payment_status in ('unpaid','failed')
     and (b.stripe_payment_intent_id is null or b.stripe_payment_intent_id=p_intent)
     and not exists(select 1 from public.booking_payment_attempts x where x.booking_id=b.id and x.id<>p_attempt and x.state in ('creating','open','processing','reconciling')) then
    update public.bookings set payment_status='paid',stripe_payment_intent_id=p_intent,paid_at=now() where id=b.id;
    update public.booking_payment_attempts set stripe_payment_intent_id=p_intent,state='succeeded',updated_at=now() where id=p_attempt;
    return 'paid';
  end if;
  update public.booking_payment_attempts set stripe_payment_intent_id=p_intent,state='succeeded',updated_at=now() where id=p_attempt;
  return 'refund';
end; $$;

create or replace function public.fail_native_payment_attempt(p_attempt uuid,p_intent text)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel <> 'native' then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state not in ('creating','open','processing','reconciling')
     or (a.stripe_payment_intent_id is not null and a.stripe_payment_intent_id<>p_intent)
     or (b.stripe_payment_intent_id is not null and b.stripe_payment_intent_id<>p_intent)
     or b.payment_status not in ('unpaid','failed') then return false; end if;
  update public.booking_payment_attempts set stripe_payment_intent_id=p_intent,state='open',updated_at=now() where id=p_attempt;
  update public.bookings set stripe_payment_intent_id=p_intent,payment_status='failed' where id=b.id;
  return true;
end; $$;

drop function if exists public.settle_checkout_payment_attempt(uuid,text,text);
create or replace function public.settle_checkout_payment_attempt(p_attempt uuid,p_session text,p_intent text,p_provider_created_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  if p_provider_created_at is null then return 'ignored'; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.channel <> 'web' or (a.stripe_checkout_session_id is not null and a.stripe_checkout_session_id <> p_session) then return 'ignored'; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return 'ignored'; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if b.stripe_payment_intent_id=p_intent and b.payment_status='paid' then
    update public.booking_payment_attempts set stripe_checkout_session_id=p_session,state='succeeded',updated_at=now() where id=p_attempt;
    return 'paid';
  end if;
  if b.stripe_payment_intent_id=p_intent and b.payment_status in ('refund_pending','refunded','refund_failed') then
    update public.booking_payment_attempts set stripe_checkout_session_id=p_session,state='succeeded',updated_at=now() where id=p_attempt;
    return 'done';
  end if;
  if exists(select 1 from private.native_reservation_requests r where r.booking_id=b.id)
     and not exists(select 1 from private.native_reservation_requests r
       where r.booking_id=b.id
         and r.created_at+interval '30 minutes'>p_provider_created_at) then
    update public.bookings set status='cancelled' where id=b.id
      and status='confirmed' and payment_status in ('unpaid','failed');
    update public.booking_payment_attempts set stripe_checkout_session_id=p_session,state='succeeded',updated_at=now() where id=p_attempt;
    return 'refund';
  end if;
  if b.status='confirmed' and b.payment_status in ('unpaid','failed')
     and (b.stripe_payment_intent_id is null or b.stripe_payment_intent_id=p_intent)
     and not exists(select 1 from public.booking_payment_attempts x where x.booking_id=b.id and x.id<>p_attempt and x.state in ('creating','open','processing','reconciling')) then
    update public.bookings set payment_status='paid',stripe_payment_intent_id=p_intent,paid_at=now() where id=b.id;
    update public.booking_payment_attempts set stripe_checkout_session_id=p_session,state='succeeded',updated_at=now() where id=p_attempt;
    return 'paid';
  end if;
  update public.booking_payment_attempts set stripe_checkout_session_id=p_session,state='succeeded',updated_at=now() where id=p_attempt;
  return 'refund';
end; $$;

create or replace function public.release_cancelled_payment_attempt(p_attempt uuid,p_provider_id text)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.booking_payment_attempts;
declare b public.bookings;
begin
  select * into a from public.booking_payment_attempts where id=p_attempt;
  if not found or a.state not in ('creating','open','processing','reconciling','expired')
     or (a.channel='native' and a.stripe_payment_intent_id is distinct from p_provider_id)
     or (a.channel='web' and a.stripe_checkout_session_id is distinct from p_provider_id) then return false; end if;
  select * into b from public.bookings where id=a.booking_id for update;
  if not found then return false; end if;
  select * into a from public.booking_payment_attempts where id=p_attempt for update;
  if a.state not in ('creating','open','processing','reconciling','expired') then return false; end if;
  if exists(select 1 from public.booking_payment_attempts x where x.booking_id=b.id and x.id<>p_attempt and x.state in ('creating','open','processing','reconciling')) then return false; end if;
  update public.bookings set status='cancelled',payment_status='failed'
    where id=b.id and status='confirmed' and payment_status in ('unpaid','failed');
  update public.booking_payment_attempts set state='released',updated_at=now() where id=p_attempt;
  return true;
end; $$;

-- Payment settlement and cancellation share the same booking-row lock.
create or replace function public.change_booking(p_booking uuid,p_status text) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 select * into b from public.bookings where id=p_booking and auth.uid() in (athlete_id,runner_id) for update;
 if not found or b.starts_at<=now() then raise exception 'Reservation cannot be changed'; end if;
 if p_status in ('cancelled','declined') and b.payment_status='paid' then
   raise exception 'Payment state changed. Refresh and retry so the refund can be processed.';
 end if;
 if not ((p_status='cancelled' and b.status in ('requested','confirmed')) or (auth.uid()=b.athlete_id and b.status in ('requested','confirmed') and p_status in ('confirmed','declined'))) then raise exception 'Invalid reservation change'; end if;
 update public.bookings set status=p_status where id=b.id;
end; $$;

revoke all on function public.settle_native_payment_attempt(uuid,text,timestamptz),public.fail_native_payment_attempt(uuid,text),public.settle_checkout_payment_attempt(uuid,text,text,timestamptz),public.release_cancelled_payment_attempt(uuid,text),public.attach_native_payment_intent(uuid,text,integer),public.prepare_native_payment_attempt(uuid,integer,integer,text,text,text),public.claim_stale_native_payment_attempt(uuid),public.expire_unpaid_native_reservations(timestamptz),public.release_unprepared_stale_native_attempt(uuid),public.release_unprepared_stale_web_attempt(uuid),public.prepare_web_checkout_attempt(uuid,integer,integer,text,text,text,text,text),public.attach_web_checkout_session(uuid,text),public.attach_reconciled_web_checkout_session(uuid,text),public.claim_stale_web_payment_attempt(uuid) from public, anon, authenticated;
grant execute on function public.settle_native_payment_attempt(uuid,text,timestamptz),public.fail_native_payment_attempt(uuid,text),public.settle_checkout_payment_attempt(uuid,text,text,timestamptz),public.release_cancelled_payment_attempt(uuid,text),public.attach_native_payment_intent(uuid,text,integer),public.prepare_native_payment_attempt(uuid,integer,integer,text,text,text),public.claim_stale_native_payment_attempt(uuid),public.expire_unpaid_native_reservations(timestamptz),public.release_unprepared_stale_native_attempt(uuid),public.release_unprepared_stale_web_attempt(uuid),public.prepare_web_checkout_attempt(uuid,integer,integer,text,text,text,text,text),public.attach_web_checkout_session(uuid,text),public.attach_reconciled_web_checkout_session(uuid,text),public.claim_stale_web_payment_attempt(uuid) to service_role;

commit;
