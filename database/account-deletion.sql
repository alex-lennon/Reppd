-- Allow a member account to be deleted while retaining an anonymised
-- booking/payment record for financial integrity.
begin;

alter table public.bookings
  alter column athlete_id drop not null,
  alter column runner_id drop not null;

alter table public.bookings
  drop constraint if exists bookings_athlete_id_fkey,
  drop constraint if exists bookings_runner_id_fkey;

alter table public.bookings
  add constraint bookings_athlete_id_fkey
    foreign key (athlete_id) references public.members(id) on delete set null,
  add constraint bookings_runner_id_fkey
    foreign key (runner_id) references public.members(id) on delete set null;

commit;
