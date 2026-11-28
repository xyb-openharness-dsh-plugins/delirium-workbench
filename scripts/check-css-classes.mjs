#!/usr/bin/env node
/**
 * CSS 类覆盖率门禁：对比 index.html + app.js 中引用的 class 与 style.css + primer.css + page-view.css 定义的类。
 * 教训（2026-11-24）：4 个新癌种 app.js 使用了 36–59 个 style.css 未定义的类，导致菜单堆叠、一图秀选择器竖排挤出图表、指标卡错位。
 * 用法：node scripts/check-css-classes.mjs [项目目录] [--max-missing N] [--self-test]
 */
import { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const ALLOW = new Set([
  'bot', 'front', 'back', 'active', 'on', 'ok', 'flipped', 'is-flipped',
  'curve-group', 'discrete-group', 'discrete-node', 'last-val', 'primer-entry',
  'soft-btn', 'surgery-guide', 'tr-band', 'tr-surgery', 'pv-scope', 'large'
])

function extractUsed(files) {
  const out = new Set()
  for (const f of files) {
    if (!existsSync(f)) continue
    const txt = readFileSync(f, 'utf8')
    for (const m of txt.matchAll(/class(?:Name)?=\\?["']([^"'<>]+)["']/g)) {
      for (const tok of m[1].split(/\s+/)) {
        if (/^[A-Za-z][\w-]*$/.test(tok)) out.add(tok)
      }
    }
  }
  return out
}

function extractDefined(files) {
  const out = new Set()
  for (const f of files) {
    if (!existsSync(f)) continue
    const txt = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const m of txt.matchAll(/\.([A-Za-z][\w-]*)/g)) out.add(m[1])
  }
  return out
}

function checkDir(dir, maxMissing = 15) {
  const used = extractUsed([join(dir, 'index.html'), join(dir, 'app.js')])
  const defined = extractDefined([join(dir, 'style.css'), join(dir, 'primer.css'), join(dir, 'page-view.css')])
  const missing = [...used].filter((c) => !defined.has(c) && !ALLOW.has(c)).sort()
  return { used: used.size, defined: defined.size, missing, pass: used.size > 0 && missing.length <= maxMissing }
}

const args = process.argv.slice(2)
if (args.includes('--self-test')) {
  const d = mkdtempSync(join(tmpdir(), 'css-cls-'))
  writeFileSync(join(d, 'index.html'), '<div class="shell"><nav class="nav-item"></nav></div>')
  writeFileSync(join(d, 'app.js'), 'var x = "<div class=\\"grid-4 stat-box hero-top\\"></div>"')
  writeFileSync(join(d, 'style.css'), '.workspace { display: grid; }')
  const bad = checkDir(d, 2)
  writeFileSync(join(d, 'style.css'), '.shell{} .nav-item{} .grid-4{} .stat-box{} .hero-top{}')
  const good = checkDir(d, 2)
  rmSync(d, { recursive: true, force: true })
  if (bad.pass || !good.pass) { console.error('✗ self-test 失败'); process.exit(1) }
  console.log('✓ self-test：未定义类超限报红、补齐后通过')
  process.exit(0)
}

const root = args.find((a) => !a.startsWith('--')) || process.cwd()
const mi = args.indexOf('--max-missing')
const maxMissing = mi >= 0 ? Number(args[mi + 1]) : 15
const target = existsSync(join(root, 'public', 'index.html')) ? join(root, 'public') : join(root, 'prototypes', 'v0.1')
const res = checkDir(target, maxMissing)
if (!res.pass) {
  console.error(`✗ CSS 类覆盖失败（${target}）：使用 ${res.used} 类，未定义 ${res.missing.length} 类（上限 ${maxMissing}）：\n  ${res.missing.join(', ')}`)
  process.exit(1)
}
console.log(`✓ CSS 类覆盖检查：使用 ${res.used} 类，未定义 ${res.missing.length} 类（≤ ${maxMissing}）`)
