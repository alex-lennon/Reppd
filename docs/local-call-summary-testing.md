# Local call-summary testing

The summary reader supports the raw OpenAI Responses API output format. Automated
tests run without credentials or network access:

```sh
npm run test:ai-summary
```

## Check real AI generation

Add `OPENAI_API_KEY` to the root `.env.local` file. Keep it server-only. Run:

```sh
npm run test:ai-summary:live
```

This sends a short synthetic running conversation to OpenAI. It does not create
bookings, write to the database, or send email. It uses the configured API account
and may incur a small API charge. Passing this check verifies AI generation, not
call transcription or the mobile screen.

## Run the app against the local API

Start the backend from the repository root:

```sh
npm run dev
```

In another terminal, start the mobile app for the iOS simulator:

```sh
cd mobile
EXPO_PUBLIC_REPPD_SITE_URL=http://localhost:3000 npx expo start --localhost --dev-client --port 8081
```

This overrides the API address for this development session without changing the
saved mobile environment. `localhost` here is for the iOS simulator, not a
physical phone. The existing Supabase settings still select the live database;
a local API does not isolate database writes.

## Full call verification still required

The local backend also needs `DAILY_API_KEY` and `DAILY_DOMAIN` for the existing
Reppd Daily account. Both participants need a confirmed, paid session and must
opt in to transcription. Do not create a real paid booking just to test this.
Use an approved test session/environment for the full check.

Check: both participants join, transcription starts only after both consent,
speech is captured, everyone leaves, notes become ready on the summary screen
and in Bookings. Check declined consent and summary-generation failure too.
The current finalize route can send a real runner email when notes are saved;
use test accounts for that verification.
