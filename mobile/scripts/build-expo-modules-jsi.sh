#!/bin/bash

# ExpoModulesJSI's CocoaPods script puts nested Xcode build products next to
# its sources in node_modules. Keep those products in normal local DerivedData
# so File Provider metadata cannot break Xcode's code-sign step.
set -euo pipefail

: "${PODS_TARGET_SRCROOT:?PODS_TARGET_SRCROOT is required}"
: "${DERIVED_FILE_DIR:?DERIVED_FILE_DIR is required}"

upstream_script="${PODS_TARGET_SRCROOT}/scripts/build-xcframework.sh"
expected_line='DERIVED_DATA_PATH="${BUILD_ROOT}/.DerivedData"'

if ! grep -Fq "$expected_line" "$upstream_script"; then
  echo "ExpoModulesJSI build script changed; update the DerivedData relocation wrapper." >&2
  exit 1
fi

patched_script="$(mktemp "${PODS_TARGET_SRCROOT}/scripts/.build-xcframework.XXXXXX.sh")"
trap 'rm -f "$patched_script"' EXIT

sed 's|^DERIVED_DATA_PATH="${BUILD_ROOT}/.DerivedData"$|DERIVED_DATA_PATH="${EXPO_CUSTOM_DERIVED_DATA_PATH:-${BUILD_ROOT}/.DerivedData}"|' \
  "$upstream_script" > "$patched_script"

EXPO_CUSTOM_DERIVED_DATA_PATH="${DERIVED_FILE_DIR}/ExpoModulesJSI-DerivedData" \
  bash "$patched_script" "$@"

# The final xcframework is copied back into node_modules. Remove Finder metadata
# that File Provider may attach there before the outer app build signs it.
xattr -dr com.apple.FinderInfo "${PODS_TARGET_SRCROOT}/Products/ExpoModulesJSI.xcframework" 2>/dev/null || true
