#!/usr/bin/env node
/**
 * probe-delirium-m2.mjs — 小清神宝（DeliriumPal）M2/M6 全路由、3D翻转、一图秀泳道与 390px 溢出探针
 * 用法：node scripts/probe-delirium-m2.mjs --url http://127.0.0.1:4174/ [--screenshots docs/shots]
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const idx = args.indexOf('--url');
const url = idx >= 0 ? args[idx + 1] : null;
const ssIdx = args.indexOf('--screenshots');
const ssDir = ssIdx >= 0 ? args[ssIdx + 1] : null;
if (!url) {
  console.error('用法：node scripts/probe-delirium-m2.mjs --url http://127.0.0.1:4174/ [--screenshots docs/shots]');
  process.exit(2);
}

const require = createRequire(import.meta.url);
const { chromium } = require('/Users/qinxiaoqiang/Downloads/chictr-mcp/node_modules/playwright');

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true
});
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const ROUTES = [
  { id: 'dashboard', label: '看板' },
  { id: 'workup', label: 'CAM 与诱因排查' },
  { id: 'metrics', label: '指标与离散节点' },
  { id: 'timeline', label: '一图秀' },
  { id: 'care', label: '干预与双红线' },
  { id: 'clinical', label: '临床研究' },
  { id: 'mind', label: '陪护与日记' },
  { id: 'reports', label: '报告与设置' }
];

if (ssDir) mkdirSync(ssDir, { recursive: true });
await page.goto(url, { waitUntil: 'networkidle' });

for (const r of ROUTES) {
  await page.click(`[data-nav="${r.id}"]`);
  await page.waitForTimeout(140);

  if (r.id === 'dashboard' && ssDir) {
    await page.screenshot({ path: join(ssDir, '01-dashboard-overview.png'), fullPage: false });
  }

  if (r.id === 'metrics') {
    const cardCount = await page.$$eval('.mcard', (els) => els.length);
    assert.ok(cardCount >= 8, `metrics page must render >= 8 flip cards, got ${cardCount}`);
    const backfaceCheck = await page.evaluate(() => {
      const f = document.querySelector('.flip-front');
      const b = document.querySelector('.flip-back');
      return {
        front: f ? getComputedStyle(f).backfaceVisibility : null,
        back: b ? getComputedStyle(b).backfaceVisibility : null
      };
    });
    assert.equal(backfaceCheck.front, 'hidden', '.flip-front must have backface-visibility: hidden');
    assert.equal(backfaceCheck.back, 'hidden', '.flip-back must have backface-visibility: hidden');

    await page.click('.mcard[data-code="ca"]');
    await page.waitForTimeout(820); /* 等待 >= 750ms 让 3D 翻转动画彻底完成 */
    const pressed = await page.getAttribute('.mcard[data-code="ca"]', 'aria-pressed');
    assert.equal(pressed, 'true', 'ca metric card must flip to aria-pressed=true');
    if (ssDir) {
      await page.screenshot({ path: join(ssDir, '02-metrics-cards-flip.png'), fullPage: false });
    }
  }

  if (r.id === 'timeline') {
    const beforePaths = await page.$$eval('#timeline-svg path.line', (els) => els.map((e) => e.getAttribute('d')));
    assert.ok(beforePaths.length > 0 && beforePaths.every((d) => d && d.length > 0), 'timeline numeric curves must be non-empty');
    const discreteCount = await page.$$eval('#timeline-svg g.discrete-group circle.pt', (els) => els.length);
    assert.ok(discreteCount > 0, 'timeline discrete Nu-DESC dots must render');
    if (ssDir) {
      await page.screenshot({ path: join(ssDir, '03-timeline-chart.png'), fullPage: false });
    }
    await page.click('#toggle-tx-lane');
    await page.waitForTimeout(100);
    const afterPaths = await page.$$eval('#timeline-svg path.line', (els) => els.map((e) => e.getAttribute('d')));
    assert.ok(afterPaths.length > 0, 'after toggle paths must be non-empty');
    assert.deepEqual(afterPaths, beforePaths, 'toggling tx-lane must not change curve path coordinates');
    await page.click('#toggle-tx-lane');
  }
}

await page.setViewportSize({ width: 390, height: 844 });
for (const r of ROUTES) {
  await page.click(`[data-nav="${r.id}"]`);
  await page.waitForTimeout(100);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false, `390px overflow on ${r.id} (${r.label})`);
  if (ssDir && r.id === 'dashboard') {
    await page.screenshot({ path: join(ssDir, '04-mobile-390.png'), fullPage: false });
  }
}

assert.equal(errors.length, 0, `Errors: ${errors.join('; ')}`);
console.log('PASS probe-delirium-m2: 8/8 routes, 3D flip >=750ms, backface-visibility hidden, discrete dots, tx-lane invariant, 390px 0 overflow, 0 errors');
await browser.close();
