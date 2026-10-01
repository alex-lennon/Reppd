# REPPD mobile

Expo and React Native app for iOS and Android. Athlete profiles, availability, reservations and payment status use the existing Reppd services. Stripe PaymentSheet handles card entry in the app; the server remains responsible for creating payment intents and confirming payment from Stripe webhooks.

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Add the Supabase project URL and publishable key. Keep secret and service-role keys out of this app.
3. Run `npm install`, then `npm run start` from this directory.
4. Use an Expo development build for native Stripe PaymentSheet. Expo Go does not include the native Stripe module.

The Expo app scheme is `reppd://`. Native sign-up email confirmation and password recovery return through `reppd://auth/callback` using PKCE. Add that callback URL to the Supabase Auth redirect allowlist before testing; the screens retain a website fallback until the native redirect is configured. See [Supabase native deep linking](https://supabase.com/docs/guides/auth/native-mobile-deep-linking).

## Private device build

The EAS build profiles are in `eas.json`. They separate internal preview builds from production builds. The development and preview profiles use EAS's `preview` environment; configure those variables with a dedicated test Supabase project and test website deployment before building. Do not point them at production for the first booking/payment test.

Before the first device build:

1. From this directory, install the SDK-matched native development client with `npx expo install expo-dev-client`.
2. Sign in to the Reppd Expo account with `npx eas-cli login`, then link this app to its EAS project with `npx eas-cli init`.
3. Set unique iOS bundle and Android package identifiers in `app.json`. Choose them to match the Reppd app-store identities; they cannot be guessed safely.
4. In the Supabase test project, allow `reppd://auth/callback` under Auth redirect URLs and verify confirmation/recovery email links preserve that destination. In the EAS `preview` environment, set `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `EXPO_PUBLIC_REPPD_SITE_URL` to test-environment values.
5. Once the test database migrations and matching server code are deployed to that test environment, create the private build with `npx eas-cli build --profile development --platform ios` or `--platform android`.

Install the resulting build on a device and verify sign-in, reservation creation, Stripe test payment, webhook-confirmed paid status, and cancellation/refund before preparing a store release. EAS development builds are for internal testing and are not app-store releases.

## Booking boundaries

The app can browse approved athletes, show public session types and availability, create reservations, and collect payment through Stripe PaymentSheet. The server uses the authenticated account and current session price; the app never decides whether a payment succeeded. Bookings and payment status refresh from Supabase after the Stripe webhook updates them.

Before enabling native reservations, apply `database/native-reservation-idempotency.sql` first, then `database/native-payment-attempts.sql` to a separate test Supabase project. The payment migration references the native reservation table. Deploy the matching web API and webhook changes to the test website first. Native sign-up, email confirmation and password recovery are implemented, but require the Supabase Auth redirect allowlist and email templates described above; use the website fallback until those settings are verified. Video calls continue to open on the website; a supported native Daily/Expo integration is still a separate release requirement. Call transcription and AI notes are disabled until REPPD can collect and verify consent from both participants. Review existing stored transcript data before updating any deployed privacy notice.

Keep checkout reconciliation, refunds, participant video access and notification/audit workflows on the server. A native reservation stops accepting payment after 30 minutes, but the current scheduled cleanup runs daily, so its time slot may remain unavailable until cleanup runs. A more frequent scheduler is needed for timely background release. A development build and real authenticated booking/payment flow are still required to verify the full experience on a device.

Set `EXPO_PUBLIC_REPPD_SITE_URL` to the canonical site URL if a different site environment is needed.
