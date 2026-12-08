# Mobile training request candidate

This branch is development-only. No migration, payment, email, or production
configuration is required to test it. The mobile route is off by default. Do
not enable it in production or point a beta build at it without the separately
approved backend and verified client.

The proposed JSON POST endpoint is /api/mobile/training-requests. The account
comes from a verified Supabase bearer token and a current membership lookup.
Create accepts slug, key, note, and the last reviewed name, pence and weeks
(null for monthly). Only the authoritative active offer is saved. A changed
offer must be reloaded and reviewed. Creating a duplicate pending request
returns 200 with alreadyPending, not another request. Cancel accepts the
request ID and changes only that runner's pending request. A conflict requires
a fresh request list. No privileged key belongs in a client.

Run against isolated fixtures:

    REPPD_ACCOUNTS_ENABLED=true NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:4789 \
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-public SUPABASE_SECRET_KEY=fixture-server \
    NEXT_TELEMETRY_DISABLED=1 npm run build
    node tests/mobile-training-requests.cjs

The client should retain the current website fallback when the route isn't
available, keep unsent text on recoverable failures, and never retry a
possibly committed request automatically against a different endpoint.
