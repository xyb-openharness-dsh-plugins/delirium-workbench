import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, getAppSetting, setAppSetting, openReadOnlyTrialDb } from '../lib/db.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function isUnsafeRootDir(dir) {
  const p = String(dir || '').trim().replace(/\/+$/, '');
  if (!p) return true;
  if (p === '/' || p === '/tmp' || p === '/private/tmp') return true;
  if (/^\/Users\/[^/]+$/.test(p)) return true;
  if (/^\/Users\/[^/]+\/(Desktop|Downloads)$/i.test(p)) return true;
  if (/^[A-Za-z]:\\(Users\\[^\\]+)?(\\(Desktop|Downloads))?$/i.test(p)) return true;
  const home = (process.env.HOME || '').replace(/\/+$/, '');
  if (home && (p === home || p === `${home}/Desktop` || p === `${home}/Downloads`)) return true;
  return false;
}

export function openStore(dbPath) {
  return openDatabase(dbPath);
}

export function getSetting(db, key) {
  return getAppSetting(db, key);
}

export function setSetting(db, key, value) {
  return setAppSetting(db, key, value);
}

export function openTrialSnapshotDb(rootDir = ROOT) {
  return openReadOnlyTrialDb(rootDir);
}
