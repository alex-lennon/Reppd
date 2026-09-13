# Account milestone

## Isolation

No changes were made to the existing Supabase project or its records. GitHub's earlier default branch contains an Expo app and a Supabase client; its checked-in environment template has placeholders, so it does not prove which project is connected or whether anyone uses it.

Separate project created with user approval: REPPD Website, vimkqydfggdagwriwrkl, eu-west-2 (London), under the Reppd organization. Provider quoted amount 0 monthly. account_foundation migration applied. .env.local contains its URL and publishable key, and accounts are enabled for local testing. No secret/service-role key was added.

The new code uses separate members/session_types/weekly_availability tables. It is enabled only in the ignored local environment while authentication is tested. Never point it at the older database without a separate review.

## Implemented locally

- Signup, confirmed-email callback, password login, password recovery, logout, protected dashboard.
- Runner name editing; athlete bio editing, session creation/removal, recurring UK availability creation/removal.
- Server identity checks and owner-scoped writes; draft database restrictions prevent self-promotion or another user's access.
- Honest unavailable state when no database is configured. No pretend successful accounts or saved data.

## Before enabling accounts

1. DONE: separate London project and cost approved by the owner.
2. DONE: database/accounts-schema.sql applied via remote migration API as account_foundation. Security advisor returned no lints. Transactional role tests passed for default runner role despite forged metadata, prevention of role edits, rejection of runner-created sessions, athlete session/availability writes, overlapping-window rejection and cross-user reads. All test records rolled back.
3. Configure .env.local using .env.example. Use a publishable key only; do not add a service role key to browser code.
4. Local settings verified in the dashboard: email signup and Confirm email are enabled. Production uses Site URL https://www.reppd.xyz, custom Resend SMTP, and live callback URLs; local callback URLs remain allowed. Complete one final production confirmation/recovery click-through before public launch.

5. DONE: owner tools include a pending-invitation status panel, so unconfirmed athlete accounts can be tracked without exposing admin credentials.
6. Invite elite athletes from the owner-only `/admin` screen. It sends a Supabase invitation through Resend; the invite callback opens password setup, and the owner can then enable athlete access for the exact verified account. Set the server-only `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`) in each deployed environment. Public signup always creates runners.
7. Password recovery is implemented; the callback accepts both PKCE codes and one-time token hashes. Confirm one newest live reset link before enabling public signup, then decide the under-18 account/guardian flow.
8. Connect approved athlete records to the public directory; it still uses fictional preview data.

Bookings, date-specific availability exceptions, video, payments and summaries remain future milestones. Session edits currently use remove/add; do not permit removal of referenced sessions once bookings are added. Commission processing costs remain undecided.

## Verification

Production build and TypeScript checks passed before connection. Node validation tests pass for session durations, integer-pence prices, invalid prices, weekdays and reversed/equal/invalid time windows. Database access policies are now tested against the separate project as above. Email confirmation and end-to-end browser authentication still require verification. Do not describe this milestone as live or production-ready.

Docs used: https://supabase.com/docs/guides/auth/server-side/creating-a-client and https://supabase.com/docs/guides/auth/server-side/advanced-guide .
