#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'electron-app/package.json')));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'plugins.lock.json')));
const declared = app.theiaPlugins;

if (lock.version !== 1 || JSON.stringify(Object.keys(declared).sort()) !== JSON.stringify(Object.keys(lock.plugins).sort())) {
  throw new Error('plugins.lock.json must contain exactly every plugin declared in electron-app/package.json');
}

const cache = process.env.FOLIO_VSIX_CACHE || path.join(os.homedir(), 'Library', 'Caches', 'Folio', 'vsix');
const pluginsDir = path.join(root, 'electron-app', app.theiaPluginsDir || 'plugins');
fs.mkdirSync(cache, { recursive: true });
fs.mkdirSync(pluginsDir, { recursive: true });

const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function cachedVsix(id, url, expected) {
  const target = path.join(cache, `${expected}.vsix`);
  if (fs.existsSync(target) && hash(target) === expected) return target;
  fs.rmSync(target, { force: true });
  console.log(`Downloading ${id}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${id}: ${response.status} ${response.statusText}`);
  const body = Buffer.from(await response.arrayBuffer());
  const actual = crypto.createHash('sha256').update(body).digest('hex');
  if (actual !== expected) throw new Error(`${id}: expected ${expected}, received ${actual}`);
  const temporary = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, body, { mode: 0o600 });
  fs.renameSync(temporary, target);
  return target;
}

for (const [id, url] of Object.entries(declared)) {
  const expected = lock.plugins[id];
  const destination = path.join(pluginsDir, id);
  const marker = path.join(destination, '.folio-vsix-sha256');
  if (fs.existsSync(marker) && fs.readFileSync(marker, 'utf8').trim() === expected) {
    console.log(`Verified ${id}`);
    continue;
  }
  const vsix = await cachedVsix(id, url, expected);
  const temporary = fs.mkdtempSync(path.join(pluginsDir, '.extract-'));
  const result = spawnSync('unzip', ['-q', vsix, '-d', temporary], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`Could not extract ${id}`);
  if (!fs.existsSync(path.join(temporary, 'extension', 'package.json'))) throw new Error(`${id}: VSIX has no extension/package.json`);
  fs.writeFileSync(path.join(temporary, '.folio-vsix-sha256'), `${expected}\n`);
  fs.rmSync(destination, { recursive: true, force: true });
  fs.renameSync(temporary, destination);
  console.log(`Installed ${id}`);
}

console.log(`Synchronized ${Object.keys(declared).length} checksum-locked plugins.`);
