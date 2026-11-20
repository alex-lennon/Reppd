# Product decisions before broad launch

These choices describe the current development release and the decisions still required before a broader launch.

## Payments

- Reppd is a marketplace: Reppd owns checkout and athletes receive their share through Stripe Connect recipient accounts with an Express dashboard.
- Destination charges are used. Reppd collects the configured platform fee and is responsible for negative balances; Stripe handles athlete identity and payout onboarding.
- Payment is collected when the runner submits a reservation. The booking is confirmed immediately. REPPD retains 20% of the session price (`REPPD_PLATFORM_FEE_BPS=2000`); the athlete receives the remaining 80% before Stripe processing costs.
- An athlete cancellation or decline is fully refunded automatically, including reversal of the transfer and platform fee. A buyer cancellation within one hour of booking is fully refunded; after that, cancellation at least 24 hours before the call is fully refunded. Inside 24 hours, up to £10 is paid to the athlete with no REPPD platform commission, capped at the amount paid. Refund amounts are stored on the booking.
- If an athlete misses a call, the buyer reports it to support and receives a full refund once the no-show is confirmed. A buyer no-show is not automatically refunded; genuine technical problems can be reviewed for a reschedule or refund.

## Video and records

- Provider: Daily video rooms, with REPPD creating a private room for a paid confirmed booking.
- Access: confirmed runner and athlete receive participant-specific access; the link appears in the dashboard and calendar download.
- Recording: audio and video are not recorded or retained.
- Consent requirement: both participants must agree before any temporary transcription begins; one participant's booking checkbox is not sufficient.
- Current source status: calls are not transcribed and AI notes are paused until a two-person consent gate exists. Deploy and verify the matching code and public notices together; production status has not been rechecked.
- When re-enabled, the raw transcript must be deleted after summary generation and the resulting notes may be shared with both the runner and athlete under the retention policy.

## Under-18 accounts

Young runners and safeguarding are decided for this development release: there is no minimum age for runners or athletes, minors can book independently, and safeguarding reports go to alexlennon1500@gmail.com.

## Operations

- Email notifications for confirmations, cancellations and reminders are implemented; delivery failures remain visible to the support workflow.
- Calendar downloads use the booking instant and display in the participant's local timezone where the browser supports it; the availability calendar remains UK-based.
- Support owns no-show review at alexlennon1500@gmail.com. Rescheduling is discretionary for genuine technical problems.
- Admin audit events cover account deletion and refunds/cancellations. Past AI-summary completion events remain in the audit model, but summary generation is paused in the current source. Detailed retention review remains a launch/legal task.

Bookings are confirmed immediately in the current development release. The athlete can cancel or decline a paid booking, which triggers a full refund. Buyer cancellation and no-show rules are published in the booking terms.

Stripe payments and Daily video links are configured in the current development release. Privacy, terms and safety guidance are published, and there is no minimum age. Supabase Auth enforces a 12-character minimum password; its separate leaked-password check requires the Pro plan. Broader launch still needs legal review, verification of the transcription pause, and a complete real-account consent-gated AI-summary check if notes are re-enabled.
