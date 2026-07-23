# Releasing Folio for macOS

The primary release is an Apple Silicon DMG. The build is intentionally split into
three contracts: reproducible source inputs, optional Developer ID signing, and
credentialed Apple notarization.

## Reproducible inputs

- Node is exactly the version in `.nvmrc` (currently 22.14.0).
- Yarn is 1.22.22 and `yarn.lock` is installed with `--frozen-lockfile`.
- Every VSIX URL is versioned in `electron-app/package.json` and its bytes are
  pinned by SHA-256 in `plugins.lock.json`.
- `scripts/sync-plugins.mjs` verifies cached and downloaded VSIX bytes before
  extracting them. Set `FOLIO_VSIX_CACHE` to choose a disposable or shared cache.
- The application icon is committed output from `logomark.svg`; regeneration
  requires `rsvg-convert` and macOS `iconutil`.

From a clean checkout:

```bash
nvm install
nvm use
yarn install --frozen-lockfile
yarn test
yarn package:mac
```

`yarn package:mac` never reads a credential file and never prompts. It produces an
unsigned local artifact at `electron-app/dist/Folio-0.1.0-arm64.dmg`, then verifies
the app architecture, Electron entry point, all 29 locked plugins, and the packaged
terminal helper.

## Signing

If a valid `Developer ID Application` identity is already available in the macOS
keychain, run:

```bash
yarn package:mac:signed
```

This signs and verifies the app and DMG but deliberately disables notarization. It does not
request, export, or persist Apple credentials.

## Notarization gate

Notarization is an external release-authority step. It requires all of:

- a valid `Developer ID Application` certificate and private key in the keychain;
- `APPLE_ID`;
- `APPLE_APP_SPECIFIC_PASSWORD`;
- `APPLE_TEAM_ID`.

With those values supplied explicitly in the process environment, run:

```bash
yarn package:mac:notarized
```

The script fails before building if a required input is absent. A successful run
must also pass stapler validation for both the app and DMG and Gatekeeper assessment
for the app. Publishing the DMG and creating a GitHub release remain deliberate
human actions.

## Primary smoke test

Install by copying `Folio.app` from the DMG into a disposable directory, not over an
existing installation. Launch it with a disposable Electron user-data directory and
a synthetic workspace, then verify:

1. Folio opens the selected folder.
2. The integrated terminal starts in that folder and can create a sentinel file.
3. The Claude Code sidebar loads from the packaged extension.
4. With a valid Claude session, Claude reads and edits a synthetic file in the folder.

The first three checks exercise local package integration. The fourth is an external
authentication/service witness: do not turn a missing or expired Claude login into a
source-code workaround.
