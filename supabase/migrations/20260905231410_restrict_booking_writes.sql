-- Security fix: the existing RLS policies let a buyer/athlete write ANY
-- column on their own booking, including status. Since status is how a
-- booking becomes "paid" (set by the stripe-webhook function, which uses
-- the service_role key and therefore bypasses RLS entirely), a participant
-- could otherwise call the REST API directly and set their own booking to
-- 'confirmed' without ever paying.
--
-- This trigger closes that gap: service_role (our trusted server code) is
-- unrestricted; any other caller may only cancel a still-unpaid booking,
-- and only the status column may change.

create function public.enforce_booking_write_permissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'pending_payment' then
      raise exception 'New bookings must start as pending_payment';
    end if;
    if new.stripe_payment_intent_id is not null or new.google_meet_link is not null then
      raise exception 'stripe_payment_intent_id and google_meet_link are server-managed';
    end if;
    return new;
  end if;

  if old.status <> 'pending_payment' or new.status <> 'cancelled' then
    raise exception 'Only pending_payment bookings can be cancelled by participants';
  end if;

  if new.athlete_id <> old.athlete_id
    or new.buyer_id <> old.buyer_id
    or new.scheduled_start <> old.scheduled_start
    or new.scheduled_end <> old.scheduled_end
    or new.price_paid_gbp <> old.price_paid_gbp
    or new.stripe_payment_intent_id is distinct from old.stripe_payment_intent_id
    or new.google_meet_link is distinct from old.google_meet_link
    or new.minor_safeguarding_measure is distinct from old.minor_safeguarding_measure
  then
    raise exception 'Only the status column may be changed by participants';
  end if;

  return new;
end;
$$;

create trigger bookings_enforce_write_permissions
  before insert or update on public.bookings
  for each row execute function public.enforce_booking_write_permissions();
