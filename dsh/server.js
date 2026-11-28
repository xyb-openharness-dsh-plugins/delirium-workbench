import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_PREFIX } from '../lib/identity.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_PUBLIC_DIR = join(ROOT, 'public');
export { API_PREFIX };
export const API_BASE_HOSTED = `/api/${API_PREFIX}`;
const UI_MOUNTS = [`/${API_PREFIX}`, API_BASE_HOSTED];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.pdf': 'application/pdf'
};

export function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  });
  res.end(body);
}

export async function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    let total = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        const err = new Error(`请求体超过上限 ${maxBytes} 字节`);
        err.statusCode = 413;
        rejectPromise(err);
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) { resolvePromise({}); return; }
      try {
        resolvePromise(JSON.parse(raw));
      } catch {
        const err = new Error('JSON 解析失败');
        err.statusCode = 400;
        rejectPromise(err);
      }
    });
    req.on('error', rejectPromise);
  });
}

export function stripMount(pathname) {
  for (const m of UI_MOUNTS) {
    if (pathname === m) return '/';
    if (pathname.startsWith(m + '/')) return pathname.slice(m.length);
  }
  return pathname;
}

function serveStatic(publicDir, reqPath, res) {
  const clean = reqPath === '/' ? '/index.html' : reqPath;
  const rel = normalize(clean).replace(/^([/\\])+/, '');
  const full = join(publicDir, rel);
  if (!full.startsWith(publicDir)) { sendJson(res, 403, { error: 'Forbidden' }); return; }
  const target = (existsSync(full) && statSync(full).isFile()) ? full : join(publicDir, 'index.html');
  if (!existsSync(target)) { sendJson(res, 404, { error: 'Not found' }); return; }
  const ext = extname(target);
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
  res.end(readFileSync(target));
}

export function createRequestHandler(wb, { publicDir = DEFAULT_PUBLIC_DIR, version = '0.1.0', apiBase = '' } = {}) {
  return async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const path = stripMount(decodeURIComponent(url.pathname));
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (method === 'GET' && path === '/health') {
        sendJson(res, 200, {
          ok: true,
          version,
          capabilities: ['bootstrap', 'health', 'write', 'data-root', 'trials', 'mineru']
        });
        return;
      }
      if (method === 'GET' && path === '/bootstrap') {
        const data = wb.bootstrap();
        const dd = wb.getDataDir();
        sendJson(res, 200, { ok: true, ...data, dataDir: dd.dir, dataDirPersisted: dd.persisted });
        return;
      }
      if (method === 'GET' && path === '/trials') {
        const kw = url.searchParams.get('keyword') || '';
        sendJson(res, 200, { ok: true, ...wb.trialMatch(kw) });
        return;
      }
      if (method === 'GET' && path === '/data-dir') {
        sendJson(res, 200, { ok: true, ...wb.getDataDir() });
        return;
      }
      if (method === 'POST' && path === '/data-dir') {
        const body = await readJsonBody(req, 64 * 1024);
        const r = wb.setDataDir(body.dir);
        sendJson(res, r.ok ? 200 : 400, r);
        return;
      }
      if (method === 'GET' && path === '/profiles') {
        sendJson(res, 200, { ok: true, profiles: wb.listProfiles() });
        return;
      }
      if (method === 'POST' && path === '/profiles') {
        const body = await readJsonBody(req, 64 * 1024);
        const r = wb.createProfile(body);
        sendJson(res, 200, r);
        return;
      }
      const entryMatch = path.match(/^\/profiles\/([^/]+)\/([^/]+)$/);
      if (method === 'POST' && entryMatch) {
        const body = await readJsonBody(req, 64 * 1024);
        const r = wb.addEntry(decodeURIComponent(entryMatch[1]), decodeURIComponent(entryMatch[2]), body);
        sendJson(res, 200, r);
        return;
      }
      if (method === 'POST' && path === '/privacy') {
        const body = await readJsonBody(req, 64 * 1024);
        const r = wb.setPrivacy(body.profileKey, body.kind, body.id, body.isPrivate);
        sendJson(res, 200, r);
        return;
      }
      if (method === 'GET' && path === '/export') {
        const pk = url.searchParams.get('profileKey') || 'del-a';
        sendJson(res, 200, { ok: true, data: wb.exportProfile(pk) });
        return;
      }
      if (method === 'GET' && path === '/mineru/status') {
        sendJson(res, 200, wb.mineruStatus());
        return;
      }
      if (method === 'POST' && path === '/mineru/token') {
        const body = await readJsonBody(req, 64 * 1024);
        const r = wb.saveMineruToken(body.token);
        sendJson(res, r.ok ? 200 : 400, r);
        return;
      }
      if (method === 'POST' && path === '/mineru/import') {
        const body = await readJsonBody(req, 64 * 1024);
        const r = wb.mineruImport(body);
        sendJson(res, r.ok ? 200 : 400, r);
        return;
      }
      if (method === 'POST' && path === '/mineru/extract-local') {
        const body = await readJsonBody(req, 8 * 1024 * 1024);
        const r = wb.mineruExtractLocal(body);
        sendJson(res, r.ok ? 200 : 400, r);
        return;
      }
      if (method === 'POST' && path === '/mineru/cloud') {
        const body = await readJsonBody(req, 32 * 1024 * 1024);
        const r = await wb.mineruCloudExtract(body);
        sendJson(res, r.ok ? 200 : (r.kind === 'UNAUTHORIZED' ? 401 : 400), r);
        return;
      }
      if (method === 'POST' && path === '/mineru/verify') {
        const body = await readJsonBody(req, 64 * 1024);
        const r = wb.mineruVerify(body);
        sendJson(res, r.ok ? 200 : 400, r);
        return;
      }

      if (method === 'GET') {
        serveStatic(publicDir, path, res);
        return;
      }
      sendJson(res, 404, { error: 'Not found', apiBase });
    } catch (e) {
      const code = e.statusCode || 500;
      sendJson(res, code, { ok: false, error: e.message || 'Internal Server Error' });
    }
  };
}
