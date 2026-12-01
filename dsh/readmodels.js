import { existsSync, readFileSync } from 'node:fs';
import { readSubjectExtras, JSON_FACT_KEYS } from '../lib/db.mjs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openTrialSnapshotDb } from './store.js';
import { loadDemoData } from './demo.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function synthId(prefix, rowid) {
  return `${prefix}-${String(rowid).padStart(4, '0')}`;
}

export function alertHint(code, value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (code === 'spo2' && value < 94) return 'SpO₂ < 94%（红线1低氧诱因：立即核对吸氧管路、痰液阻塞、肺部感染或胸腔积液并通知医生）';
  if (code === 'glu' && value < 3.9) return '血糖 < 3.9 mmol/L（红线1低血糖诱因：立即通知医护处理低血糖，防急性脑损伤）';
  if (code === 'glu' && value > 16.7) return '血糖 > 16.7 mmol/L（关注高渗状态，及时请医生复核）';
  if (code === 'na' && value < 135) return '血钠 < 135 mmol/L（红线1低钠诱因：易表现为淡漠嗜睡，由临床医生按安全速率受控纠钠）';
  if (code === 'ca' && value > 2.60) return '校正血钙 > 2.60 mmol/L（红线1高钙诱因：骨转移患者易诱发视幻觉/意识模糊，及时通知医生评估水化降钙）';
  if (code === 'ammonia' && value > 60) return '血氨 > 60 µmol/L（红线1高氨诱因：关注肝性脑病负荷与排便通畅，及时向医生反馈）';
  if (code === 'crp' && value > 10) return 'CRP > 10 mg/L（提示炎症/隐匿感染负荷，须同步排查肺部/尿路/导管感染灶）';
  if (code === 'nudesc_score' && value >= 2) return 'Nu-DESC ≥ 2 分（离散节点提示显著意识/注意力波动事实，请结合 CAM 4 要素与 RASS 请临床医师复核）';
  if (code === 'delirium_episodes' && value >= 1) return '当日记录到昼夜颠倒/幻觉定向障碍发作（优先落实非药物定向陪伴，严禁自行加用镇静安眠药或捆绑约束）';
  return null;
}

export function readSnapshotMeta(rootDir = ROOT) {
  const mf = join(rootDir, 'research', 'delirium', 'manifest.json');
  if (!existsSync(mf)) return { snapshotDate: '未采集', recordCount: 0, relevant: 0, channels: [] };
  try {
    const j = JSON.parse(readFileSync(mf, 'utf8'));
    return {
      snapshotDate: j.snapshotDate || '未知',
      recordCount: j.recordCount || 0,
      relevant: j.relevantCount || 0,
      channels: j.channels || []
    };
  } catch {
    return { snapshotDate: '解析失败', recordCount: 0, relevant: 0, channels: [] };
  }
}

export function trialMatch(keyword = '', rootDir = ROOT) {
  const honestyNote = '快照记录仅代表历史登记字段，状态未核实、需人工核对官方登记原文，且快照会过期，不构成入组资格或医疗建议。';
  const db = openTrialSnapshotDb(rootDir);
  if (!db) {
    return { total: 0, items: [], keyword: String(keyword || ''), honestyNote };
  }
  try {
    const total = db.prepare('SELECT COUNT(*) AS n FROM trials').get().n;
    const kw = String(keyword || '').trim();
    const rows = kw
      ? db.prepare('SELECT record_id, source_id, title, study_type, sponsors, registry_numbers, dates, source_url, status_note, snapshot_date FROM trials WHERE title LIKE ? LIMIT 50').all(`%${kw}%`)
      : db.prepare('SELECT record_id, source_id, title, study_type, sponsors, registry_numbers, dates, source_url, status_note, snapshot_date FROM trials LIMIT 50').all();
    const items = rows.map((r) => ({
      trialKey: r.record_id,
      sourceId: r.source_id,
      title: r.title,
      studyType: r.study_type,
      sponsor: r.sponsors ? JSON.parse(r.sponsors) : null,
      registryNumbers: r.registry_numbers ? JSON.parse(r.registry_numbers) : [],
      dates: r.dates ? JSON.parse(r.dates) : null,
      sourceUrl: r.source_url,
      statusNote: r.status_note,
      status: r.status_note,
      snapshotDate: r.snapshot_date,
      fictional: false
    }));
    return { total, items, keyword: kw, honestyNote };
  } finally {
    db.close();
  }
}

export function readBootstrap(db, rootDir = ROOT) {
  const D = loadDemoData();
  const metricGroups = db.prepare('SELECT group_key AS key, title, sort_order AS "order", description AS desc FROM metric_groups ORDER BY sort_order').all();
  const metricDefs = db.prepare('SELECT code, title, unit, group_key AS "group", kind, chart_mode AS chartMode, ref_range AS refRange, ref_rule AS refRule FROM metric_defs ORDER BY rowid').all();
  const subjects = db.prepare('SELECT profile_key, name, tag, meta_json, action_plan_json, is_demo, created_on FROM subjects ORDER BY rowid').all();

  const profiles = {};
  for (const s of subjects) {
    const pk = s.profile_key;
    const facts = db.prepare('SELECT fact_key, fact_value FROM profile_facts WHERE profile_key = ? ORDER BY rowid').all(pk);
    const meta = JSON.parse(s.meta_json || '{}');
    for (const f of facts) { if (!JSON_FACT_KEYS.includes(f.fact_key)) meta[f.fact_key] = f.fact_value; }
    const extras = readSubjectExtras(db, pk);

    const workups = db.prepare('SELECT rowid, recorded_on AS date, category, title, cam_elements, rass_note, motor_pattern, trigger_factor, medication_review, result_summary AS result, status_label AS status, source FROM delirium_workups WHERE profile_key = ? ORDER BY rowid DESC').all(pk)
      .map((r) => ({ ...r, id: synthId('workup', r.rowid) }));
    const labs = db.prepare('SELECT rowid, code, value, unit, measured_on AS date, org, method, ref_range AS refRange, drug_note AS drugNote, source FROM lab_results WHERE profile_key = ? ORDER BY rowid').all(pk)
      .map((r) => ({ ...r, id: synthId('lab', r.rowid), alert: alertHint(r.code, r.value) }));
    const treatments = db.prepare('SELECT rowid, kind, start_on AS date, end_on AS endDate, title, category, detail, safety_note AS safetyNote, status_label AS status, org FROM treatments WHERE profile_key = ? ORDER BY rowid').all(pk)
      .map((r) => ({ ...r, id: synthId('treatment', r.rowid) }));
    const questions = db.prepare('SELECT rowid, asked_on AS date, body AS text, status_label AS status, is_private FROM questions WHERE profile_key = ? ORDER BY rowid DESC').all(pk)
      .map((r) => ({ ...r, id: synthId('question', r.rowid), is_private: Boolean(r.is_private) }));
    const hospitals = db.prepare('SELECT rowid, name, role_label AS role, note FROM hospitals WHERE profile_key = ? ORDER BY rowid').all(pk)
      .map((r) => ({ ...r, id: synthId('hospital', r.rowid) }));
    const reports = db.prepare('SELECT rowid, title, reported_on AS date, report_type AS type, status_label AS status, source FROM reports WHERE profile_key = ? ORDER BY rowid DESC').all(pk)
      .map((r) => ({ ...r, id: synthId('report', r.rowid) }));
    const docs = db.prepare('SELECT rowid, title, file_path AS filePath, mime_type AS mimeType, created_on AS date FROM docs WHERE profile_key = ? ORDER BY rowid DESC').all(pk)
      .map((r) => ({ ...r, id: synthId('doc', r.rowid) }));
    const mind = db.prepare('SELECT rowid, kind, author_role AS role, recorded_on AS date, body AS text, impact, is_private FROM mind_entries WHERE profile_key = ? ORDER BY rowid DESC').all(pk)
      .map((r) => ({ ...r, id: synthId('mind', r.rowid), mood: r.role, note: r.text, is_private: Boolean(r.is_private) }));
    const savedTrials = db.prepare('SELECT trial_key AS trialKey, saved_on AS savedOn, state_label AS state FROM saved_trials WHERE profile_key = ? ORDER BY rowid').all(pk);

    profiles[pk] = {
      profileKey: pk,
      name: s.name,
      tag: s.tag,
      is_demo: s.is_demo,
      createdOn: s.created_on,
      meta,
      actionPlan: JSON.parse(s.action_plan_json || '[]'),
      workups,
      labs,
      treatments,
      questions,
      hospitals,
      reports,
      docs,
      mind,
      journal: mind,
      savedTrials,
      emergencyHospitals: extras.emergencyHospitals,
      scoreInputs: extras.scoreInputs
    };
  }

  const snapMeta = readSnapshotMeta(rootDir);
  const tm = trialMatch('', rootDir);

  return {
    profiles,
    metricGroups,
    metricDefs,
    snapshotMeta: snapMeta,
    fictionalTrials: D.FICTIONAL_TRIALS,
    realSampleTrials: tm.items.slice(0, 6)
  };
}
