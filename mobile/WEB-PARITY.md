# Live web → iPhone parity

Reference: www.reppd.xyz at `b6f83176ad4224b8e51757de9e41b4dd6f2f6140`, verified December 27 Eastern (includes offline workout text files, runner shortcuts, and coach inbox). This is a development checklist, not a claim about an installed build. **Fixture** = verified in an isolated browser rendering of React Native screens, not signed iOS. **Partial** = some native behavior; list the test or gap. **Web** = an explicit handoff, not native parity. **Missing** = no equivalent confirmed.

| Live website surface | App state | Remaining parity or verification |
| --- | --- | --- |
| Home, athlete directory, search, approved athlete profiles and call prices | Fixture | Verify actual iPhone layout, assets, navigation and accessibility. |
| A specific athlete’s fixed and monthly training offers, price, sample week and pending state | Native listing/details; request flow behind a development flag | Runner can send a reviewed offer and optional note through the protected candidate API. Default is website handoff until separately approved backend and signed-device validation. |
| Calendar, week navigation, explicit dates/times and local timezone | Fixture | Verify longer date sequences, slot lost/retry, and accessibility on device. |
| Reserve/book checkout, free or paid, success and payment status | Partial | Native reserve/payment paths exist. Exact runner-scoped status read, live-refreshed payment eligibility, closed booking messaging and list participant checks tested in fixture; verify age/supervision, profile prerequisites, zero-price registration, Stripe authentication, retry/idempotency and receipts in sandbox. No real charges. |
| Bookings for runner/athlete, cancellation/refunds, reschedule, calendar, prep/video/notes | Partial | Native booking details show participant, local times, payment/refund, booking notes, proposed time and join timing. On iOS 17+, confirmed bookings can open the system calendar editor without reading calendars; older iOS, Android and web use the original calendar download route. Booking details include the existing support and safety routes; a runner can open a no-show email draft for a confirmed session after its start (only booking reference and UTC date, no automatic send). Cancellation/reschedule and summary use specific web routes; coach confirm/decline uses the web list. Native booking mutations and device verification remain. |
| Upcoming confirmed Calls and 15-minute join window | Fixture + Web media | Authenticated video-room handoff still needs sign-in continuity and real device-media QA. Existing mobile video token currently requires paid status and is not equivalent for free sessions. |
| Call transcription consent, summary and exports | Missing in app | Existing mobile consent/token routes need scoped parity checks; native media/consent/summary not yet verified. |
| Runner active Training Plans and request statuses | Fixture | Pending cancellation has a confirmation step in development; accepted requests remain unchanged. Default is website handoff. Signed-device testing and backend approval remain. |
| Approved workouts, status, note, metrics and coach reply | Native, fixture | Test persistence and network failure on iPhone. Next-workout and across-week coach reply shortcuts are native. |
| Offline download of a shared workout week | Native file-share integration, fixture tested | Verify iPhone Save to Files, opening the saved copy in airplane mode, and cancelling then retrying the share sheet. Only the selected approved week’s workout instructions are exported. |
| Coach offer setup (multiple fixed choices, monthly setup), accept/decline and linked draft | Partial / Web | Native read-only requests and plan lists with exact accepted-request links. Web resolves the linked draft, active plan or new builder; Offer setup remains web-only. Explicit accept/decline and linked draft creation have separate disabled development paths; store builds reject both flags. |
| Coach templates and AM/PM builder, Edit/Continue draft, copy empty week | Partial / Web | Coaches can inspect saved draft, template and active plan schedules. An existing unpublished runner draft can be edited natively (name, duration, Monday start date, support days, and AM/PM workouts); every session must load, and the existing authenticated draft revision RPC rejects stale/approved drafts. Explicit cancel/reload protects typed edits. Coaches can jump directly to any visible week, including later workouts that must be removed explicitly before shortening a plan. Existing exact web editor remains available. Workouts can be copied locally to a different empty week without overwriting; only explicit private draft save persists the copy. Owned reusable templates can be loaded and explicitly replace the local draft name, duration and workouts, preserving the runner, date and support period. A disabled development-only accepted-request flow can verify the linked plan, then explicitly create an empty private draft or open an existing unlocked draft. The separate backend candidate must be approved before enablement; store builds reject the flag. Free-standing drafts/templates, sending previews/approvals and signed-device recovery remain. |
| Coach previews and approves weeks, email delivery, check-ins, workout replies and general notes | Partial / Web | Active-plan check-in queue and creating, editing and removing replies are native. The coach inbox groups unanswered shared check-ins across loaded active plans, routes each reply to the exact plan, and retries unavailable plans without clearing a draft on another plan. Past replies remain in each plan; the workspace loads up to 50 plans with the website fallback for older plans. Flagged development feature, off by default: active-plan general coach notes can be edited or cleared via an authenticated atomic RPC, with exact coach and runner checks, no private notes in URLs and no email. The RPC is not deployed; the native note editor stays hidden until the explicit flag is enabled after separate backend approval. Existing website plan management remains available. Signed-device inbox and note QA, previews and sending weeks remain. |
| Sign up, verify, complete profile, sign in/reset/update, sign out | Partial | Email sign-in returns to Bookings, Calls or Training Plans when started there, including after required profile setup. Going to signup or password help and back to login retains that tab; signup with an immediate session also returns there after setup. Email callbacks remain unchanged and need real-iPhone verification, as does provider parity. |
| User settings/profile, change email, runner preferences, auth/privacy | Partial / Web | Native account and reset; account details refresh on return to the tab or by explicit refresh (e.g. after an athlete invite converts an existing account). Failed or mismatched account reads hide the athlete-only shortcut and can be retried. Direct web Settings, web Account for owner tools, athlete workspace for athlete accounts. Preference editing, invite redemption and email changes remain web-only; verify the signed-device browser session. |
| Permanently delete account | Native screen + existing authenticated endpoint | Explicit typed confirmation; fixture only. Real disposable-user retention/deletion QA is a gate. |
| Athlete profile/edit/media/publish and approval, sessions, availability, days off | Web | Missing native coach settings and publishing path. |
| Athlete payouts, booking notifications, earnings | Web / missing | Existing mobile payout and device token endpoints require sandbox parity verification; no real payments or push sends in fixtures. |
| Owner commission, athlete/buyer search and roles, profile review, single-use invite link | Web / missing | Native commission-only panel is a separate development flag (off by default) using the scoped disabled API candidate at `5e29609fe787919b76eba83839a56700f1b50dd0`; owner access verified by server, no profile/Stripe/invite data. Existing web Account fallback stays. Native account lists, approval and current no-email single-use links are still web-only. Do not substitute the legacy email invitation action. |
| Athlete invite acceptance for existing/new account | Web / missing | Match short-lived link and verified account continuation without inventing roles or exposing tokens. |
| Terms, safety, support/feedback, privacy | Account links → Web | Account opens Support, Safety, Privacy and Terms without requiring sign-in, using the same public site pages. Native feedback and real-device browser return are not yet verified. Marketing-only final submission/prelaunch are website-specific surfaces unless Alex wants them in the app. |
| App Store packaging, signed build/device QA, accessibility, test team and listing | Blocked for full verification | Apple app and bundle ID are verified, but linking the existing Expo project, signing, TestFlight upload, and device QA are still pending. Do not create duplicate projects or ship a web wrapper. |

No website code, production DB data, or payment setting was changed for this milestone.


## In-app training request validation

The iPhone build setting `EXPO_PUBLIC_REPPD_NATIVE_TRAINING_REQUESTS`
defaults off. The separate service candidate
`codex/reppd-mobile-training-requests-api` at
`193b6a2ce65b3a2ee118f5866bda2788950c9862` independently defaults off.
Do not point a device or public beta at an enabled production service before
approval. No training payment or live message is part of this flow.

For an isolated browser check, compile both the backend candidate and the Expo
web export with the Supabase origin `http://127.0.0.1:4761` and a synthetic
key; set the Expo site's origin to that same loopback address. Use
`REPPD_TRAINING_REQUESTS_BACKEND=/path/to/compiled-api` with
`node scripts/test-calls-training.cjs /path/to/isolated-web-export`.
The harness runs the real local training request route against synthetic data.
Also run with a flag-off export (clear the Expo cache when changing flags) and without a backend to confirm the website
handoffs. Test real iPhone retry, background/foreground and pending cancellation
against isolated accounts before any production release.

## Owner commission development

The owner-only panel uses `EXPO_PUBLIC_REPPD_NATIVE_OWNER_COMMISSION=true`
only in an isolated development export and the separate API candidate
`codex/reppd-mobile-owner-commission-api` at
`5e29609fe787919b76eba83839a56700f1b50dd0` with
`REPPD_NATIVE_OWNER_COMMISSION_ENABLED=true`. Both are off by default.
The TestFlight worker guard rejects the native flag while unreleased.
The existing general owner dashboard API is not used because its GET also
refreshes Stripe state and returns invitation and athlete data.
Do not enable either flag in a hosted or store build without the required
backend review, isolation, approval and device tests.

Run `scripts/test-owner-commission.cjs` with a loopback Expo web export.
Without `REPPD_OWNER_COMMISSION_BACKEND`, it expects the flag off and no
owner request. To exercise the native feature, set that variable to the
installed disposable backend candidate checkout and use a flag-on Expo
export; the harness starts a local Next dev server with synthetic Auth and
PostgREST. The numbers are website-parity totals, not an independent audit
of realized revenue; missing or zero historical fees use the existing
website estimate. Owner management and athlete invitations remain web-only.
