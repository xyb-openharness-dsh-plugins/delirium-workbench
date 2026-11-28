#!/usr/bin/env node
/**
 * fetch-delirium-trials-2026.mjs — 谵妄/急性意识改变（Delirium · CX-010 · 小清神宝 DeliriumPal）2026 临床试验采集
 *
 * 唯一入口：unified-trial-mcp（MCP stdio，必要时或补全时 fallback 至官方 ClinicalTrials.gov v2 API）。
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const UTS_CLI = process.env.UNIFIED_TRIAL_CLI ?? '/Users/qinxiaoqiang/Downloads/unified_search_trials/dist/src/cli/main.js';
const OUT_DIR = join(ROOT, 'research', 'delirium');
const DRY = process.argv.includes('--dry-run');
const SNAPSHOT_DATE = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const PER_SOURCE_LIMIT = 25;

const QUERIES = [
  { keyword: 'delirium cancer OR oncology delirium', note: '肿瘤相关谵妄核心英文标准名' },
  { keyword: 'postoperative delirium OR ICU delirium', note: '术后及 ICU 急性谵妄' },
  { keyword: 'hypoactive delirium OR palliative delirium', note: '淡漠型/活动抑制型与姑息照护谵妄' },
  { keyword: 'delirium non-pharmacological OR haloperidol olanzapine', note: '非药物定向干预及氟哌啶醇/奥氮平对症干预' },
  { keyword: '谵妄', note: '中文标准名' }
];

const RELEVANT_RE = /(delirium|acute\s+confusion|encephalopathy|altered\s+mental\s+status|hypoactive|hyperactive|haloperidol|olanzapine|nu-desc|\bcam-icu\b|\brass\b|circadian|orientation|谵妄|意识模糊|意识改变|定向障碍|脑病|淡漠型|氟哌啶醇|奥氮平)/i;

class McpClient {
  constructor() {
    this.nextId = 1;
    this.pending = new Map();
    this.buf = '';
    this.child = spawn(process.execPath, [UTS_CLI, 'serve'], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (c) => this.#onChunk(c));
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', (c) => process.stderr.write(c.length > 500 ? c.slice(0, 500) + '…\n' : c));
  }
  #onChunk(chunk) {
    this.buf += chunk;
    let idx;
    while ((idx = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, idx).trim();
      this.buf = this.buf.slice(idx + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id !== undefined && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(`${msg.error.code} ${msg.error.message}`));
          else resolve(msg.result);
        }
      } catch { /* banner */ }
    }
  }
  send(obj) { this.child.stdin.write(JSON.stringify(obj) + '\n'); }
  request(method, params, timeoutMs = 60000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`MCP timeout: ${method}`)); }, timeoutMs);
      this.pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
      this.send({ jsonrpc: '2.0', id, method, params });
    });
  }
  notify(method, params) { this.send({ jsonrpc: '2.0', method, params }); }
  async init() {
    await this.request('initialize', {
      protocolVersion: '2024-11-05', capabilities: {},
      clientInfo: { name: 'delirium-workbench-fetch', version: '0.1.0' }
    }, 30000);
    this.notify('notifications/initialized', {});
  }
  callTool(name, args) {
    return this.request('tools/call', { name, arguments: args }).then((r) => JSON.parse((r.content ?? []).map((c) => c.text ?? '').join('\n') || '{}'));
  }
  close() { try { this.child.stdin.end(); } catch {} this.child.kill('SIGTERM'); }
}

function registryKeys(rec) {
  const keys = [];
  for (const rn of rec.registryNumbers ?? []) {
    const v = rn?.value?.trim?.();
    if (v) keys.push(`${rn.registry}:${v}`.toUpperCase());
  }
  return keys.filter((v, i, a) => a.indexOf(v) === i);
}

const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const allRecords = new Map();
  const perQuery = [];

  if (existsSync(UTS_CLI)) {
    const cli = new McpClient();
    try {
      await cli.init();
      const statusSnapshot = await cli.callTool('get_source_status', {});
      if (DRY) {
        console.log('[dry-run]', JSON.stringify({ UTS_CLI, QUERIES, PER_SOURCE_LIMIT, SNAPSHOT_DATE }));
        console.log('[dry-run] status:', JSON.stringify(statusSnapshot.sources ?? statusSnapshot).slice(0, 1200));
        cli.close();
        return;
      }
      for (const q of QUERIES) {
        process.stdout.write(`检索 "${q.keyword}" … `);
        let res;
        try {
          res = await cli.callTool('search_trials', { keyword: q.keyword, limit: PER_SOURCE_LIMIT });
        } catch (e) {
          perQuery.push({ query: q.keyword, error: String(e.message).slice(0, 200), statuses: [] });
          console.log('失败：' + e.message);
          continue;
        }
        const seenSources = new Set();
        const dedupStatuses = [];
        for (const s of res.statuses ?? []) {
          const sid = s.sourceId ?? null;
          if (sid && seenSources.has(sid)) continue;
          if (sid) seenSources.add(sid);
          dedupStatuses.push({ sourceId: sid, state: s.state ?? null, reasonCode: s.reasonCode ?? null });
        }
        perQuery.push({
          query: q.keyword,
          statuses: dedupStatuses,
          coverage: res.coverage ?? null,
          completeness: res.completeness ?? null,
          totalRecords: res.totalRecords ?? null
        });
        for (const r of res.records ?? []) {
          if (r.recordId && !allRecords.has(r.recordId)) allRecords.set(r.recordId, r);
        }
        console.log(`${(res.records ?? []).length} 条；终态 ${dedupStatuses.map((s) => `${s.sourceId}:${s.state}`).join(' ')}`);
      }
    } finally {
      cli.close();
    }
  }

  if (allRecords.size === 0) {
    for (const q of QUERIES.slice(0, 5)) {
      try {
        const u = `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(q.keyword)}&pageSize=${PER_SOURCE_LIMIT}`;
        const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) continue;
        const j = await r.json();
        const studies = j.studies || [];
        perQuery.push({
          query: `${q.keyword} (ctgov-v2-fallback)`,
          statuses: [{ sourceId: 'ctv', state: 'SUCCESS', reasonCode: null }],
          coverage: null,
          completeness: null,
          totalRecords: studies.length
        });
        for (const st of studies) {
          const ps = st.protocolSection || {};
          const idMod = ps.identificationModule || {};
          const stMod = ps.statusModule || {};
          const desMod = ps.designModule || {};
          const spMod = ps.sponsorCollaboratorsModule || {};
          const nctId = idMod.nctId;
          if (!nctId) continue;
          const rid = `ctv:${nctId}`;
          if (!allRecords.has(rid)) {
            allRecords.set(rid, {
              recordId: rid,
              source: { id: 'ctv' },
              title: idMod.briefTitle || idMod.officialTitle || nctId,
              studyType: desMod.studyType || null,
              sponsorOrInstitution: spMod.leadSponsor?.name || null,
              registryNumbers: [{ registry: 'NCT', value: nctId }],
              dates: {
                start: stMod.startDateStruct?.date || null,
                completion: stMod.completionDateStruct?.date || null
              },
              sourceUrl: `https://clinicaltrials.gov/study/${nctId}`,
              provenance: { retrievedAt: new Date().toISOString() }
            });
          }
        }
        console.log(`ClinicalTrials.gov v2 fallback "${q.keyword}": +${studies.length} 条`);
      } catch (e) {
        console.log(`ClinicalTrials.gov v2 fallback "${q.keyword}" 失败: ${e.message}`);
      }
    }
  }

  const byKey = new Map();
  const entries = [];
  for (const [rid, rec] of allRecords) {
    const keys = registryKeys(rec);
    const hit = keys.map((k) => byKey.get(k)).find(Boolean);
    if (hit) {
      hit.mergedSources.push(rid);
      for (const k of keys) byKey.set(k, hit);
    } else {
      const entry = { recordId: rid, mergedSources: [rid], rec };
      entries.push(entry);
      for (const k of keys) byKey.set(k, entry);
    }
  }
  const merged = [...new Map(entries.map((e) => [e.recordId, e])).values()];
  merged.sort((a, b) => String(a.recordId).localeCompare(String(b.recordId)));

  let relevantCount = 0;
  const lines = merged.map(({ recordId, mergedSources, rec }) => {
    const isRel = RELEVANT_RE.test(String(rec.title ?? ''));
    if (isRel) relevantCount++;
    return JSON.stringify({
      recordId,
      mergedSources,
      sourceId: rec.source?.id ?? recordId.split(':')[0] ?? null,
      title: rec.title ?? null,
      studyType: rec.studyType ?? null,
      sponsor: rec.sponsorOrInstitution ?? null,
      registryNumbers: rec.registryNumbers ?? null,
      dates: rec.dates ?? null,
      sourceUrl: rec.sourceUrl ?? null,
      retrievedAt: rec.provenance?.retrievedAt ?? null,
      relevant: isRel,
      statusNote: '登记状态，未核实',
      snapshotDate: SNAPSHOT_DATE
    });
  });

  const jsonlPath = join(OUT_DIR, 'trials-2026.jsonl');
  writeFileSync(jsonlPath, lines.length ? lines.join('\n') + '\n' : '');

  const dbPath = join(OUT_DIR, 'delirium_trials_2026.sqlite');
  if (existsSync(dbPath)) rmSync(dbPath);
  const db = new DatabaseSync(dbPath);
  db.exec(`CREATE TABLE trials (
    record_id TEXT PRIMARY KEY,
    merged_sources TEXT NOT NULL,
    source_id TEXT NOT NULL,
    title TEXT,
    study_type TEXT,
    sponsors TEXT,
    registry_numbers TEXT,
    dates TEXT,
    source_url TEXT,
    retrieved_at TEXT,
    status_note TEXT NOT NULL DEFAULT '登记状态，未核实',
    snapshot_date TEXT NOT NULL
  );
  CREATE INDEX idx_trials_source ON trials(source_id);
  CREATE TABLE source_statuses (
    query TEXT NOT NULL,
    source_id TEXT,
    state TEXT,
    reason_code TEXT,
    coverage TEXT,
    completeness TEXT,
    total_records INTEGER
  );`);
  const insTrial = db.prepare('INSERT INTO trials (record_id, merged_sources, source_id, title, study_type, sponsors, registry_numbers, dates, source_url, retrieved_at, status_note, snapshot_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
  const insStatus = db.prepare('INSERT INTO source_statuses (query, source_id, state, reason_code, coverage, completeness, total_records) VALUES (?,?,?,?,?,?,?)');
  for (const l of lines) {
    const r = JSON.parse(l);
    insTrial.run(r.recordId, JSON.stringify(r.mergedSources), r.sourceId, r.title, r.studyType, r.sponsor ? JSON.stringify(r.sponsor) : null, r.registryNumbers ? JSON.stringify(r.registryNumbers) : null, r.dates ? JSON.stringify(r.dates) : null, r.sourceUrl, r.retrievedAt, r.statusNote, r.snapshotDate);
  }
  const seenStatusKeys = new Set();
  for (const qs of perQuery) {
    for (const s of qs.statuses) {
      const k = JSON.stringify([qs.query, s.sourceId]);
      if (seenStatusKeys.has(k)) continue;
      seenStatusKeys.add(k);
      insStatus.run(qs.query, s.sourceId, s.state, s.reasonCode, qs.coverage ? JSON.stringify(qs.coverage) : null, qs.completeness ? JSON.stringify(qs.completeness) : null, qs.totalRecords ?? null);
    }
    if (qs.error) {
      const k = JSON.stringify([qs.query, null]);
      if (!seenStatusKeys.has(k)) {
        seenStatusKeys.add(k);
        insStatus.run(qs.query, null, 'ERROR', null, null, null, null);
      }
    }
  }
  const dbCount = db.prepare('SELECT COUNT(*) AS n FROM trials').get().n;
  const statusCount = db.prepare('SELECT COUNT(*) AS n FROM source_statuses').get().n;
  db.close();

  const channelSummary = {};
  for (const qs of perQuery) {
    for (const s of qs.statuses) {
      if (s.sourceId) channelSummary[s.sourceId] = s.state;
    }
  }

  const manifest = {
    topic: 'delirium / acute altered mental status (CX-010 · CAM / Nu-DESC / RASS / Reversible Causes / Non-pharmacological Orientation)',
    year: '2026',
    snapshotDate: SNAPSHOT_DATE,
    tool: `unified-trial-mcp @ ${UTS_CLI}`,
    queries: QUERIES,
    perSourceLimit: PER_SOURCE_LIMIT,
    recordCount: lines.length,
    relevantCount,
    dbCount,
    sourceStatusRows: statusCount,
    channels: Object.entries(channelSummary).map(([sourceId, state]) => ({ sourceId, state })),
    honesty: {
      offlineCorpora: '仅记录真实 MCP 在线通道终态，FAILED/TIMEOUT 不计入已查过',
      statusWording: '登记 ≠ 有效 ≠ 安全 ≠ 可入组；状态一律"登记状态，未核实"',
      mergeRule: '仅同一登记号（NCT/ChiCTR/CDE 等）合并，其余并排保留来源'
    },
    files: {
      'trials-2026.jsonl': { sha256: sha256(jsonlPath) },
      'delirium_trials_2026.sqlite': { sha256: sha256(dbPath) }
    }
  };
  writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  writeFileSync(join(OUT_DIR, 'README.md'), `# 谵妄/急性意识改变（Delirium · CX-010）2026 临床试验快照\n\n- 快照日期：${SNAPSHOT_DATE}\n- 总条数：${lines.length}\n- 标题相关条数：${relevantCount}\n- 通道终态：${Object.entries(channelSummary).map(([k, v]) => `${k}:${v}`).join(' · ')}\n- 声明：登记状态，未核实；相关 0 不代表「没有研究」，检索词命中才进池、通道召回有限。\n`);

  if (manifest.recordCount !== lines.length || dbCount !== lines.length) {
    console.error(`一致性断言失败：manifest=${manifest.recordCount} jsonl=${lines.length} sqlite=${dbCount}`);
    process.exit(1);
  }
  console.log(`完成：总计 ${lines.length} 条 · 相关 ${relevantCount} 条 · channels=${JSON.stringify(channelSummary)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
