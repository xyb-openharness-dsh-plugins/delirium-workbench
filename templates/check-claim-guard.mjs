#!/usr/bin/env node
/**
 * 领取前防重复开发：目录 / BACKLOG 状态行 / git tag / 已装 profile 任一命中即拒绝。
 * 用法：node check-claim-guard.mjs <slug> [--downloads ~/Downloads] [--backlog <BACKLOG.md>]
 * 例：node check-claim-guard.mjs uveal-melanoma-workbench
 * 退出码 0=可领取；2=已开发过（拒绝）。
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { spawnSync } from 'node:child_process'

const args = process.argv.slice(2)
const slug = args.find((a) => !a.startsWith('--'))
if (!slug) { console.error('用法：check-claim-guard.mjs <slug>'); process.exit(1) }
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d }
const downloads = opt('--downloads', join(homedir(), 'Downloads'))
const backlog = opt('--backlog', join(downloads, '.github', 'BACKLOG.md'))
const profile = join(homedir(), 'Library/Application Support/dsh-desktop/harness/profiles/web/package.json')

const hits = []
const dir = join(downloads, slug)
if (existsSync(dir)) {
  hits.push(`本地目录已存在：${dir}`)
  const r = spawnSync('git', ['-C', dir, 'tag', '--list', 'v*'], { encoding: 'utf8' })
  const tags = (r.stdout || '').trim().split('\n').filter(Boolean)
  if (tags.length) hits.push(`已有发布 tag：${tags.join(', ')}`)
  if (existsSync(join(dir, 'VERSION'))) hits.push(`VERSION=${readFileSync(join(dir, 'VERSION'), 'utf8').trim()}`)
}
if (existsSync(backlog)) {
  const lines = readFileSync(backlog, 'utf8').split('\n').filter((l) => l.includes(slug))
  for (const l of lines) if (/🔵|🟡|🟢|已认领|✅/.test(l)) hits.push(`BACKLOG 已标记：${l.slice(0, 120)}…`)
} else {
  console.warn(`⚠ 未找到 BACKLOG：${backlog}（该项未核对）`)
}
if (existsSync(profile) && readFileSync(profile, 'utf8').includes(slug)) hits.push('DSH profile 已装机该包')

if (hits.length) {
  console.error(`✗ 拒绝领取 ${slug}：已开发过\n  - ` + hits.join('\n  - '))
  process.exit(2)
}
console.log(`✓ ${slug} 未发现任何开发痕迹，可领取`)
