#!/bin/sh
set -eu

mobile_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
repo_dir=$(CDPATH= cd -- "$mobile_dir/.." && pwd)
backup_dir="$repo_dir/mobile-recovery-latest"

mkdir -p "$backup_dir"
rsync -a --delete \
  --exclude='.env.local' \
  --exclude='node_modules*' \
  --exclude='.expo' \
  --exclude='dist*' \
  --exclude='ios' \
  --exclude='android' \
  --exclude='.DS_Store' \
  "$mobile_dir/" "$backup_dir/"

cat > "$backup_dir/RECOVERY-NOTE.txt" <<'EOF'
Current recovery snapshot of the Expo app. Local credentials, dependencies, generated exports, and native build outputs are excluded.
Restore by copying this directory's contents back into mobile/ while preserving any newer local credentials and native build outputs.
EOF

printf 'Expo source snapshot updated at %s\n' "$backup_dir"
