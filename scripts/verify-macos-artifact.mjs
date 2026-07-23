#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const asar = require('@electron/asar');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = path.resolve(process.argv[2] || path.join(root, 'electron-app/dist/mac-arm64/Folio.app'));
const mode = process.argv[3] || 'unsigned';
const resources = path.join(app, 'Contents/Resources');

const required = [
  path.join(app, 'Contents/MacOS/Folio'),
  path.join(resources, 'app.asar'),
  path.join(resources, 'app.asar.unpacked/lib/build/Release/spawn-helper'),
  path.join(resources, 'plugins/Anthropic.claude-code/extension/package.json'),
];
for (const item of required) {
  if (!fs.existsSync(item)) throw new Error(`Packaged artifact is missing ${item}`);
}

const asarEntries = new Set(asar.listPackage(path.join(resources, 'app.asar')));
if (!asarEntries.has('/lib/backend/electron-main.js')) throw new Error('app.asar has no Folio Electron entry point');

const lock = JSON.parse(fs.readFileSync(path.join(root, 'plugins.lock.json'))).plugins;
for (const id of Object.keys(lock)) {
  if (!fs.existsSync(path.join(resources, 'plugins', id, 'extension', 'package.json'))) {
    throw new Error(`Packaged artifact is missing locked plugin ${id}`);
  }
}

const binary = spawnSync('file', [path.join(app, 'Contents/MacOS/Folio')], { encoding: 'utf8' });
if (binary.status !== 0 || !binary.stdout.includes('arm64')) throw new Error(`Unexpected app architecture: ${binary.stdout || binary.stderr}`);

if (mode !== 'unsigned') {
  const signature = spawnSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], { encoding: 'utf8' });
  if (signature.status !== 0) throw new Error(`Signature verification failed:\n${signature.stderr}`);
}

console.log(`Verified Folio.app: arm64, ${Object.keys(lock).length} locked plugins, Electron entry point, terminal helper${mode === 'unsigned' ? '' : ', Developer ID signature'}.`);
