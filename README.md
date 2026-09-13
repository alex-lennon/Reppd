# REPPD

## Current milestone — 13 September 2026

The live site at [www.reppd.xyz](https://www.reppd.xyz) includes database-backed athlete profiles, owner approval, session and availability management, and an unpaid reservation calendar. Supabase Auth uses Resend custom SMTP and production callbacks on the canonical domain. Read [PROFILE-BOOKING-HANDOVER.md](PROFILE-BOOKING-HANDOVER.md) and [LAUNCH-CHECKLIST.md](LAUNCH-CHECKLIST.md) for current setup, testing and remaining launch dependencies. Public signup remains closed until one fresh confirmation or recovery link is verified end to end. Public pages display only approved real profiles.

The Stage 1 notes below are retained as historical project context and no longer describe the current functionality.

---

# Historical Stage 1 notes

The following notes describe the original prototype and are retained for context. They do not describe the current live service.

A responsive Next.js + TypeScript frontend for a UK elite endurance-running consultation marketplace.

## Run

Requires Node.js 20.9 or later and npm. This project was built with Node 24.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3000. For a production check, run `npm run build`, then `npm start`. Run `npm run typecheck` for TypeScript validation.

## Structure

- `app/`: homepage, athlete directory, athlete profiles, signup, login, not-found page and shared styling.
- `components/`: navigation, athlete cards, discovery controls, consultation selection and demo forms.
- `lib/athletes.ts`: typed, fictional athlete and consultation data. Prices are stored in integer pence for later payment integration.
- `public/images/`: supplied wordmark and locally stored stock imagery.
- Fonts are installed locally through Fontsource, so the browser does not contact Google Fonts.

## Stage 1 behaviour

Public browsing requires no account. Three fictional profiles have their own shareable routes under `/athletes/`. Search, event filters, price/name sorting and clear-filter empty states work. Each profile offers three selectable consultation products with updated duration, price and discussion topics.

Signup and login validate form fields but never transmit or persist them. Success messages explicitly explain that no account was created or authenticated. Password reset is an explanatory preview only. There are no credentials, cookies, payment requests or backend connections. Search-engine indexing is disabled for this prototype.

## Next stages — after Stage 1 review

1. Review the visual direction, profile layout and consultation presentation.
2. Add Supabase accounts, database and access rules; athlete application/manual approval and real profiles.
3. Implement booking availability and collision-safe reservations, then Stripe Connect payments and the 80/20 split.
4. Add connected calendars, video calls, recording/transcription consent, session notes and operational admin tools.
5. Complete launch testing and deploy to Vercel. Build the Expo mobile app against the same backend later.

The order can be adjusted after review. No Stripe, calendar, video or AI transcription work has begun. The live booking flow must choose a time before requiring an account. Manual athlete approval is mandatory. Avoid permanent customer/athlete account splits: approved athletes should gain additional capabilities on the same account.

## Context and important boundaries

This stage follows the current build brief and the relevant product context in “Define Business Requirements.” UK elite endurance runners only; professional employment is not an eligibility requirement. REPPD approves every real athlete. Prices and durations are chosen by athletes. The brand is near-black/warm off-white with restrained deep red: experimental discovery, simple transactional screens.

The supplied logo is preserved as received and displayed using a CSS crop. Replace with an authorised transparent/vector master when available. Stock photography must be replaced with permissioned athlete imagery before launch. Demo names and achievements are invented and do not describe the pictured people. There are no fabricated reviews or live verification claims.

## Image sources

- Supplied REPPD wordmark: user asset, `REPPD LOGO.png`.
- Hero / illustrative track runner: [Hannah Coleman, Unsplash](https://unsplash.com/photos/man-running-on-outdoor-track-UFs5bKHgo4U), [licence](https://unsplash.com/license).
- Illustrative female runner: [Ketut Subiyanto, Pexels](https://www.pexels.com/photo/young-ethnic-sportswoman-running-in-park-4428986/), [licence](https://www.pexels.com/license/).
- Illustrative marathon runner: [RUN 4 FFWPU, Pexels](https://www.pexels.com/photo/man-running-in-a-marathon-10168167/), [licence](https://www.pexels.com/license/).

These photos illustrate a prototype and do not imply endorsement or partnership.
