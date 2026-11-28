/**
 * 小清神宝（DeliriumPal）SQLite 存储封装（M3 数据层）
 * 基于 Node 22 原生 node:sqlite（DatabaseSync），零外部二进制依赖。
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DB_FILE } from './identity.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SCHEMA_PATH = resolve(ROOT, 'schema', '0001_initial.sql');

export function openDatabase(dbPath) {
  const target = dbPath === ':memory:' ? ':memory:' : resolve(dbPath || resolve(ROOT, 'data', DB_FILE));
  if (target !== ':memory:') mkdirSync(dirname(target), { recursive: true });
  const db = new DatabaseSync(target);
  db.exec(readFileSync(SCHEMA_PATH, 'utf8'));
  return db;
}

export function listTableNames(db) {
  return db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((r) => r.name);
}

export function getAppSetting(db, key) {
  const row = db.prepare('SELECT value FROM app_setting WHERE key = ?').get(key);
  return row ? row.value : null;
}

export function setAppSetting(db, key, value) {
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO app_setting (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
    .run(key, String(value ?? ''), now);
}

export function openReadOnlyTrialDb(rootDir = ROOT) {
  const p = resolve(rootDir, 'research', 'delirium', 'delirium_trials_2026.sqlite');
  if (!existsSync(p)) return null;
  return new DatabaseSync(p, { readOnly: true });
}
