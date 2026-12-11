# REPPD iPhone listing draft

Not submitted. Check the language and screenshots against the exact signed build before entering anything in App Store Connect. Keep the existing app record; this draft does not propose a rename, territory change, price change, or release.

## Store copy

**Subtitle:** Running calls & training plans

**Promotional text:** Find an athlete, book a one-to-one running call, and keep up with shared workouts and coach feedback.

**Description:**

Find runners to learn from and book a one-to-one call for advice on your training, racing, or goals.

Explore training plans and coaching on athlete profiles. If your coach shares a plan with you, see your workouts week by week, log your sessions, and read their feedback. Save a text copy of a shared week to keep the workout instructions handy offline.

Use REPPD to see upcoming calls and track your bookings. Some actions, including joining a call, open the REPPD website.

**Keywords:** running,coaching,workouts,runner,race,fitness,training,athlete,endurance,5k,10k

**Support URL:** https://www.reppd.xyz/support

**Privacy policy URL:** https://www.reppd.xyz/privacy

## Screenshots and review access

1. Capture the signed app on a supported iPhone display. Start with athlete discovery, then an athlete's call and training offers, the Training Plans week view, and a workout check-in showing a synthetic coach reply. Check Apple's current [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications) and device classes for this build; only add iPad captures if supported and required.
2. Use synthetic training plans, notes, bookings, and test profiles. Do not include any private data or show a mock web export as an iPhone screen. Do not advertise native video, native coach editing, a native training request button, or automatic billing unless the exact uploaded build supports those actions.
3. Provide secure review access through the App Review Information fields, not this repository. Use dedicated demo accounts with non-sensitive seeded data, a shared week and an example check-in; confirm login is reliable and that review access does not depend on expiring invitation links, third-party login, a real payment, or a live runner or coach. If demonstrating a time-gated call, give the reviewer a reproducible way to see it without booking or charging a real person. If deletion is tested, keep the reusable demo account separate from the disposable deletion account.
4. Draft reviewer note, to complete and validate on device: “In Training Plans, use the supplied runner account to open the shared week and select a workout. You can check in, read a coach reply, and save shared workout instructions as text. From Account you can access help, privacy, and account deletion. The Calls screen displays eligible sessions; the call itself opens REPPD's website. Training plan requests are request-only.” Supply any verified demo prerequisites in App Store Connect.

## Evidence to gather before answering Apple’s questions

- **Data and purposes:** Trace the actual release build and its first- and third-party services. Start with email/name and account identifiers; workout distance, duration, pace and check-in notes; coach replies and uploaded content; booking records and payment status; and any on-device or provider diagnostics. These are candidates, not completed disclosures. Verify what is sent, which party handles and retains it, whether it is linked to an account, and actual purposes. Stripe PaymentSheet does not establish what the complete service collects or retains; verify card handling separately. Confirm call media/transcription, device IDs/push, and analytics against real release configuration and providers before making claims. Do not infer “no tracking” or “no collection” from a fixture.
- **Age rating and safety:** Check the real account age rules, person-to-person communication, exercise content and user-generated content visible to users. Confirm safety/reporting and moderation behavior, any age restrictions, and actual in-app or web actions before answering the questionnaire. Do not invent a rating or claim child-safety controls are present without testing.
- **Payments and functionality:** Keep existing payment behavior; do not enable training charges for the listing. Test native account deletion, login, device accessibility, web handoffs, bookings/payments in an isolated environment, and the actual review environment before submitting.
- **External services and comparison:** List only services used by the signed release, starting with confirmed auth/data, payment and call providers. Compare approved notes and label with current Support and Privacy pages, the signed archive’s privacy manifest, and observed behavior. Do not include keys, login details, or real account identifiers.

References: [App information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/), [version fields](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/), [Apple privacy disclosures](https://developer.apple.com/app-store/app-privacy-details/), [App Review](https://developer.apple.com/app-store/review/guidelines/).
