import { randomUUID } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DB_FILE } from '../lib/identity.js';
import { openStore, getSetting, setSetting, isUnsafeRootDir } from './store.js';
import { seedDemoIfEmpty } from './demo.js';
import { readBootstrap, synthId, trialMatch as queryTrials } from './readmodels.js';
import {
  resolveMineruToken,
  saveMineruToken as persistMineruToken,
  defaultTokenFile,
  importFiles,
  extractWithMineru
} from './mineru.js';
import { extractObservationCandidates } from './extract.js';
import { writeJsonFact, readSubjectExtras, normalizeEmergencyHospitals, normalizeScoreInputs, EMERGENCY_HOSPITALS_KEY, UNIFIED_SCORE_KEY } from '../lib/db.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const ENTRY_KINDS = ['workup', 'lab', 'treatment', 'question', 'hospital', 'report', 'doc', 'mind', 'emergency_hospitals', 'unified_score'];

export class Workbench {
  constructor({ root, dbPath, tokenFile, env } = {}) {
    this.root = root ? resolve(root) : ROOT;
    this.dbPath = dbPath || join(this.root, 'data', DB_FILE);
    this.tokenFile = tokenFile || defaultTokenFile();
    this.env = env || process.env;
    this.db = openStore(this.dbPath);
    seedDemoIfEmpty(this.db);
  }

  close() {
    try { this.db.close(); } catch {}
  }

  bootstrap() {
    return readBootstrap(this.db, ROOT);
  }

  trialMatch(keyword = '') {
    return queryTrials(keyword, ROOT);
  }

  listProfiles() {
    return this.db.prepare('SELECT profile_key AS profileKey, name, tag, is_demo, created_on AS createdOn FROM subjects ORDER BY rowid').all();
  }

  createProfile({ name, tag = '', facts = {} } = {}) {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('name 不能为空');
    const profileKey = `delirium-user-${Date.now()}-${randomUUID().slice(0, 6)}`;
    const today = new Date().toISOString().slice(0, 10);
    const meta = {
      stageLabel: String(tag || '自建档案 · 新建'),
      subtypeNote: String(facts.conditionNote || '待补充 CAM 四要素、Nu-DESC/RASS 客观表现与可逆器质诱因排查记录'),
      preferInterventional: false
    };
    this.db.prepare(`INSERT INTO subjects (profile_key, name, tag, meta_json, action_plan_json, is_demo, created_on) VALUES (?, ?, ?, ?, ?, 0, ?)`)
      .run(profileKey, cleanName, String(tag || '自建档案'), JSON.stringify(meta), JSON.stringify(['配置本机专用资料目录并录入 CAM 四要素、Nu-DESC/RASS 观察记录与 SpO₂/血糖/电解质/用药变更清单']), today);

    for (const [fk, fv] of Object.entries(facts || {})) {
      const val = String(fv ?? '').trim();
      if (!val) continue;
      this.db.prepare(`INSERT OR IGNORE INTO profile_facts (profile_key, fact_key, fact_value, confirmed, source) VALUES (?, ?, ?, 1, 'user')`)
        .run(profileKey, fk, val);
    }
    return { ok: true, profileKey, is_demo: 0 };
  }

  addEntry(profileKey, kind, data = {}) {
    const exists = this.db.prepare('SELECT profile_key FROM subjects WHERE profile_key = ?').get(profileKey);
    if (!exists) throw new Error(`档案不存在: ${profileKey}`);
    const today = new Date().toISOString().slice(0, 10);

    if (kind === 'workup') {
      const res = this.db.prepare(`INSERT INTO delirium_workups (profile_key, recorded_on, category, title, cam_elements, rass_note, motor_pattern, trigger_factor, medication_review, result_summary, status_label, source, is_private) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(
          profileKey, data.date || today, data.category || 'CAM四要素与可逆诱因排查', data.title || '',
          data.cam_elements || '', data.rass_note || '', data.motor_pattern || '', data.trigger_factor || '',
          data.medication_review || '', data.result || '', data.status || '已确认', data.source || '本机录入', data.is_private ? 1 : 0
        );
      return { ok: true, id: synthId('workup', res.lastInsertRowid) };
    }
    if (kind === 'lab') {
      const code = String(data.code || 'spo2');
      const def = this.db.prepare('SELECT unit, ref_range FROM metric_defs WHERE code = ?').get(code) || {};
      const val = Number(data.value);
      if (!Number.isFinite(val)) throw new Error('检验数值无效');
      const res = this.db.prepare(`INSERT INTO lab_results (profile_key, code, value, unit, measured_on, org, method, ref_range, drug_note, source, is_private) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(profileKey, code, val, data.unit || def.unit || '', data.date || today, data.org || '本院', data.method || '录入', data.refRange || def.ref_range || '', data.drugNote || '', data.source || '手工录入', data.is_private ? 1 : 0);
      return { ok: true, id: synthId('lab', res.lastInsertRowid) };
    }
    if (kind === 'treatment') {
      const res = this.db.prepare(`INSERT INTO treatments (profile_key, kind, start_on, end_on, title, category, detail, safety_note, status_label, org, is_private) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(profileKey, data.kind || 'cause_correction', data.date || today, data.endDate || data.date || today, data.title || '', data.category || '可逆诱因纠正', data.detail || '', data.safetyNote || '', data.status || '已记录', data.org || '本机录入', data.is_private ? 1 : 0);
      return { ok: true, id: synthId('treatment', res.lastInsertRowid) };
    }
    if (kind === 'question') {
      const res = this.db.prepare(`INSERT INTO questions (profile_key, asked_on, body, status_label, is_private) VALUES (?, ?, ?, ?, ?)`)
        .run(profileKey, data.date || today, data.text || '', data.status || '待问医生', data.is_private ? 1 : 0);
      return { ok: true, id: synthId('question', res.lastInsertRowid) };
    }
    if (kind === 'hospital') {
      const res = this.db.prepare(`INSERT INTO hospitals (profile_key, name, role_label, note) VALUES (?, ?, ?, ?)`)
        .run(profileKey, data.name || '', data.role || '', data.note || '');
      return { ok: true, id: synthId('hospital', res.lastInsertRowid) };
    }
    if (kind === 'report') {
      const res = this.db.prepare(`INSERT INTO reports (profile_key, title, reported_on, report_type, status_label, source, is_private) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(profileKey, data.title || '', data.date || today, data.type || '检验报告', data.status || '已整理', data.source || '本机录入', data.is_private ? 1 : 0);
      return { ok: true, id: synthId('report', res.lastInsertRowid) };
    }
    if (kind === 'doc') {
      const res = this.db.prepare(`INSERT INTO docs (profile_key, title, file_path, mime_type, created_on, is_private) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(profileKey, data.title || '', data.filePath || '', data.mimeType || 'text/plain', data.date || today, data.is_private ? 1 : 0);
      return { ok: true, id: synthId('doc', res.lastInsertRowid) };
    }
    if (kind === 'mind') {
      const res = this.db.prepare(`INSERT INTO mind_entries (profile_key, kind, author_role, recorded_on, body, impact, is_private) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(profileKey, data.kind || 'feel', data.role || '照护者', data.date || today, data.text || '', data.impact || '', data.is_private ? 1 : 0);
      return { ok: true, id: synthId('mind', res.lastInsertRowid) };
    }
    if (kind === 'emergency_hospitals') {
      const hospitals = normalizeEmergencyHospitals(data.hospitals);
      writeJsonFact(this.db, profileKey, EMERGENCY_HOSPITALS_KEY, hospitals, 'user');
      return { ok: true, hospitals };
    }
    if (kind === 'unified_score') {
      const inputs = normalizeScoreInputs({ ...(data.inputs || {}), savedAt: data.inputs?.savedAt || today });
      writeJsonFact(this.db, profileKey, UNIFIED_SCORE_KEY, inputs, 'user');
      const savedLabs = [];
      for (const l of Array.isArray(data.labsToSave) ? data.labsToSave : []) {
        const code = String(l.code || '');
        const val = Number(l.value);
        const def = this.db.prepare('SELECT unit, ref_range FROM metric_defs WHERE code = ?').get(code);
        if (!def || !Number.isFinite(val)) continue;
        const res = this.db.prepare(`INSERT INTO lab_results (profile_key, code, value, unit, measured_on, org, method, ref_range, drug_note, source, is_private) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`)
          .run(profileKey, code, val, def.unit || '', l.date || today, '统一评分', '同源评分录入', def.ref_range || '', '', '统一评分保存');
        savedLabs.push({ id: synthId('lab', res.lastInsertRowid), code, value: val });
      }
      return { ok: true, inputs, savedLabs };
    }
    throw new Error(`不支持的记录类型: ${kind}`);
  }

  readSubject(profileKey) {
    const s = this.db.prepare('SELECT profile_key AS profileKey, name, tag, is_demo FROM subjects WHERE profile_key = ?').get(profileKey);
    if (!s) return null;
    return { ...s, ...readSubjectExtras(this.db, profileKey) };
  }

  setPrivacy(profileKey, kind, id, isPrivate) {
    const val = isPrivate ? 1 : 0;
    const strId = String(id || '');
    const mSynth = strId.match(/^([a-z]+)-(\d+)$/);
    if (mSynth) {
      const tableMap = {
        workup: 'delirium_workups', lab: 'lab_results', treatment: 'treatments',
        question: 'questions', report: 'reports', doc: 'docs', mind: 'mind_entries'
      };
      const tbl = tableMap[mSynth[1]];
      if (!tbl) throw new Error(`不支持隐私寻址的类型: ${mSynth[1]}`);
      const rowid = Number(mSynth[2]);
      const info = this.db.prepare(`UPDATE ${tbl} SET is_private = ? WHERE profile_key = ? AND rowid = ?`).run(val, profileKey, rowid);
      if (!info.changes) throw new Error('未找到对应记录');
      return { ok: true, id: strId, isPrivate: Boolean(val) };
    }
    throw new Error(`无效隐私寻址 id: ${strId}`);
  }

  exportProfile(profileKey) {
    const data = this.bootstrap();
    const prof = data.profiles[profileKey];
    if (!prof) throw new Error(`档案不存在: ${profileKey}`);
    return {
      profileKey: prof.profileKey,
      name: prof.name,
      tag: prof.tag,
      meta: prof.meta,
      workups: prof.workups,
      labs: prof.labs,
      treatments: prof.treatments,
      questions: prof.questions.filter((q) => !q.is_private),
      reports: prof.reports,
      mind: prof.mind.filter((m) => !m.is_private)
    };
  }

  getDataDir() {
    return { dir: getSetting(this.db, 'data_dir') || this.root, persisted: Boolean(getSetting(this.db, 'data_dir')) };
  }

  setDataDir(dir) {
    if (isUnsafeRootDir(dir)) {
      return { ok: false, error: '拒绝主目录、桌面、下载根目录或 /tmp，请选择专用子目录' };
    }
    const clean = resolve(String(dir));
    setSetting(this.db, 'data_dir', clean);
    return { ok: true, dir: clean };
  }

  mineruStatus() {
    const resolved = resolveMineruToken({ tokenFile: this.tokenFile, env: this.env });
    if (!resolved) {
      return { ok: true, configured: false, masked: '未配置', source: 'none', path: this.tokenFile };
    }
    const tail = resolved.token.slice(-4);
    return { ok: true, configured: true, masked: `****${tail}`, source: resolved.source, path: this.tokenFile };
  }

  saveMineruToken(token) {
    const res = persistMineruToken(token, { tokenFile: this.tokenFile });
    if (!res.saved) return { ok: false, error: res.reason };
    return this.mineruStatus();
  }

  mineruImport({ profileKey, filename, mime = 'text/plain', size = 0 } = {}) {
    const res = importFiles([{ name: filename, size }], {});
    if (res.rejected.length) return { ok: false, error: res.rejected[0].reason || '文件不支持或超限' };
    const batchId = `batch-${Date.now()}-${randomUUID().slice(0, 6)}`;
    this.db.prepare(`INSERT INTO import_batches (batch_id, profile_key, filename, mime_type, byte_size, channel, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', 'pending', ?)`)
      .run(batchId, profileKey, filename, mime, Number(size) || 0, new Date().toISOString());
    return { ok: true, batchId, status: 'pending' };
  }

  mineruExtractLocal({ batchId, profileKey, text = '' } = {}) {
    const raw = String(text || '');
    const extracted = extractObservationCandidates(raw);
    const today = new Date().toISOString().slice(0, 10);
    const cands = [];
    for (const item of extracted) {
      const p = item.payload || item;
      if (!p.metricCode) continue;
      const id = `cand-${randomUUID().slice(0, 8)}`;
      this.db.prepare(`INSERT INTO import_candidates (id, batch_id, profile_key, metric_code, value_raw, unit_raw, occurred_at, source_locator, confidence, channel, in_use) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'local', 0)`)
        .run(id, batchId, profileKey, p.metricCode, String(p.valueRaw), p.unitRaw || '', p.occurredAt || today, item.sourceLocator || p.sourceLocator || '', item.confidence || 0.9);
      cands.push({ id, metricCode: p.metricCode, valueRaw: String(p.valueRaw), unitRaw: p.unitRaw || '', occurredAt: p.occurredAt || today, channel: 'local', in_use: 0 });
    }
    this.db.prepare(`UPDATE import_batches SET channel = 'local', status = 'extracted' WHERE batch_id = ?`).run(batchId);
    return { ok: true, batchId, candidates: cands };
  }

  async mineruCloudExtract({ batchId, profileKey, filename, contentBase64 = '' } = {}) {
    const resolved = resolveMineruToken({ tokenFile: this.tokenFile, env: this.env });
    if (!resolved) {
      return { ok: false, kind: 'NO_TOKEN', error: '未配置 MinerU Token（NO_TOKEN）' };
    }
    try {
      const buf = Buffer.from(String(contentBase64 || ''), 'base64');
      const ext = String(filename || 'report.pdf').split('.').pop()?.toLowerCase() || 'pdf';
      const cloudRes = await extractWithMineru(buf, ext, { token: resolved.token });
      if (!cloudRes || cloudRes.status === 401 || cloudRes.kind === 'UNAUTHORIZED') {
        return { ok: false, kind: 'UNAUTHORIZED', error: 'MinerU Token 鉴权失败（UNAUTHORIZED）' };
      }
      if (!cloudRes.ok) {
        return { ok: false, kind: cloudRes.kind || 'CLOUD_ERROR', error: cloudRes.error || '云端解析失败' };
      }
      const extracted = extractObservationCandidates(String(cloudRes.markdown || ''));
      const today = new Date().toISOString().slice(0, 10);
      const cands = [];
      for (const item of extracted) {
        const p = item.payload || item;
        if (!p.metricCode) continue;
        const id = `cand-${randomUUID().slice(0, 8)}`;
        this.db.prepare(`INSERT INTO import_candidates (id, batch_id, profile_key, metric_code, value_raw, unit_raw, occurred_at, source_locator, confidence, channel, in_use) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'cloud', 0)`)
          .run(id, batchId, profileKey, p.metricCode, String(p.valueRaw), p.unitRaw || '', p.occurredAt || today, item.sourceLocator || p.sourceLocator || '', item.confidence || 0.85);
        cands.push({ id, metricCode: p.metricCode, valueRaw: String(p.valueRaw), unitRaw: p.unitRaw || '', occurredAt: p.occurredAt || today, channel: 'cloud', in_use: 0 });
      }
      this.db.prepare(`UPDATE import_batches SET channel = 'cloud', status = 'extracted' WHERE batch_id = ?`).run(batchId);
      return { ok: true, batchId, candidates: cands };
    } catch (e) {
      return { ok: false, kind: e?.code || 'CLOUD_ERROR', error: e.message || '云端解析异常' };
    }
  }

  mineruVerify({ batchId, profileKey, candidateIds = [] } = {}) {
    let inserted = 0;
    let conflicts = 0;
    const now = new Date().toISOString();
    for (const cid of candidateIds) {
      const c = this.db.prepare('SELECT * FROM import_candidates WHERE id = ? AND profile_key = ?').get(cid, profileKey);
      if (!c) continue;
      const numVal = Number(String(c.value_raw).replace(/^[<>]=?\s*/, ''));
      const dup = this.db.prepare('SELECT rowid FROM lab_results WHERE profile_key = ? AND code = ? AND measured_on = ? AND value = ?')
        .get(profileKey, c.metric_code, c.occurred_at || now.slice(0, 10), numVal);
      if (dup) {
        this.db.prepare(`INSERT INTO import_conflicts (batch_id, profile_key, metric_code, value_raw, occurred_at, reason, created_at) VALUES (?, ?, ?, ?, ?, '同档案同指标同日同值重复', ?)`)
          .run(batchId || c.batch_id, profileKey, c.metric_code, c.value_raw, c.occurred_at || '', now);
        conflicts++;
      } else if (Number.isFinite(numVal)) {
        this.addEntry(profileKey, 'lab', {
          code: c.metric_code,
          value: numVal,
          unit: c.unit_raw,
          date: c.occurred_at || now.slice(0, 10),
          source: `MinerU(${c.channel})`
        });
        this.db.prepare('UPDATE import_candidates SET in_use = 1 WHERE id = ?').run(cid);
        inserted++;
      }
    }
    return { ok: true, inserted, conflicts };
  }
}
