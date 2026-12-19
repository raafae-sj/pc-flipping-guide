import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyLedger } from './ledger.js';

export const defaultPath = () => process.env.FLIP_DATA ?? fileURLToPath(new URL('../data/ledger.json', import.meta.url));

export function loadLedger(path = defaultPath()) {
  if (!existsSync(path)) return emptyLedger();
  const data = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(data.parts) || !Array.isArray(data.builds) || !Array.isArray(data.overheads)) {
    throw new Error(`${path} is not a valid ledger file`);
  }
  return data;
}

/** Write atomically: a crash mid-write can never leave a half-written ledger. */
export function saveLedger(ledger, path = defaultPath()) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(ledger, null, 2) + '\n');
  renameSync(tmp, path);
}
