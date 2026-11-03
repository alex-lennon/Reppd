# REPPD

REPPD is a mobile-first marketplace for one-to-one conversations with UK distance runners. The live site is [www.reppd.xyz](https://www.reppd.xyz).

## Current release

The early-access release includes:

- Public runner signup with email confirmation.
- Password login and recovery through Supabase Auth and Resend custom SMTP.
- Owner-only athlete invitations, access enablement and profile approval.
- Private athlete profile editing, photo upload, sessions and UK availability.
- Public approved-athlete directory and profile pages.
- Four-week availability calendar and Stripe-paid reservations, confirmed immediately.
- Private Daily video rooms and participant access. Optional transcription and AI takeaways now require both participants to opt in; production consent fields are in place, but code deployment and end-to-end call verification remain.
- Participant cancellation, automatic paid refunds and calendar-event download.

Runner signup is live. Elite athlete accounts remain invitation-only. Public pages show only approved database-backed profiles; the development site currently uses its single approved athlete profile for testing.

## Local development

Requires Node.js 20.9 or later and npm. This project was built with Node 24.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:3000`. Run `npm run typecheck`, `npm run build` and `node --test tests/*.test.ts` for validation.

Copy `.env.example` to `.env.local` for local configuration. Keep the Supabase secret key server-only and never expose it through a `NEXT_PUBLIC_` variable.

Native reservation/payment schema changes must be applied in this order: `database/native-reservation-idempotency.sql`, then `database/native-payment-attempts.sql`. The payment-attempt functions use the private native-reservation request table.

## Structure

- `app/`: pages, route handlers and server actions.
- `components/`: account, profile, booking and navigation UI.
- `lib/`: Supabase clients, account validation, athlete data and booking rules.
- `database/`: reference schema and security migrations.
- `tests/`: validation and booking-security checks.

## Launch handover

Read [LAUNCH-CHECKLIST.md](LAUNCH-CHECKLIST.md), [ACCOUNTS-HANDOVER.md](ACCOUNTS-HANDOVER.md), [PROFILE-BOOKING-HANDOVER.md](PROFILE-BOOKING-HANDOVER.md) and [ATHLETE-ONBOARDING-BRIEF.md](ATHLETE-ONBOARDING-BRIEF.md) before changing production behavior.

For unresolved owner choices, see [OWNER-DECISIONS-HANDOFF.md](OWNER-DECISIONS-HANDOFF.md).

## Boundaries

Stripe Checkout, Stripe Connect payments and Daily video rooms are configured in the current development release. There is no minimum age; users can read the [privacy notice](/privacy), [booking terms](/terms), and [safety guidance](/safety). Cancellation refunds, reminders, support/no-show reporting, rate limits, audit events and a 12-character server-side password minimum are implemented. Optional call transcription and AI notes require both participants to opt in; this change is not deployed or end-to-end verified. See [PRODUCT-DECISIONS-BRIEF.md](PRODUCT-DECISIONS-BRIEF.md).

Search indexing remains disabled while the roster is prepared. Do not publish invented athlete details or images.
