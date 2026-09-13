# REPPD launch checklist

This is the current release map for the early-access site.

## Live and verified

- Canonical site: `https://www.reppd.xyz`
- Vercel production deployment is ready and serves the canonical domain.
- Supabase Auth uses Resend custom SMTP from `noreply@auth.reppd.xyz`.
- Supabase confirmation, invitation and reset-password templates use the generated `{{ .ConfirmationURL }}` placeholder.
- Auth callbacks use the canonical site URL and accept both PKCE codes and one-time token hashes.
- Owner-only `/admin` tools can invite athletes, show pending invitations, enable athlete access and approve profiles.
- Invitation flow verified: the test athlete account is confirmed and has signed in.
- Approved database-backed profiles, session setup, UK availability and unpaid reservations are live.
- Production homepage and signup page return HTTP 200.

## Public signup now live

- Production `REPPD_PUBLIC_SIGNUP_ENABLED=true` is active.
- The live `/signup` page shows the account form and keeps elite athlete accounts invitation-only.
- Confirmation and password-recovery links use the canonical domain; the test athlete invitation and recovery flows have been verified through Supabase Auth logs.
- Keep email confirmation enabled. Do not bypass confirmation to work around delivery problems.

## Athlete onboarding still needing owner input

- Use [ATHLETE-ONBOARDING-BRIEF.md](ATHLETE-ONBOARDING-BRIEF.md) to gather and verify the first athlete's details.
- Add the first real athlete's approved profile information and image.
- Invite that athlete from `/admin`, have them set a password, then enable access.
- Review and publish the profile only after the owner has checked the details.

## Product decisions before a broader launch

- Record the decisions in [PRODUCT-DECISIONS-BRIEF.md](PRODUCT-DECISIONS-BRIEF.md) before enabling these features.
- Payments: Stripe Connect account ownership, prices, refunds, cancellation terms and commission costs.
- Video: provider, link creation, recording policy and consent.
- Under-18 accounts: eligibility, guardian consent and safeguarding workflow.
- Operations: booking notifications, calendar integration, reminders, rescheduling, support and audit history.

Until those decisions are made, the site remains an unpaid early-access reservation service. No payment, video link or notification is implied by a booking.
