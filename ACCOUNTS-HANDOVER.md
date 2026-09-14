# Account and email handover

Reppd uses the separate Supabase project `REPPD Website` (`vimkqydfggdagwriwrkl`, London) for the live Next.js service. The older Expo project and database are unchanged.

## Live account features

- Runner signup, email confirmation, password login, password recovery, logout and protected dashboards.
- Runner name editing and athlete profile, sessions, weekly availability and date-off management.
- Owner-only invitations, athlete access enablement and profile approval.
- Public signup is enabled for runners. Athlete accounts remain invitation-only.
- Public pages show only approved database-backed profiles.

## Email configuration

- Supabase Auth sends through Resend custom SMTP.
- Sender: `noreply@auth.reppd.xyz`.
- Production site URL and callbacks use `https://www.reppd.xyz`.
- Confirmation, invitation and reset templates use Supabase's generated `{{ .ConfirmationURL }}`.
- A test invitation and password-recovery flow were completed and verified in Supabase Auth Logs.

## Owner workflow

1. Invite an athlete from `/admin`.
2. Wait for the athlete to confirm the invitation and set a password.
3. Enable athlete access for the confirmed account.
4. Have the athlete complete a private draft and upload a permitted photo.
5. Review and approve the profile before publication.

Use [ATHLETE-ONBOARDING-BRIEF.md](ATHLETE-ONBOARDING-BRIEF.md) for the information required from the first real athlete. The owner account is `alex.e.lennon@icloud.com`.

## Future milestones

Bookings now have Stripe Checkout and Connect wiring, but payments are not live until the payment migration, keys, webhook and athlete onboarding are completed. Video links, recording or transcription, under-18 safeguards, calendar integration, reminders, rescheduling, support and audit history remain intentionally gated. See [LAUNCH-CHECKLIST.md](LAUNCH-CHECKLIST.md).

## Verification

`npm run typecheck`, `npm run build` and `node --test tests/*.test.ts` pass for the current source. Database policy and booking-security checks were run against the separate project with test records rolled back.
