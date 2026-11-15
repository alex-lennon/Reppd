# Reppd development workflow

From the repository folder:

```sh
./scripts/reppd-dev status
./scripts/reppd-dev website
./scripts/reppd-dev ios
```

`website` runs the Next.js site locally. `ios` starts Expo in development-client mode on port 8083 and asks Expo to open the iOS simulator. The simulator app needs a matching Reppd development build installed; use `cd mobile && npx expo run:ios --device "iPhone 18 Pro"` for the first install or after native dependency/configuration changes. Keep the Metro terminal open while using the simulator.

## Git changes

- Check `./scripts/reppd-dev status` before starting. A dirty working tree means files are already changed; inspect them before switching branches or syncing.
- Stage only the files for the change you intend to save: `git add <paths>`, then review `git diff --cached` before committing.
- Commit before pushing. Git only pushes commits; uncommitted files stay local.
- If a branch is behind its upstream, sync only after saving your work. To rebase local commits and automatically stash tracked edits for one pull, run `git -c pull.rebase=true -c rebase.autoStash=true -c rerere.enabled=true pull`. Untracked files are not included in that automatic stash, so move or commit colliding untracked files first. These options are given per command because this checkout does not allow edits to `.git/config`.
- Rebase conflicts can be resolved once and Git will remember the resolution for later rebases.

Do not force-push shared branches. If Git reports a diverged branch, inspect `git status -sb` and `git log --oneline --left-right HEAD...@{upstream}` before deciding which commits belong on the remote.
