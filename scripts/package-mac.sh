#!/bin/bash

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODE="${1:-unsigned}"

case "$MODE" in
  unsigned|signed|notarize) ;;
  *) echo "Usage: $0 [unsigned|signed|notarize]" >&2; exit 2 ;;
esac

cd "$ROOT"
node scripts/check-toolchain.mjs
version="$(node -p "require('./electron-app/package.json').version")"

if [ "$(uname -s)" != "Darwin" ] || [ "$(uname -m)" != "arm64" ]; then
  echo "Folio's current release target requires Apple Silicon macOS." >&2
  exit 1
fi

if [ "$MODE" != "unsigned" ] && ! security find-identity -v -p codesigning | grep -q 'Developer ID Application'; then
  echo "No valid Developer ID Application identity is available in this keychain." >&2
  exit 1
fi

if [ "$MODE" = "notarize" ]; then
  missing=()
  for name in APPLE_ID APPLE_APP_SPECIFIC_PASSWORD APPLE_TEAM_ID; do
    [ -n "${!name:-}" ] || missing+=("$name")
  done
  if [ "${#missing[@]}" -ne 0 ]; then
    echo "Notarization requires: ${missing[*]}" >&2
    exit 1
  fi
fi

echo "Building Folio $version for macOS arm64 ($MODE)..."
yarn --cwd electron-app bundle:prod

builder=(../node_modules/.bin/electron-builder --mac dmg --arm64)
case "$MODE" in
  unsigned)
    export CSC_IDENTITY_AUTO_DISCOVERY=false
    builder+=(--config.mac.notarize=false)
    ;;
  signed)
    export CSC_IDENTITY_AUTO_DISCOVERY=true
    builder+=(--config.mac.notarize=false)
    ;;
  notarize)
    export CSC_IDENTITY_AUTO_DISCOVERY=true
    builder+=("--config.mac.notarize.teamId=$APPLE_TEAM_ID")
    ;;
esac

(cd electron-app && "${builder[@]}")

app="$ROOT/electron-app/dist/mac-arm64/Folio.app"
dmg="$ROOT/electron-app/dist/Folio-$version-arm64.dmg"
node scripts/verify-macos-artifact.mjs "$app" "$MODE"
if [ "$MODE" != "unsigned" ]; then
  codesign --verify --verbose=2 "$dmg"
fi
shasum -a 256 "$dmg"

if [ "$MODE" = "notarize" ]; then
  xcrun stapler validate "$app"
  xcrun stapler validate "$dmg"
  spctl --assess --type execute --verbose=2 "$app"
fi

echo "Artifact: $dmg"
