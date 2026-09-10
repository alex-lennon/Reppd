# Reppd — Project Context

This file is read automatically by Claude Code at the start of every session.
It exists so key decisions survive across fresh sessions without needing to
re-explain them each time.

## What this is

Reppd is a UK marketplace connecting elite UK distance runners with buyers
who book paid 1-hour video advice calls. Buyers browse athlete profiles,
pick a time slot, and pay upfront; the platform takes a commission and the
athlete receives the rest automatically via Stripe Connect.

Founder (Alex) is building this solo, nights/weekends turned into an
unhurried timeline, with no coding background — relying on Claude Code to
write and explain everything. Never assume programming literacy in
responses; explain plainly, don't skip steps.

## Tech stack (do not change without discussion)

- **Framework**: Expo (React Native) — single codebase producing the
  website AND native iOS/Android apps. This was a deliberate choice to
  avoid building the product multiple times as a solo, non-technical
  founder. Do not suggest splitting into separate native codebases.
- **Backend**: Supabase — auth, Postgres database, file storage.
- **Payments**: Stripe Connect — splits each booking payment between
  platform and athlete automatically.
- **Video calls**: Google Calendar API — auto-generates Google Meet links
  on booking confirmation. (Status: not yet implemented — needs Google
  Cloud OAuth setup.)
- **Hosting**: Vercel (web), Expo Application Services (app builds).
- **Domain**: reppd.xyz

## Business rules the code must respect

- **Currency**: GBP only. Reppd is UK-only for now — do not offer USD or
  other currencies at checkout, even as an option.
- **Commission**: 15–20% platform commission on each booking (exact rate
  configurable, but same rate applies to every athlete — no per-athlete
  special deals at this stage).
- **Product**: Single 1-hour call only. No bundles, packages, or
  subscriptions at this stage — keep the booking flow to one simple SKU.
- **Safeguarding (important, do not weaken)**: Athlete profiles can be
  flagged as a minor (`is_minor`). Any booking against a minor athlete
  MUST require the buyer to choose one of: (a) a parent/guardian present
  on the call, or (b) the call being recorded. This is enforced at the
  database level via a trigger, not just the UI — keep it that way.
  Do not allow a booking with a minor athlete to save without this field
  set.
- **Reviews**: Schema should support reviews/ratings, but the feature is
  not yet enabled for submission — this is a deliberate sequencing choice,
  not an oversight.
- **Athlete verification**: No formal verification process yet — athletes
  are onboarded personally by the founder from an existing network. Don't
  build verification/KYC-style flows unprompted.

## Known issues / in-progress work

Keep this section updated as issues are found and fixed, so future
sessions know current state rather than re-discovering problems.

- [ ] Booking status incorrectly shows "Cancelled" after successful
      Stripe payment — root cause not yet confirmed, under investigation.
- [ ] Stripe Checkout defaults to USD instead of GBP.
- [ ] No post-payment confirmation screen yet.
- [x] Visual design system applied — dark maroon/gold brand theme
      (`constants/Theme.ts`, `components/ui/{Button,Card,Header,TextField}.tsx`)
      rolled out across every screen. The app is now a fixed dark theme
      (no light/dark switching) to match the brand.
- [ ] Athlete profile photos not yet supported (placeholder initials only).
- [ ] Google Meet link generation not started (needs Google Cloud OAuth).
- [x] Stripe Connect payments wired up and tested end-to-end.
- [x] Core booking flow (browse → profile → book → pay) working.

## Conventions

- Commit to GitHub regularly, even for small changes — this is the
  founder's safety net.
- Use Supabase's SQL Editor for schema changes rather than sharing the
  database password/connection string directly with any tool.
- Prefer TypeScript types generated from the actual schema
  (`types/database.ts`) over loose typing.
- When proposing a fix or feature, briefly explain *why* before making
  changes — the founder wants to understand the codebase as it's built,
  not just receive a working result.
