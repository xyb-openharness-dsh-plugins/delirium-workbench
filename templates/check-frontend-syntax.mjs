#!/usr/bin/env node
/**
 * 前端语法门禁：对 public/、prototypes/、src/、lib/ 下全部 .js/.mjs 跑 node --check。
 * 教训（uveal 0.1.1）：npm run check 只查服务端，public/app.js 语法错也全绿，装机后白屏。
 * 用法：node scripts/check-frontend-syntax.mjs [项目目录] [--self-test]
 */
import { readdirSync, statSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join, extname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'

const SKIP = new Set(['node_modules', '.git', 'release', 'docs', 'research'])
const DIRS = ['public', 'prototypes', 'src', 'lib', 'dsh']

function walk(dir, out = []) {
  let names
  try { names = readdirSync(dir) } catch { return out }
  for (const n of names) {
    if (SKIP.has(n)) continue
    const p = join(dir, n)
    const st = statSync(p)
    if (st.isDirectory()) walk(p, out)
    else if (['.js', '.mjs'].includes(extname(p))) out.push(p)
  }
  return out
}

function syntaxOk(file) {
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' })
  return { ok: r.status === 0, err: (r.stderr || '').split('\n').slice(0, 4).join('\n') }
}

const args = process.argv.slice(2)
if (args.includes('--self-test')) {
  const d = mkdtempSync(join(tmpdir(), 'fe-syntax-'))
  const bad = join(d, 'bad.js')
  writeFileSync(bad, 'var a = [1,2\nfunction f(){}\n')
  const good = join(d, 'good.js')
  writeFileSync(good, 'function f(){ return 1 }\n')
  const okBad = syntaxOk(bad).ok
  const okGood = syntaxOk(good).ok
  rmSync(d, { recursive: true, force: true })
  if (okBad || !okGood) { console.error('✗ self-test 失败：检查器无法区分坏/好文件'); process.exit(1) }
  console.log('✓ self-test：坏文件报红、好文件通过')
  process.exit(0)
}

const root = args.find((a) => !a.startsWith('--')) || process.cwd()
const files = DIRS.flatMap((d) => walk(join(root, d)))
if (files.length === 0) { console.error('✗ 未找到任何前端/服务端 JS（先证非空再断言）'); process.exit(1) }
const fails = []
for (const f of files) {
  const r = syntaxOk(f)
  if (!r.ok) fails.push(`${f}\n${r.err}`)
}
if (fails.length) { console.error(`✗ ${fails.length} 个文件语法错误：\n` + fails.join('\n---\n')); process.exit(1) }
console.log(`✓ 语法检查：${files.length} 个 JS 文件全部通过 node --check`)
