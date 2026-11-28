/**
 * 小清神宝（DeliriumPal）MinerU 六部件（18 号 v2）：导入 → 队列 → 解析 → 候选 → 核对 → 归档。
 * Token 解析：文件（0600 权限落盘）优先，环境变量 MINERU_TOKEN 兜底；两者均无返回 null。
 */
import { readFileSync as readFileSyncFn, writeFileSync as writeFileSyncFn, mkdirSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { readZip } from '../lib/zip.js';

export const MINERU_TOKEN_URL = 'https://mineru.net/apiManage/token';
export const SECRETS_FILE = '.secrets/mineru-token';

export function defaultTokenFile() {
  return join(homedir(), '.delirium-workbench', 'mineru-token');
}

export function resolveToken({ readFileFn, env, tokenFile } = {}) {
  return resolveMineruToken({ readFileFn, env, tokenFile });
}

export function resolveMineruToken({ readFileFn, env, tokenFile } = {}) {
  const read = readFileFn || ((p) => { try { return readFileSyncFn(p, 'utf8'); } catch { return null; } });
  const secretFile = tokenFile || defaultTokenFile();
  const fromFile = read(secretFile);
  if (fromFile && typeof fromFile === 'string' && fromFile.trim()) return { source: 'file', token: fromFile.trim() };
  const fromEnv = (env || process.env).MINERU_TOKEN;
  if (fromEnv && String(fromEnv).trim()) return { source: 'env', token: String(fromEnv).trim() };
  return null;
}

export function saveMineruToken(token, { writeFileFn, tokenFile } = {}) {
  const t = String(token || '').trim();
  if (!t) return { saved: false, reason: 'empty-token' };
  if (t.length > 4096) return { saved: false, reason: 'token-too-long' };
  const file = tokenFile || defaultTokenFile();
  const write = writeFileFn || ((p, s) => {
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSyncFn(p, s, { encoding: 'utf8', mode: 0o600 });
    try { chmodSync(p, 0o600); } catch {}
    return true;
  });
  write(file, t);
  return { saved: true, path: file };
}

/** ① 导入 */
export function importFiles(files, { maxBytes = 32 * 1024 * 1024 } = {}) {
  const supported = ['.txt', '.md', '.csv', '.pdf', '.png', '.jpg', '.jpeg', '.webp', '.docx', '.xlsx'];
  const accepted = [], rejected = [];
  for (const f of files || []) {
    const name = String(f?.name || '');
    const ext = name.slice(name.lastIndexOf('.')).toLowerCase();
    if (!supported.includes(ext)) rejected.push({ name, reason: 'unsupported-type' });
    else if ((f?.size ?? 0) > maxBytes) rejected.push({ name, reason: 'too-large' });
    else accepted.push({ name, ext, size: f?.size ?? null, localOnly: ['.txt', '.md', '.csv'].includes(ext) });
  }
  return { batchId: 'batch-' + Date.now().toString(36), accepted, rejected };
}

/** ② 队列 */
export function enqueue(batch) {
  const jobs = (batch?.accepted || []).map((f, i) => ({
    jobId: `${batch.batchId}-${i}`,
    file: f.name,
    channel: f.localOnly ? 'local' : 'mineru-cloud',
    status: f.localOnly ? 'ready' : 'queued'
  }));
  return { batchId: batch?.batchId ?? null, jobs };
}

/** ③ 解析 */
export function parseJob(job, { token } = {}) {
  if (job.channel === 'mineru-cloud' && !token) {
    return { ...job, status: 'needsSetup', reason: 'MINERU_TOKEN 未配置（设置页填 Token 后启用云解析）', tokenUrl: MINERU_TOKEN_URL };
  }
  return { ...job, status: job.status === 'ready' || token ? 'parsing' : job.status };
}

const NUM = /^[<>≥≤]?\s*\d+(?:\.\d+)?$/;

export const METRIC_DICT = [
  { code: 'spo2', names: ['SpO2', 'SpO₂', '血氧饱和度', '指脉氧'] },
  { code: 'glu', names: ['Glu', '指尖血糖', '空腹血糖', '血糖'] },
  { code: 'na', names: ['Na+', 'Na⁺', '血钠', '血清钠'] },
  { code: 'ca', names: ['校正血钙', '校正钙', '血钙', 'Ca'] },
  { code: 'ammonia', names: ['Ammonia', '血氨', '血清氨'] },
  { code: 'crp', names: ['CRP', 'C-反应蛋白', 'C反应蛋白'] },
  { code: 'nudesc_score', names: ['Nu-DESC', 'Nu-DESC评分'] },
  { code: 'delirium_episodes', names: ['昼夜颠倒/幻觉发作次数', '发作次数'] }
];

export function parseLocalText(text, { dateHint } = {}) {
  const out = [];
  let currentDate = dateHint ?? null;
  const lines = String(text || '').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const dm = line.match(/(\d{4}[-/年]\d{1,2}[-/月]\d{1,2})/);
    if (dm) currentDate = dm[1].replace(/年|月|\//g, '-').replace(/日/g, '');
    for (const entry of METRIC_DICT) {
      for (const name of entry.names) {
        const re = new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:：]?\\s*([<>≥≤]?\\s*\\d+(?:\\.\\d+)?)\\s*([a-zA-Z×⁹/μµ%·°℃分次]+.*)?$');
        const m = line.match(re);
        if (m && NUM.test(m[1])) {
          out.push({ code: entry.code, matchedName: name, date: currentDate, valueText: m[1], unit: (m[2] || '').trim() || null, kind: 'metric' });
        }
      }
    }
  }
  return out;
}

/** ④ 候选 */
export function toCandidates(parsed, { sourceNote = '文档解析（本地抽取）' } = {}) {
  return (parsed || []).map((c, i) => ({
    id: 'cand-' + (i + 1),
    kind: c.kind,
    code: c.code,
    date: c.date,
    valueText: c.valueText,
    unit: c.unit,
    from: sourceNote,
    inUse: false,
    rejected: false
  }));
}

/** ⑤ 核对 */
export function verifyCandidates(cands, { acceptIds = [], rejectIds = [] } = {}) {
  const now = new Date().toISOString().slice(0, 10);
  return (cands || []).map((c) => {
    if (acceptIds.includes(c.id)) return { ...c, inUse: true, verifiedOn: now };
    if (rejectIds.includes(c.id)) return { ...c, rejected: true };
    return c;
  });
}

/** ⑥ 归档 */
export function archiveBatch(batchId, verifiedCount) {
  return { batchId, archivedAt: new Date().toISOString(), verifiedCount: verifiedCount ?? 0, originalsKept: true };
}

export const MINERU_BASE_URL = 'https://mineru.net/api/v4';
export const MINERU_MODEL_DEFAULT = 'pipeline';
export const MINERU_MODEL_FALLBACK = 'vlm';

const supportedCloud = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx']);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class MineruError extends Error {
  constructor(code, message, detail = null) {
    super(message);
    this.name = 'MineruError';
    this.code = code;
    this.detail = detail;
  }
}

export function modelFallbackWorthy(error) {
  if (!error) return false;
  if (!['API_ERROR', 'BAD_INPUT'].includes(error.code)) return false;
  return /model|模型|version|版本|参数|param|unsupported|not supported|不支持|invalid/iu.test(String(error.message ?? ''));
}

async function requestJson(fetchImpl, url, { method = 'GET', token, body = null, timeoutMs = 60000 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetchImpl(url, {
      method,
      headers,
      body: body === null ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new MineruError('TIMEOUT', 'MinerU 请求超时；原件仍保存在本机，可稍后重试。', { url });
    }
    throw new MineruError('NETWORK', `无法连接 MinerU：${error?.message || error}`, { url });
  }

  if (response.status === 401 || response.status === 403) {
    throw new MineruError(
      'UNAUTHORIZED',
      `MinerU 拒绝了这个 Token（HTTP ${response.status}）。可在设置中替换 Token，或到 ${MINERU_TOKEN_URL} 申请 / 重置。`,
      { status: response.status }
    );
  }
  let json = null;
  try { json = await response.json(); } catch {
    throw new MineruError('BAD_RESPONSE', `MinerU 返回非 JSON（HTTP ${response.status}）`, { url });
  }
  if (json?.code !== 0) {
    const message = String(json?.msg ?? '未知错误');
    const code = /token|auth|权限|登录/iu.test(message) ? 'UNAUTHORIZED' : 'API_ERROR';
    throw new MineruError(code, `MinerU 接口报错（code=${json?.code}）：${message}`, { apiCode: json?.code });
  }
  return json;
}

export async function extractWithMineru(bytes, extension, {
  token = '',
  model = MINERU_MODEL_DEFAULT,
  fetchImpl = null,
  baseUrl = MINERU_BASE_URL,
  language = 'ch',
  intervalMs = 3000,
  timeoutMs = 300000,
  requestTimeoutMs = 60000
} = {}) {
  const ext = String(extension || '').startsWith('.') ? String(extension).toLowerCase() : `.${String(extension || '').toLowerCase()}`;
  if (!supportedCloud.has(ext)) throw new Error('MinerU 当前不支持此文件类型；可保留原件并手工录入。');
  if (!bytes || bytes.byteLength === 0) throw new Error('文件内容为空，不提交解析。');
  if (bytes.byteLength > 200 * 1024 * 1024) throw new Error('单份资料超过 MinerU 支持的 200 MB 上限。');
  if (!String(token || '').trim()) {
    throw new MineruError('NO_TOKEN', `没有可用的 MinerU Token：请在设置中填写，或到 ${MINERU_TOKEN_URL} 申请后重试。`);
  }

  const useFetch = fetchImpl ?? globalThis.fetch;
  const entry = String(token).trim();
  const preferred = model === MINERU_MODEL_FALLBACK ? MINERU_MODEL_FALLBACK : MINERU_MODEL_DEFAULT;
  const attempts = preferred === MINERU_MODEL_FALLBACK ? [MINERU_MODEL_FALLBACK] : [MINERU_MODEL_DEFAULT, MINERU_MODEL_FALLBACK];

  let lastError = null;
  for (const modelVersion of attempts) {
    try {
      const batchJson = await requestJson(useFetch, `${baseUrl}/file-urls/batch`, {
        method: 'POST',
        token: entry,
        body: { enable_formula: true, enable_table: true, language, model_version: modelVersion, files: [{ name: `source${ext}` }] },
        timeoutMs: requestTimeoutMs
      });
      const batchId = batchJson?.data?.batch_id;
      const uploadUrl = batchJson?.data?.file_urls?.[0];
      if (!batchId || !uploadUrl) throw new MineruError('BAD_RESPONSE', '申请上传链接返回不完整');

      const putRes = await useFetch(uploadUrl, { method: 'PUT', headers: {}, body: bytes, signal: AbortSignal.timeout(Math.max(requestTimeoutMs, 300000)) });
      if (!putRes.ok) throw new MineruError('UPLOAD_FAILED', `上传原件失败：HTTP ${putRes.status}`);

      const startedAt = Date.now();
      let result = null;
      for (;;) {
        const pollJson = await requestJson(useFetch, `${baseUrl}/extract-results/batch/${batchId}`, { token: entry, timeoutMs: 30000 });
        const list = pollJson?.data?.extract_result;
        if (!Array.isArray(list)) throw new MineruError('BAD_RESPONSE', '批次结果缺 extract_result');
        const pending = list.filter((r) => r.state !== 'done' && r.state !== 'failed');
        if (!pending.length) { result = list[0]; break; }
        if (Date.now() - startedAt > timeoutMs) throw new MineruError('TIMEOUT', 'MinerU 解析超时');
        await sleep(intervalMs);
      }

      if (result.state !== 'done') throw new MineruError('TASK_FAILED', `MinerU 解析失败：${result.err_msg || result.state}`);
      if (!result.full_zip_url) throw new MineruError('BAD_RESPONSE', '解析完成但缺 full_zip_url');

      const zipRes = await useFetch(result.full_zip_url, { signal: AbortSignal.timeout(Math.max(requestTimeoutMs, 120000)) });
      if (!zipRes.ok) throw new MineruError('DOWNLOAD_FAILED', `下载解析结果失败：HTTP ${zipRes.status}`);
      const zip = readZip(Buffer.from(await zipRes.arrayBuffer()));
      if (!zip.has('full.md')) throw new MineruError('NO_MARKDOWN', '解析结果中未找到 full.md');
      const markdown = String(zip.text('full.md') || '').trim();
      if (!markdown) throw new MineruError('NO_MARKDOWN', 'MinerU 返回空文本');
      return { ok: true, markdown, engine: `mineru-api-${modelVersion}` };
    } catch (error) {
      lastError = error;
      if (error?.code === 'UNAUTHORIZED') throw error;
      if (modelVersion === MINERU_MODEL_DEFAULT && modelFallbackWorthy(error)) continue;
      throw error;
    }
  }
  throw lastError ?? new MineruError('UNKNOWN', 'MinerU 解析未能完成');
}

export function describeMineruFailure(error) {
  if (error instanceof MineruError) {
    return { kind: error.code || 'TASK_FAILED', message: error.message };
  }
  return { kind: 'NETWORK', message: `MinerU 解析失败：${error?.message || error}` };
}
