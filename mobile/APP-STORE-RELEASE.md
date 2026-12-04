# REPPD iPhone release

Website reference at kickoff: `d9f1aed1befcdeedd036ffe78499c96b19cc8e27`, the Dec 4 production release. Before changing shared behavior, verify the current Vercel deployment. This branch is for the native app; no changes to the live web deployment are implied.

## Starting point, 4 December 2026

- Native Expo SDK 57 and React Native 0.86. Existing screens: discovery, athlete profiles, availability/booking, bookings, checkout, account and password flows. EAS development, preview and production profiles exist. No verified App Store Connect record, iOS bundle ID or EAS project ID was found in source; don't guess existing ownership or identifiers.
- Current palette is off-white with red/lime accents and only three tabs; live web uses black/white with olive booking accents and has Calls and Training Plans in addition. Bring the visual language and workflows over natively without packaging the website in a bare browser shell.
- Native training offers, request management, approved weeks and workout check-ins are not present in the starting screens. Calls depend on a website handoff. Neither iOS device/Xcode build nor store account access has been verified. The available cloud environment is Linux.
- First clean install failed because the mobile lockfile lacked Expo dev-client and related entries. Repair and validate package-lock, then typecheck, verify resolved Expo config and bundle for iOS before native signing. A JS export is not a native archive.
- Use isolated mobile test Supabase and test booking/payment data. Verify callback routing for signup and reset, account role and invitations, account deletion within the app, private workout visibility, booking calendar and refund-safe test payment, and real-device rendering before uploading an App Review build. Training offers stay request-only; don't enable training charges.
- Confirm existing Apple Developer and Expo accounts before choosing new IDs. The owner must control enrollment, agreements, fees and sign-in handoffs. Keep Apple credentials and secrets out of source and chat. Never test by making real bookings or charges.

## Before submission

Verify [Apple's App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [current upload requirements](https://developer.apple.com/app-store/submitting/), [account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/), and actual app behavior before answering privacy disclosures and age rating. Use a dedicated, working App Review demo account with only synthetic data; use current device screenshots and an accurate listing. [Expo upload instructions](https://docs.expo.dev/submit/ios/) cover App Store Connect upload; that is not the same as submitting for review, approval, or releasing. Verify the public listing only after Apple review and publication.
