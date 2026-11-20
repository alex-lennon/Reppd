# Reppd owner decisions still needed

This is the short handoff for decisions that should not be guessed by the implementation.

## Video delivery — decided

- Provider: Daily, with Reppd creating a private room automatically after confirmation.
- The link is shown after confirmation and included in the calendar download.
- Audio and video are not recorded or retained.
- Both participants must explicitly consent before temporary transcription. Until a consent gate is built and verified, the current source keeps transcription and AI notes disabled; production status has not been checked after this local change.

### Current setup

- Daily is configured in the development deployment and has been verified with a real participant booking.
- Keep `DAILY_API_KEY` and `DAILY_DOMAIN` server-only. Recheck room creation after deployment or environment changes.
- The current local call page no longer sends transcript segments to REPPD, and its transcript/finalize endpoints are disabled. Before re-enabling summaries, implement a server-verified two-person consent gate and review any existing transcript/note records under the retention policy.

## Young runners and safeguarding — decided

- No minimum age for runners or athletes.
- Minors can book independently; no guardian approval or attendance is required.
- Safeguarding reports and privacy questions go to `alexlennon1500@gmail.com`; account deletion is self-service from the dashboard.
- Calls are not recorded or transcribed in the current source, and AI notes are paused pending a two-person consent gate. The updated public notices are not live until the matching deployment is released.

The site publishes `/privacy`, `/terms` and `/safety`. Legal review is still recommended before public launch.

## Booking operations — decided for development

- Bookings are confirmed immediately in the current development release; an athlete cancellation or decline receives a full refund.
- Buyer cancellation within one hour of booking receives a full refund; after that, cancellation at least 24 hours before the call receives a full refund. Inside 24 hours, up to £10 is paid to the athlete as cancellation compensation with no REPPD platform commission; the fee is capped at the amount paid.
- An athlete no-show is reported to support and receives a full refund once confirmed. A buyer no-show has no automatic refund; genuine technical problems can be reviewed for a reschedule or refund.
- Support ownership is alexlennon1500@gmail.com. Calendar downloads are available; the booking instant is authoritative and is rendered in each participant's local timezone where available.

## Launch inputs

- Owner approval of the current athlete profile copy, photo permission, session prices and availability.
- Confirmation that the Stripe payment migration, webhook and live/test mode remain correct.
- One complete real-account booking test from payment through video call and refund. The payment/video path has been tested; a refund-policy test covers the 24-hour boundary and partial refund calculation.

Keep broader launch messaging gated until the remaining safety, legal and operational decisions are made.
