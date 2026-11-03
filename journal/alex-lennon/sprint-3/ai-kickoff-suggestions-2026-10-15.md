# AI kickoff suggestions — Alex Lennon — Sprint 3 — 2026-10-15

AI-generated suggestions only. Alex has not endorsed these as personal goals, beliefs, reflections, or decision thresholds. The human journal contains Alex's own answers separately.

## Student-supplied kickoff input

- Longer-term goal: “get the app publoshed and get 5 athletes onboard”
- Sprint 3 challenge: “Making the app ready to publish”
- Current uncertainty: “Store / review readiness”
- Reachable groups: “Both groups”
- Professional-athlete alternative: “currently pro athletes offer their services via whatsapp dms and instagram stories”
- Amateur-athlete alternative: “they just book from instagrzm dm and bank transfer”
- No project partner.

## Sources inspected

- Local working copy: `mobile/app.json` has app name `REPPD`, iOS bundle identifier `com.alexlennon.reppd-mobile`, and an EAS project ID. Its Android section has no `package` value.
- Local working copy: `mobile/eas.json` has a `production` build profile and an empty `submit.production` object. The development, preview, and simulator profiles currently specify the production Supabase URL. This needs an intentional environment check before any test build is used with accounts, bookings, or payments.
- Local working copy: `mobile/app.config.js` uses an environment variable for the Apple Pay merchant identifier.
- These mobile configuration files are modified or untracked in the local workspace. Their present contents establish configuration state only; they do not establish authorship, a successful build, a TestFlight upload, store setup, or a review result.
- Official guidance: Apple says submissions need required metadata and a selected build, and reviewers need app details, tested devices, external service information, and working demo accounts for account-based features. [Apple complete-review guidance](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review) and [Apple submission steps](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app).
- Official guidance: Expo says EAS Submit uploads binaries but does not manage store listings; iOS TestFlight processing and public App Store release are separate stages. [Expo app-store submission guide](https://docs.expo.dev/deploy/submit-to-app-stores/) and [EAS Submit configuration](https://docs.expo.dev/submit/eas-json/).
- Official Google Play guidance: first release setup includes a listing and review preparation; some newer personal developer accounts have testing requirements. [Google Play release guidance](https://support.google.com/googleplay/android-developer/answer/9859348?hl=en-GB).
- GitHub repository content remains inaccessible through the connected GitHub tool (404); Slack content is not accessible in this session.

## AI-suggested kickoff answers

### 1. Decision or challenge and uncertainty

Student-stated challenge: make the app ready to publish. Student-stated uncertainty: store and review readiness. AI framing to consider: choose the first platform to release, then determine whether a real build, required listing and privacy information, reviewer access, and core athlete booking flow are ready for that platform.

### 2. Reach and alternatives

Student-stated reach: both amateur and professional athletes. The student reports that professional athletes currently offer services through WhatsApp DMs and Instagram Stories, and amateur athletes book through Instagram DMs and bank transfer. These are interview-context claims supplied by Alex, not independently verified observations.

### 3. Smallest observable test

AI suggestion: start with iOS as a working assumption because the local app config has an iOS bundle identifier, while no Android package identifier appears in the inspected config. Prepare an iOS release candidate, confirm the production/test data environment first, upload it to TestFlight, and have one reachable professional athlete and one amateur athlete attempt their critical tasks from fresh installs. Record whether the build processes, each person completes the relevant path, and every blocker. TestFlight processing demonstrates upload and install readiness; it does not establish App Store approval. If the intended first platform is Android, redo this checklist for Google Play and add the missing package identity and submission setup.

### 4. Suggested pre-set decision thresholds

These are proposed thresholds for Alex to accept, change, or reject before testing:

- Persist toward submitting the chosen platform if the release build processes successfully, one athlete from each group completes the agreed core task without a critical blocker, and the store record has no missing required submission items.
- Pivot the sprint work toward the highest-impact blocker if the build processes but either audience cannot complete the agreed task or store setup is incomplete.
- Pause public release and live booking tests if the build uses an unintended production data/payment environment, reviewer access cannot be provided safely, or a privacy, safety, or payments issue remains unresolved.

### 5. AI help and personal verification

AI could map current app configuration against official submission checklists, draft a manual test script, explain build or submission errors, and review candidate store text. Alex should verify the selected store and account, production versus test environment, current store-console requirements, the binary on a physical device, and the complete signup-to-booking experience. Alex should be able to explain the parts of the authentication, payment, and video-call flow that are needed for review.

### 6. Meaningful progress toward the longer-term goal

AI suggestion: define publishing progress as a release candidate reaching a named, observable store milestone (for example, a processed TestFlight build followed by submission for review). Define athlete onboarding as five professional athletes with complete profiles and real availability that can be booked, if “five athletes” means supply-side athletes. A signup or verbal yes alone would not show that the marketplace supply is usable.

## AI-suggested priority pair

- Technical capability: produce a safe release candidate for the first chosen platform, install it from the store's test channel on a physical device, and personally explain how you checked the critical account, booking, payment, and call paths.
- Entrepreneurial judgment: learn whether athletes who currently coordinate through social DMs can complete a bookable Reppd profile and whether an amateur can move through the intended booking path. Treat one or two attempts as usability evidence, not proof of broad demand.

## Open assumptions

- The first launch platform is unknown; iOS is only a working assumption based on the local config.
- “Five athletes” is assumed to mean five professional athletes who can accept bookings.
- Store account ownership, certificates, required privacy declarations, submission metadata, and review status were not inspected.
- No user test, build, upload, or store submission was performed in this session.
