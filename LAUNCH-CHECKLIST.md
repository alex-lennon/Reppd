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
- Approved database-backed profiles, session setup, UK availability and reservation requests are live.
- Stripe Checkout and Connect payment flow are live and have been tested with the current development athlete account.
- Daily private video rooms and participant dashboard links are live and have been tested with a real booking.
- **Production call-consent status needs recheck:** local source has since disabled transcription and AI-note generation, but that change is not deployed. Do not claim that production calls are untranscribed until the matching server code and notices are deployed and verified.
- Production homepage and signup page return HTTP 200.
- Public production smoke checks cover the homepage, directory, policy pages, robots and sitemap; the health endpoint rejects unauthenticated requests.
- Post-payment recovery, local-time display, Daily-room retry, reminder scheduling and booking audit events are implemented. Transcript/finalize endpoints return `410` in current local source; production has not been updated.
- Buyer cancellation refunds 100% at least 24 hours before a call and 50% inside 24 hours; athlete cancellation or decline refunds 100%.

## Public signup now live

- Production `REPPD_PUBLIC_SIGNUP_ENABLED=true` is active.
- The live `/signup` page shows the account form and keeps elite athlete accounts invitation-only.
- Confirmation and password-recovery links use the canonical domain; the test athlete invitation and recovery flows have been verified through Supabase Auth logs.
- Keep email confirmation enabled. Do not bypass confirmation to work around delivery problems.

## Athlete onboarding still needing owner input

- Use [ATHLETE-ONBOARDING-BRIEF.md](ATHLETE-ONBOARDING-BRIEF.md) to verify the current athlete's approved profile information, image permission, pricing and availability.
- Review and publish the profile only after the owner has checked the details.

## Product decisions before a broader launch

- Safety: no minimum age, independent booking for minors, and a visible safeguarding/reporting contact at alexlennon1500@gmail.com.
- Operations: confirmation/reminder notifications, calendar downloads, no-show support, and refund/cancellation audit history are implemented. Rescheduling remains discretionary for support.
- Privacy, terms, consent and data-retention policy need legal review before public launch. Updated call-consent notices are currently local source only.

## Local call privacy change — not deployed

The current source issues Daily participant tokens without owner privileges or automatic transcription, removes transcript forwarding from the call page, and disables the transcript and summary endpoints. Booking and policy copy says calls are not recorded or transcribed and AI notes are unavailable. Verify these changes in a test deployment before publishing updated notices.

Before enabling transcription again, build a server-verified consent gate for both participants. First use a read-only Supabase query to count any existing raw transcripts, processing summaries and saved notes; review those records under the retention policy. Do not delete records or publish updated privacy claims based on an uninspected production database.

## Future AI-summary acceptance check

Only run this after the two-person consent gate has been implemented and deployed to a test environment. With a fresh paid confirmed booking, have both participants explicitly consent before transcription begins, then:

1. Buyer and athlete join the private call and speak for at least 30 seconds.
2. Leave the call from the Daily interface.
3. Confirm the booking dashboard shows `Your AI summary is being prepared`, then the generated summary.
4. Confirm the booking has `summary_status = 'ready'`, non-empty `summary_notes`, and a null `summary_transcript`.
5. Confirm an `audit_events` row exists with `event_type = 'summary_ready'` for that booking.

Confirm the call never transcribes before both participants agree, then verify the booking has `summary_status = 'ready'`, non-empty `summary_notes`, a null `summary_transcript`, and a matching `summary_ready` audit event. This requires a real participant call; do not create a paid booking for it without the owner's decision.

Payments and video are enabled for development. Supabase Auth now enforces a 12-character minimum password; the separate leaked-password check requires the Pro plan. Broader launch should wait for legal review, a test of the disabled-transcription behavior, and a complete consent-gated AI-summary test if that feature is re-enabled.
