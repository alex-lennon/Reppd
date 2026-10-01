alter table public.bookings
  add column if not exists refunded_amount_pence integer;

do $$ begin
  alter table public.bookings add constraint bookings_refunded_amount_pence_check
    check (refunded_amount_pence is null or (refunded_amount_pence >= 0 and refunded_amount_pence <= price_pence));
exception when duplicate_object then null;
end $$;
