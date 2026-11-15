<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Reppd local launch workflow

- When asked to open the website, run `./scripts/reppd-dev website` from the repository root.
- When asked to open Reppd in Device Hub, run `./scripts/reppd-dev ios` from the repository root and confirm the Expo server is ready and the app appears in the iPhone simulator. Keep the server process running while the simulator is in use.
- If Expo dependencies are missing, restore them with `cd mobile && npm ci`. Metro must ignore `node_modules.icloud-duplicates-backup`; it is a duplicate dependency backup, not an app source directory.
- For Git work, inspect the current branch and worktree before syncing. Never discard local changes unless the user explicitly asks for that cleanup, and stage only files selected for the requested change.
