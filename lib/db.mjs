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

/* ── v0.2.0：应急医院 TOP 1–3 与同源三评分输入（存 profile_facts，不改 schema）── */
export const EMERGENCY_HOSPITALS_KEY = 'emergency_hospitals_v2';
export const UNIFIED_SCORE_KEY = 'unified_score_inputs_v2';
export const JSON_FACT_KEYS = [EMERGENCY_HOSPITALS_KEY, UNIFIED_SCORE_KEY];
export const EMERGENCY_GROUP_KEYS = ['neuro_er', 'onc_metabolic', 'psych_palliative'];

export function readJsonFact(db, profileKey, factKey, fallback = null) {
  const row = db.prepare('SELECT fact_value FROM profile_facts WHERE profile_key = ? AND fact_key = ?').get(profileKey, factKey);
  if (!row) return fallback;
  try { return JSON.parse(row.fact_value); } catch { return fallback; }
}

export function writeJsonFact(db, profileKey, factKey, value, source = 'user') {
  db.prepare(`INSERT INTO profile_facts (profile_key, fact_key, fact_value, confirmed, source) VALUES (?, ?, ?, 1, ?)
    ON CONFLICT(profile_key, fact_key) DO UPDATE SET fact_value = excluded.fact_value, source = excluded.source`)
    .run(profileKey, factKey, JSON.stringify(value ?? null), source);
}

/** 规范化应急医院列表：只保留三组 key，按组内 rank 重排 1..n，每组至多 1 个首选且必须已勾选能力核验。 */
export function normalizeEmergencyHospitals(list) {
  if (!Array.isArray(list)) throw new Error('hospitals 必须为数组');
  const out = [];
  for (const g of EMERGENCY_GROUP_KEYS) {
    const items = list
      .filter((h) => h && h.group === g && String(h.name || '').trim())
      .map((h, i) => ({ ...h, rank: Number.isFinite(Number(h.rank)) ? Number(h.rank) : i + 1 }))
      .sort((a, b) => a.rank - b.rank);
    let primarySeen = false;
    items.forEach((h, i) => {
      const verified = Boolean(h.capabilityVerified);
      const primary = Boolean(h.isPrimary) && verified && !primarySeen;
      if (primary) primarySeen = true;
      out.push({
        id: String(h.id || `eh-${g}-${i + 1}`),
        group: g,
        rank: i + 1,
        name: String(h.name).trim(),
        dept: String(h.dept || ''),
        doctor: String(h.doctor || ''),
        phone: String(h.phone || ''),
        distance: String(h.distance || ''),
        capability: String(h.capability || ''),
        capabilityVerified: verified,
        isPrimary: primary,
        note: String(h.note || '')
      });
    });
  }
  return out;
}

/** 同源三评分输入：只接受已知字段，数值转 number，空值为 null（前端显示「待补」）。 */
export const UNIFIED_SCORE_FIELDS = [
  'cam_acute', 'cam_inattention', 'cam_disorganized', 'cam_loc',
  'nd_disorientation', 'nd_behavior', 'nd_communication', 'nd_illusions', 'nd_psychomotor',
  'rass', 'spo2', 'ca', 'na', 'qtc'
];
export function normalizeScoreInputs(inputs) {
  const src = inputs && typeof inputs === 'object' ? inputs : {};
  const out = {};
  for (const k of UNIFIED_SCORE_FIELDS) {
    const v = src[k];
    if (v === '' || v === null || v === undefined) { out[k] = null; continue; }
    const n = Number(v);
    out[k] = Number.isFinite(n) ? n : null;
  }
  if (src.savedAt) out.savedAt = String(src.savedAt);
  return out;
}

/** readSubject 扩展：返回档案的 v0.2 结构化扩展字段。 */
export function readSubjectExtras(db, profileKey) {
  return {
    emergencyHospitals: readJsonFact(db, profileKey, EMERGENCY_HOSPITALS_KEY, []) || [],
    scoreInputs: readJsonFact(db, profileKey, UNIFIED_SCORE_KEY, null)
  };
}
