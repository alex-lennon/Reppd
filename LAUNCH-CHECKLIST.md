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
- **Production call consent schema is applied:** both participants' consent fields are present on production bookings. The current website/mobile code and updated notices are local only; deploy and run an owner-led call before claiming the full feature is live.
- Production homepage and signup page return HTTP 200.
- Public production smoke checks cover the homepage, directory, policy pages, robots and sitemap; the health endpoint rejects unauthenticated requests.
- Post-payment recovery, local-time display, Daily-room retry, reminder scheduling and booking audit events are implemented. Transcript/finalize endpoints now require both participants' consent, summarize in memory, and save notes; production code has not been updated.
- Buyer cancellation refunds 100% within one hour of booking and at least 24 hours before a call; inside 24 hours, up to £10 is paid to the athlete without REPPD commission, capped at the amount paid. Athlete cancellation or decline refunds 100%.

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

## Consent-gated AI notes — not deployed

The current source gives transcription permission only to a participant whose booking has both opt-ins recorded. Daily's transcription storage remains disabled; the app holds transcript snippets in memory, submits them after the call, stores only AI notes, and clears the raw transcript field. A read-only production count found zero raw transcript rows, zero processing summaries and zero saved notes on 2026-10-12. Updated privacy/terms copy explains the Daily/Deepgram and OpenAI processing.

Deploy the web/mobile code and notices, confirm Daily and OpenAI production credentials, then run the paid two-person acceptance check below. No real paid booking has been created for this check.

## Future AI-summary acceptance check

Only run this after deploying the two-person consent gate. With a fresh paid confirmed booking, have both participants explicitly consent before transcription begins, then:

1. Buyer and athlete join the private call and speak for at least 30 seconds.
2. Leave the call from the Daily interface.
3. Confirm the booking dashboard shows `Your AI summary is being prepared`, then the generated summary.
4. Confirm the booking has `summary_status = 'ready'`, non-empty `summary_notes`, and a null `summary_transcript`.
5. Confirm an `audit_events` row exists with `event_type = 'summary_ready'` for that booking.

Confirm the call never transcribes before both participants agree, then verify the booking has `summary_status = 'ready'`, non-empty `summary_notes`, a null `summary_transcript`, and a matching `summary_ready` audit event. This requires a real participant call; do not create a paid booking for it without the owner's decision.

Payments and video are enabled for development. Supabase Auth now enforces a 12-character minimum password; the separate leaked-password check requires the Pro plan. Broader launch should wait for legal review, a test of the disabled-transcription behavior, and a complete consent-gated AI-summary test if that feature is re-enabled.
