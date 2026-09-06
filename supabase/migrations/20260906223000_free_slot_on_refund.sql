-- Bug found while reviewing the refund flow: the slot-uniqueness index only
-- excluded 'cancelled' bookings, not 'refunded' ones. Since a booking can now
-- go confirmed -> refunded (via stripe-refund-booking), a refunded booking
-- was permanently blocking that athlete's time slot from ever being rebooked
-- by anyone. Refunded bookings should free the slot exactly like cancelled
-- ones do.

drop index public.bookings_athlete_slot_unique;

create unique index bookings_athlete_slot_unique
  on public.bookings (athlete_id, scheduled_start)
  where status not in ('cancelled', 'refunded');
