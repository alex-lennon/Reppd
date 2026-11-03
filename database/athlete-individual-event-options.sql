-- Allow athletes to choose individual events while retaining legacy categories.
alter table public.athlete_profiles
  drop constraint athlete_profiles_events_check,
  add constraint athlete_profiles_events_check
    check (
      cardinality(events) <= 4
      and events <@ array[
        '800m & 1500m', '5K & 10K', 'Cross country', 'Half & marathon',
        '800m', '1500m', '3000m', '5K', '10K', 'Half marathon', 'Marathon'
      ]::text[]
    );
