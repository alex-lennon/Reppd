-- Preserve anonymised booking/payment history when an athlete account is deleted.
-- The booking keeps its title and price; only the now-deleted session type link is cleared.
begin;

alter table public.bookings
  alter column session_id drop not null;

alter table public.bookings
  drop constraint if exists bookings_session_id_fkey;

alter table public.bookings
  add constraint bookings_session_id_fkey
    foreign key (session_id) references public.session_types(id) on delete set null;

commit;
