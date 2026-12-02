# Expo app recovery copies

The Expo project is under `mobile/`. Two source snapshots sit outside that directory so cleaning or replacing `mobile/` does not remove the app source:

- `mobile-recovery/` is the pre-parity checkpoint.
- `mobile-recovery-latest/` mirrors the current source and configuration.

Refresh the latest snapshot at any time with `sh mobile/scripts/snapshot-source.sh`.

Both omit `node_modules`, native build folders, generated exports, and `.env.local`. Restore by copying the chosen snapshot contents into `mobile/`, then recreate `.env.local` from `mobile/.env.example` and reinstall dependencies with `npm install` from `mobile/`.
