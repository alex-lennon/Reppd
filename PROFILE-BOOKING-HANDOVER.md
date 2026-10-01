# Athlete profiles and reservation calendar

Implemented 12 September 2026 in the existing Next.js website. Uses only REPPD Website (`vimkqydfggdagwriwrkl`); the older database is unchanged.

## What works

- Athlete dashboard: public name, bio, location, introduction, events, achievements and private photo upload (JPG/PNG/WebP, no application size limit).
- Profiles start as drafts. Submission requires the key fields and an uploaded photo. Only the owner can approve publication. Editing profile content returns it to draft and hides it until reapproved.
- Athlete session creation/editing/removal with 15, 30 and 60 minute durations and exact pence prices. Sessions referenced by reservation history cannot be deleted.
- Weekly availability creation/editing/removal and individual dates off. Existing reservations are not silently changed by schedule edits.
- Public homepage, directory and profiles read approved database records. Fictional sample athletes are no longer published. With no approved athletes, the site shows an honest empty state.
- Public calendar shows four weeks at a time, within a 60-day booking horizon, with 24 hours minimum notice. All displayed times use Europe/London, including summer-time changes.
- Choose a time before login. Login/signup links preserve the selection; the time is not held until the reservation is submitted.
- Logged-in members submit paid reservations through Stripe Checkout. Bookings are confirmed immediately; the athlete can cancel or decline, and paid cancellations are refunded automatically. Daily video links appear in the participant dashboard and confirmed reservations can be downloaded as calendar events.
- Database locks and exclusion constraints prevent overlaps. A person cannot book as a runner while already scheduled as an athlete. Prices and session details are copied into each reservation to preserve history.

## Owner access

The confirmed account `alex.e.lennon@icloud.com` has a row in `site_admins`, assigned after the owner explicitly identified that email. Log in, open My account, then Athlete approvals (or `/admin`). The owner can give an existing member athlete access, review pending profiles, approve publication, or return a profile to draft.

No real athletes were invented, approved or contacted. One persistent test athlete account was created for invitation and recovery verification; it has not been approved or published as a real profile.

## Release limits

This is an early-access development reservation system. Stripe payment wiring and Daily video rooms are configured and have been tested with the current athlete account. There is no minimum age, and privacy, terms and safety guidance are published in the site footer. Users should check their account for reservation updates; confirmation/reminder delivery, no-show support and refund/audit handling are implemented. Rescheduling remains discretionary for support.

Public signup is live for runner accounts (`REPPD_PUBLIC_SIGNUP_ENABLED=true` in Vercel Production); elite athlete accounts remain invitation-only. Resend custom SMTP is configured for the Supabase project, and production email callbacks use `https://www.reppd.xyz`. The test invitation and recovery flows have been verified through Supabase Auth logs. Do not disable email confirmation to work around delivery. Existing confirmed accounts can log in.

Search indexing remains disabled while the roster is being prepared.

## Verification

- TypeScript and production build passed during implementation; run again after any changes.
- `node --test tests/*.test.ts`: validation, safe return URLs, pence formatting and UK clock-change checks.
- `tests/booking-security.sql`: transaction-only tests with a rollback. Passed draft/profile and session privacy, role restrictions, price mismatches, reservation creation, duplicate prevention, cancellation release, cross-user privacy, athlete confirmation, blocked dates, historical session protection, profile reapproval and BST/GMT offsets.
- Local browser: public empty state, protected-dashboard redirect, calendar date/time selection, exact price and login return link. A temporary local sample calendar was removed before release.
- Authenticated profile uploads and the full browser reservation journey still need an account-based check. Automatic approval review rejected persistent known-password test users in the production database; rollback tests were used instead. Do not claim this was a complete signed-in browser test.
- Supabase advisors: mutation RPCs are not callable anonymously. `available_slots` intentionally allows anonymous execution and returns only free timestamps for approved athletes; privileged reservation/admin RPCs authenticate and authorize internally. These intentional SECURITY DEFINER endpoints generate advisor warnings. Leaked-password protection was reported disabled; no paid plan change was made.

## Configuration

Production and Preview Vercel settings were added for the new database URL, publishable key, accounts enabled flag, canonical site URL `https://www.reppd.xyz`, and the server-only Supabase secret used for invitations. Existing Expo variables were preserved.

Supabase Site URL is `https://www.reppd.xyz`. Production confirmation and password-recovery callbacks for the live domain were added to its allow list; existing local and legacy Vercel callback URLs were preserved. The callback accepts both PKCE codes and one-time token hashes.

Remote schema migrations: `athlete_profiles_and_reservations`, `restrict_reservation_mutations`, `avoid_cross_role_calendar_conflicts`. `database/athlete-booking-schema.sql` contains the resulting additive schema; it is a reference, not an idempotent script to rerun against the configured database.

Documentation consulted: [private storage](https://supabase.com/docs/guides/storage/buckets/fundamentals), [storage access rules](https://supabase.com/docs/guides/storage/security/access-control), and the installed Next.js data-fetching, Server Actions and Route Handler guides.
