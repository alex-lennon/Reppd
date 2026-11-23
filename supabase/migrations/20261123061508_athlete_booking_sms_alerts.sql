alter table public.members
  add column booking_sms_phone text not null default '',
  add column booking_sms_enabled boolean not null default false,
  add column booking_sms_consented_at timestamptz,
  add constraint members_booking_sms_phone_e164
    check (booking_sms_phone = '' or booking_sms_phone ~ '^\+[1-9][0-9]{7,14}$'),
  add constraint members_booking_sms_opt_in_has_phone
    check (not booking_sms_enabled or (booking_sms_phone <> '' and booking_sms_consented_at is not null));

grant update (booking_sms_phone, booking_sms_enabled, booking_sms_consented_at)
  on public.members to authenticated;

create table public.booking_sms_notifications (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  status text not null check (status in ('processing', 'sent', 'failed')),
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  error_code text check (error_code is null or length(error_code) <= 80)
);

alter table public.booking_sms_notifications enable row level security;
revoke all on public.booking_sms_notifications from public, anon, authenticated;
grant all on public.booking_sms_notifications to service_role;
