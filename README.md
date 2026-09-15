# REPPD

REPPD is a mobile-first marketplace for one-to-one conversations with UK distance runners. The live site is [www.reppd.xyz](https://www.reppd.xyz).

## Current release

The early-access release includes:

- Public runner signup with email confirmation.
- Password login and recovery through Supabase Auth and Resend custom SMTP.
- Owner-only athlete invitations, access enablement and profile approval.
- Private athlete profile editing, photo upload, sessions and UK availability.
- Public approved-athlete directory and profile pages.
- Four-week availability calendar and Stripe-paid reservation requests.
- Athlete confirmation or decline, participant cancellation and calendar-event download.

Runner signup is live. Elite athlete accounts remain invitation-only. Public pages show only approved database-backed profiles; the site displays an honest empty state while the roster is being prepared.

## Local development

Requires Node.js 20.9 or later and npm. This project was built with Node 24.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:3000`. Run `npm run typecheck`, `npm run build` and `node --test tests/*.test.ts` for validation.

Copy `.env.example` to `.env.local` for local configuration. Keep the Supabase secret key server-only and never expose it through a `NEXT_PUBLIC_` variable.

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

Stripe Checkout and Stripe Connect payment wiring is implemented but requires the migration, environment keys, webhook and athlete onboarding before it is live. Video links, recording or transcription, under-18 safeguards, calendar integration, reminders, rescheduling, support and audit history remain gated decisions. See [PRODUCT-DECISIONS-BRIEF.md](PRODUCT-DECISIONS-BRIEF.md).

Search indexing remains disabled while the roster is prepared. Do not publish invented athlete details or images.
