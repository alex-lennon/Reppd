-- Track refund processing separately from successful refunds.
begin;

alter table public.bookings
  drop constraint if exists bookings_payment_status_check;

alter table public.bookings
  add constraint bookings_payment_status_check
  check (payment_status in ('unpaid', 'paid', 'failed', 'refund_pending', 'refunded', 'refund_failed'));

commit;
