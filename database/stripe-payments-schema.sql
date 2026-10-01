-- REPPD payment milestone. Apply after the profile and reservation schema.
begin;

create table if not exists public.stripe_connected_accounts (
  athlete_id uuid primary key references public.members(id) on delete cascade,
  stripe_account_id text not null unique check (stripe_account_id like 'acct_%'),
  transfers_status text not null default 'pending',
  updated_at timestamptz not null default now()
);
alter table public.stripe_connected_accounts enable row level security;
revoke all on public.stripe_connected_accounts from public, anon, authenticated;

alter table public.bookings
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists stripe_checkout_session_id text,
  add column if not exists stripe_payment_intent_id text,
  add column if not exists paid_at timestamptz,
  add column if not exists platform_fee_pence integer not null default 0,
  add column if not exists refunded_amount_pence integer;

create unique index if not exists bookings_stripe_checkout_session_id_key
  on public.bookings(stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;
create unique index if not exists bookings_stripe_payment_intent_id_key
  on public.bookings(stripe_payment_intent_id)
  where stripe_payment_intent_id is not null;

do $$ begin
  alter table public.bookings add constraint bookings_payment_status_check
    check (payment_status in ('unpaid','paid','failed','refund_pending','refunded','refund_failed'));
exception when duplicate_object then null;
end $$;
do $$ begin
  alter table public.bookings add constraint bookings_platform_fee_pence_check
    check (platform_fee_pence >= 0);
exception when duplicate_object then null;
end $$;

grant select on public.bookings to authenticated;

commit;
