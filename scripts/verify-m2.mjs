#!/usr/bin/env node
/**
 * verify-m2.mjs — 一键启动本机临时 SQLite + public/ 服务并执行 Playwright 全路由验收与 4 张截图生成
 * 输出截图：
 *   docs/shots/01-dashboard-overview.png
 *   docs/shots/02-metrics-cards-flip.png
 *   docs/shots/03-timeline-chart.png
 *   docs/shots/04-mobile-390.png
 */
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { Workbench } from '../dsh/workbench.js';
import { createRequestHandler, DEFAULT_PUBLIC_DIR } from '../dsh/server.js';
import { version as VERSION } from '../lib/version.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS_DIR = join(ROOT, 'docs', 'shots');
const EXPECTED_SHOTS = [
  '01-dashboard-overview.png',
  '02-metrics-cards-flip.png',
  '03-timeline-chart.png',
  '04-mobile-390.png'
];

function runProbe(url) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(
      process.execPath,
      [join(ROOT, 'scripts', 'probe-delirium-m2.mjs'), '--url', url, '--screenshots', SHOTS_DIR],
      { cwd: ROOT, stdio: 'inherit' }
    );
    child.on('error', rejectPromise);
    child.on('close', (code) => {
      if (code === 0) resolvePromise();
      else rejectPromise(new Error(`probe-delirium-m2 exited with code ${code}`));
    });
  });
}

const tmpRoot = mkdtempSync(join(tmpdir(), 'delirium-verify-m2-'));
const wb = new Workbench({ root: tmpRoot });
const handler = createRequestHandler(wb, { publicDir: DEFAULT_PUBLIC_DIR, version: VERSION });
const server = http.createServer(handler);

try {
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/`;

  await runProbe(baseUrl);

  for (const name of EXPECTED_SHOTS) {
    const p = join(SHOTS_DIR, name);
    assert.ok(existsSync(p), `截图缺失: ${p}`);
    const sz = statSync(p).size;
    assert.ok(sz > 5000, `截图过小 (${sz} bytes): ${p}`);
  }
  console.log(`PASS verify-m2: 已生成并校验 4 张截图 → ${SHOTS_DIR}`);
} finally {
  server.close();
  wb.close();
  rmSync(tmpRoot, { recursive: true, force: true });
}
