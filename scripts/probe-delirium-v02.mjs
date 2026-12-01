#!/usr/bin/env node
/**
 * probe-delirium-v02.mjs — v0.2.0 四大能力交互探针（急诊接手卡 / 4 路径 / 应急医院门禁 / 同源三评分不失焦）
 * 用法：node scripts/probe-delirium-v02.mjs --url http://127.0.0.1:4188/ [--screenshots docs/screenshots]
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const url = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;
const ssDir = args.includes('--screenshots') ? args[args.indexOf('--screenshots') + 1] : null;
if (!url) { console.error('用法：node scripts/probe-delirium-v02.mjs --url http://127.0.0.1:4188/'); process.exit(2); }
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/qinxiaoqiang/Downloads/chictr-mcp/node_modules/playwright');
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
if (ssDir) mkdirSync(ssDir, { recursive: true });
const shot = async (name, full = false) => {
  if (!ssDir) return;
  if (full) await page.evaluate(() => { window.scrollTo(0, 0); if (document.activeElement) document.activeElement.blur(); });
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(ssDir, name), fullPage: full });
};

await page.goto(url, { waitUntil: 'networkidle' });
const firstBtn = await page.$eval('.top-actions > :first-child', (el) => el.id);
assert.equal(firstBtn, 'btn-er-card', '急诊接手卡必须位于 .top-actions 首位');
await page.click('#btn-er-card');
assert.equal(await page.$$eval('.er-cell', (els) => els.length), 5, '接手卡应为 5 宫格');
await shot('v0.2-01-er-card.png');
await page.click('.modal-head [data-action="close-modal"]');

await page.click('[data-nav="care"]');
assert.equal(await page.$$eval('.path-card', (els) => els.length), 4, '4 路径卡');
assert.equal(await page.$$eval('.cmp-table tbody tr', (els) => els.length), 6, '6 维对比');
await shot('v0.2-02-paths.png', true);

await page.click('[data-care-sub="hospitals"]');
assert.equal(await page.$$eval('.hosp-group', (els) => els.length), 3, '3 组应急医院');
// 🔒 门禁：未核实的 eha-2 不能设首选
await page.click('[data-action="set-hosp-primary"][data-hosp-id="eha-2"]');
const prim = await page.$eval('[data-hosp-id="eha-1"].hosp-item', (el) => el.classList.contains('is-primary'));
assert.equal(prim, true, '未核实医院点首选后，原首选不变');
// ↓ 调序
await page.click('[data-action="move-hosp-down"][data-hosp-id="eha-1"]');
const order = await page.$$eval('#hosp-group-neuro_er .hosp-item', (els) => els.map((e) => e.getAttribute('data-hosp-id')));
assert.deepEqual(order, ['eha-2', 'eha-1'], '↓ 调序生效');
// 勾选核实后可设首选
await page.check('[data-hosp-verify="eha-2"]');
await page.click('[data-action="set-hosp-primary"][data-hosp-id="eha-2"]');
assert.equal(await page.$eval('[data-hosp-id="eha-2"].hosp-item', (el) => el.classList.contains('is-primary')), true);
// 拖拽：eha-1 拖回首位
await page.dragAndDrop('[data-hosp-id="eha-1"].hosp-item', '[data-hosp-id="eha-2"].hosp-item');
const order2 = await page.$$eval('#hosp-group-neuro_er .hosp-item', (els) => els.map((e) => e.getAttribute('data-hosp-id')));
assert.deepEqual(order2, ['eha-1', 'eha-2'], 'HTML5 拖拽调序生效');
await shot('v0.2-03-hospitals.png', true);

await page.click('[data-care-sub="scores"]');
assert.ok(await page.$('#score-live-area'));
assert.ok(await page.$('#score-live-badge'));
assert.ok((await page.$$('.score-vars')).length >= 3);
await page.fill('input[name="spo2"]', '');
assert.ok((await page.textContent('#score-live-area')).includes('待补'), '清空后显示待补');
await page.click('input[name="spo2"]');
await page.keyboard.type('86');
const focusName = await page.evaluate(() => document.activeElement && document.activeElement.name);
assert.equal(focusName, 'spo2', '输入时焦点保持');
assert.ok((await page.textContent('#score-live-area')).includes('SpO₂ 86%'), '实时局部刷新');
assert.ok((await page.textContent('#score-live-badge')).includes('实时试算'));
await page.click('[data-action="reset-unified-score"]');
assert.equal(await page.inputValue('input[name="spo2"]'), '91', '恢复档案已存值');
await page.click('[data-action="voice-sample"]');
await page.click('[data-action="voice-save"]');
assert.equal(await page.inputValue('input[name="qtc"]'), '486', '口述解析回填 QTc');
assert.equal(await page.inputValue('select[name="rass"]'), '3');
assert.ok((await page.textContent('#score-live-badge')).includes('已同步'));
await shot('v0.2-04-scores.png', true);

await page.setViewportSize({ width: 390, height: 844 });
for (const sub of ['paths', 'hospitals', 'scores', 'plan']) {
  await page.click(`[data-care-sub="${sub}"]`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false, `390px overflow on care/${sub}`);
}
await shot('v0.2-05-mobile-scores.png');
assert.equal(errors.length, 0, 'console errors: ' + errors.join(' | '));
await browser.close();
console.log('PASS probe-delirium-v02: ER card 5 cells, 4 paths × 6 dims, 3 hospital groups (lock gate / ↓ / drag), unified scores (focus kept, 待补, restore, voice), 390px 0 overflow, 0 errors');
