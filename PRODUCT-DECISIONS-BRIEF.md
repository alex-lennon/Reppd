# Product decisions before broad launch

These choices were intentionally outside the unpaid early-access milestone. The payment decision below is now recorded; the remaining sections are still gated.

## Payments

- Reppd is a marketplace: Reppd owns checkout and athletes receive their share through Stripe Connect recipient accounts with an Express dashboard.
- Destination charges are used. Reppd collects the configured platform fee and is responsible for negative balances; Stripe handles athlete identity and payout onboarding.
- Payment is collected when the runner submits a reservation request. REPPD retains 20% of the session price (`REPPD_PLATFORM_FEE_BPS=2000`); the athlete receives the remaining 80% before Stripe processing costs.
- A declined or cancelled paid reservation is fully refunded automatically, including reversal of the transfer and platform fee. No-show rules and response windows still need an operational decision.

## Video and records

- Video provider and whether REPPD creates the meeting link or accepts an athlete-supplied link.
- Whether sessions may be recorded, where recordings are stored and when they are deleted.
- Explicit participant consent for recording, transcription and session notes.

## Under-18 accounts

- Minimum age for runners and athletes.
- Guardian consent and verification method.
- Safeguarding contact, reporting route and rules for private communication.
- Whether minors can book independently or require a guardian on every reservation.

## Operations

- Email notifications for requests, confirmations, declines, cancellations and reminders.
- Calendar integration and the authoritative time zone for each participant.
- Rescheduling rules, support ownership and escalation time.
- Admin audit history, data retention and account deletion process.

Until the payment migration, keys, webhook and athlete onboarding are configured, keep payments disabled. Video links and the remaining operational decisions are still not implemented.
