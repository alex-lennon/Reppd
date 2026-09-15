# Reppd owner decisions still needed

This is the short handoff for decisions that should not be guessed by the implementation.

## Video delivery — decided

- Provider: Daily, with Reppd creating a private room automatically after confirmation.
- The link is shown after confirmation and included in the calendar download.
- Audio and video are not recorded or retained.
- Temporary transcription creates shared AI notes for both participants; the raw transcript is deleted.

### Setup still needed

- Create the Daily account/domain and add `DAILY_API_KEY` and `DAILY_DOMAIN` to the deployment.
- Create the OpenAI API key and add `OPENAI_API_KEY` to the deployment.
- The current implementation sends temporary transcript segments directly from the private call to Reppd; no Daily transcript webhook is required for this version.

## Young runners and safeguarding

- Minimum age for runners and athletes.
- Whether a parent or guardian must consent or attend.
- Safeguarding contact and reporting route.
- Rules for private messages and sharing contact details.

## Booking operations — partly decided

- Athletes have 48 hours to accept or decline; unanswered requests are cancelled and refunded.
- Cancellation and rescheduling windows for both sides.
- No-show handling and refund policy.
- Who handles support and what happens when an athlete does not respond.
- Whether calendars should be connected, and whose time zone is authoritative.

## Launch inputs

- First 3–5 real athletes, including approved copy, photos, session prices and availability.
- Confirmation that the Stripe payment migration, webhook and live/test mode are correct.
- One complete real-account booking test from payment through confirmation and refund.

Until these choices are made, keep video links, reminders and broader public launch messaging gated.
