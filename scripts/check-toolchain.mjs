#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const expected = fs.readFileSync(path.join(root, '.nvmrc'), 'utf8').trim().replace(/^v/, '');
const actual = process.versions.node;

if (actual !== expected) {
  console.error(`Folio builds require Node ${expected}; this process is Node ${actual}.`);
  console.error('Run `nvm install && nvm use` from the repository root, then retry.');
  process.exit(1);
}

console.log(`Toolchain OK: Node ${actual}`);
