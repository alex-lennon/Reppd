-- Temporary booking-test control. The normal production value is 24 hours.
-- Set to zero only while testing same-day bookings, then restore 24 hours.
update private.booking_settings
set minimum_notice = interval '0 minutes'
where id = true;

-- Restore the normal rule with:
-- update private.booking_settings
-- set minimum_notice = interval '24 hours'
-- where id = true;
