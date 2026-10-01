# REPPD mobile release follow-ups

The native discovery, reservation, and payment paths are prepared in the codebase. These items need owner or external-service follow-through before the mobile release can be treated as live.

## Test environment progress

- A separate Supabase project named `reppd mobile test` is active in `eu-west-2`; it is separate from `REPPD Website`.
- Applied the account foundation, athlete and booking schema, booking permissions, Stripe payment schema, native reservation idempotency, and native payment-attempt migrations to the test project. No live Supabase project was changed.
- The owner reports adding `reppd://auth/callback` to the test Auth redirect allowlist. Confirm confirmation and password-recovery email links return to the app during testing.
- The test database has no athlete or session seed data yet. No users, bookings, or Stripe connected accounts were copied from production.
- The matching test website/API and Stripe test-mode configuration are still needed before reservations and PaymentSheet can be tested end to end. Do not point the app at the live website with test-project credentials.

## Product decisions

- **Video calls:** The mobile app continues to open the existing REPPD call page. Native Daily calls need a supported integration with this Expo SDK before they can replace that handoff.
- **Call transcription consent:** The local source now disables live transcription and AI summaries, removes the one-person booking checkbox, and updates the call, booking, privacy, terms, and safety copy. These edits are not live. Deploy the code and matching public pages together before advertising that calls aren't transcribed. Before re-enabling notes, add a consent gate that records agreement from both participants before transcription starts. Review any already-stored raw transcript rows in the database before promising that transcripts are not retained; this workspace cannot inspect production data.
- **Reservation cleanup timing:** A native reservation stops accepting payment after 30 minutes. The current maintenance schedule runs daily, so an abandoned time slot may stay blocked until the next run. Decide whether to change the schedule or accept that delay.

## Owner-run release checks

- **Private build setup:** The project now has EAS development, preview, and production profiles in `mobile/eas.json`. The workspace could not install `expo-dev-client` because network access is disabled. Run `npx expo install expo-dev-client` from `mobile/` when package access is available, then sign in/link the Reppd EAS project, set the permanent iOS bundle ID and Android package name, and add test-only values to the EAS `preview` environment. Do not use the ignored local `.env.local` as the release environment; it may point at production.
- **Native account links:** The mobile app now supports in-app email confirmation and password recovery through the `reppd://auth/callback` PKCE deep link, with website fallbacks. Add that URL to the test Supabase Auth redirect allowlist and verify its email templates before testing. No Supabase Auth settings were changed.
- **Test backend:** Create or identify a separate Supabase/Vercel test environment and Stripe test-mode configuration. No cloud resources were created and no live site/database was changed during this preparation.
- **Existing call data:** Before publishing the updated privacy notice, use a read-only count to find any saved transcript or generated-note rows. Keep existing notes intact unless a retention decision says otherwise; inspect and handle any raw transcripts under the current retention policy.

  ```sql
  select
    count(*) filter (where summary_transcript is not null) as raw_transcripts,
    count(*) filter (where summary_status = 'processing') as processing_notes,
    count(*) filter (where summary_notes is not null) as saved_notes
  from public.bookings;
  ```

- Apply `database/native-reservation-idempotency.sql` first, then `database/native-payment-attempts.sql` to a separate test Supabase project. Review the shared website changes and test them before deciding whether to apply them to production.
- Deploy the matching website API, payment actions, webhook, and maintenance changes to the test website after the database functions are available.
- Configure and verify Supabase email-confirmation and password-recovery redirects for `reppd://auth/callback` in the test project; use the website fallback until that is done.
- Build a native iOS/Android development build and verify an authenticated reservation, Stripe PaymentSheet return, webhook-confirmed paid status, and cancellation/refund behavior with a test booking.
- Verify the configured maintenance schedule and run an end-to-end paid call flow with both participants before enabling release builds. Confirm that calls work without transcription and that the UI makes the current AI-notes pause clear.
