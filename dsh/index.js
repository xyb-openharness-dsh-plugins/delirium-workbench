import { existsSync } from 'node:fs';
import { join } from 'node:path';
import Schema from '@deepseek-ai/schemastery';
import { Workbench, ENTRY_KINDS } from './workbench.js';
import { createRequestHandler, API_PREFIX, API_BASE_HOSTED, DEFAULT_PUBLIC_DIR, sendJson } from './server.js';
import { version as VERSION, displayVersion as DISPLAY_VERSION } from '../lib/version.js';

export const name = 'delirium-workbench';
export const inject = ['webServer', 'connection'];
export const Config = Schema.object({
  root: Schema.string().description('患者本机资料目录（由 cordis.patch.yml 注入）')
});

export function uiReady() {
  return existsSync(join(DEFAULT_PUBLIC_DIR, 'index.html'));
}

export function createHostHandler(wb) {
  const httpHandler = createRequestHandler(wb, { version: VERSION, apiBase: API_BASE_HOSTED });
  const services = {
    version: VERSION,
    displayVersion: DISPLAY_VERSION,
    capabilities: ['bootstrap', 'health', 'write', 'data-root', 'trials', 'mineru'],
    kinds: ENTRY_KINDS,
    bootstrap: () => wb.bootstrap(),
    trialMatch: (kw) => wb.trialMatch(kw),
    listProfiles: () => wb.listProfiles(),
    createProfile: (input) => wb.createProfile(input),
    addEntry: (pk, kind, data) => wb.addEntry(pk, kind, data),
    setPrivacy: (pk, kind, id, priv) => wb.setPrivacy(pk, kind, id, priv),
    getDataDir: () => wb.getDataDir(),
    setDataDir: (dir) => wb.setDataDir(dir),
    exportProfile: (pk) => wb.exportProfile(pk),
    mineruStatus: () => wb.mineruStatus(),
    saveMineruToken: (tok) => wb.saveMineruToken(tok),
    mineruImport: (input) => wb.mineruImport(input),
    mineruExtractLocal: (input) => wb.mineruExtractLocal(input),
    mineruCloudExtract: (input) => wb.mineruCloudExtract(input),
    mineruVerify: (input) => wb.mineruVerify(input)
  };
  return { httpHandler, services };
}

export function apply(ctx, config = {}) {
  const reg = (opts, label) => (typeof ctx.effect === 'function' ? ctx.effect(() => ctx.webServer.register(opts), label) : ctx.webServer.register(opts));
  const healthPath = `${API_BASE_HOSTED}/health`;
  reg({
    kind: 'exact',
    path: healthPath,
    handler: (req, res) => {
      const rej = ctx.connection?.requestRejection?.(req);
      if (rej) { sendJson(res, rej.status || 403, rej); return; }
      sendJson(res, 200, {
        ok: true,
        version: VERSION,
        apiVersion: 'v1',
        capabilities: ['health', 'write'],
        rootConfigured: Boolean(config?.root)
      });
    }
  }, 'delirium health');

  if (!config?.root || !String(config.root).trim()) {
    reg({
      kind: 'prefix',
      path: API_BASE_HOSTED,
      handler: (_req, res) => sendJson(res, 503, { error: 'root 未配置', detail: '请配置 cordis.patch.yml config.root' })
    }, 'delirium unconfigured');
    return;
  }

  const wb = new Workbench({ root: config.root });
  const { httpHandler } = createHostHandler(wb);
  reg({ kind: 'prefix', path: API_BASE_HOSTED, label: 'delirium routes', handler: httpHandler }, 'delirium routes');
  reg({ kind: 'prefix', path: '/' + API_PREFIX, label: 'delirium ui', handler: httpHandler }, 'delirium ui');
  if (typeof ctx.effect === 'function') ctx.effect(() => () => wb.close(), 'delirium store close');
  else ctx.on?.('dispose', () => wb.close());
}
