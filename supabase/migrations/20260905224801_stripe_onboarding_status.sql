-- Tracks whether an athlete's Stripe Connect account can actually receive
-- payouts (charges_enabled + details_submitted), maintained by the
-- stripe-connect-onboarding edge function.

alter table public.athlete_profiles
  add column stripe_onboarding_complete boolean not null default false;

comment on column public.athlete_profiles.stripe_onboarding_complete is
  'Set by the stripe-connect-onboarding edge function from Stripe''s charges_enabled/details_submitted flags.';

-- Recreate the public view to also expose onboarding status, so buyers can
-- be told a call isn't bookable yet rather than hitting a payment error.
create or replace view public.athlete_directory as
select
  ap.id,
  p.full_name,
  p.avatar_url,
  ap.sport,
  ap.bio,
  ap.achievements,
  ap.photo_url,
  ap.hourly_rate_gbp,
  ap.is_minor,
  ap.stripe_onboarding_complete
from public.athlete_profiles ap
join public.profiles p on p.id = ap.id;
