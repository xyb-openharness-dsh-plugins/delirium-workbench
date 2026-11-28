import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FILES, expected, OUT } from '../scripts/migrate-public.mjs';

test('public/ 全部产物与 prototypes/v0.2 定点移植一致且不含风格选择器', () => {
  for (const f of FILES) {
    const actual = readFileSync(join(OUT, f), 'utf8');
    assert.equal(actual, expected(f), `public/${f} 与定点移植产物不一致`);
  }
  const pubHtml = readFileSync(join(OUT, 'index.html'), 'utf8');
  assert.ok(!pubHtml.includes('style-picker.js'), 'public/index.html 不应包含 style-picker.js');
  assert.ok(pubHtml.includes('SHOW_STYLE_PICKER = false'), 'public/index.html 必须固化 SHOW_STYLE_PICKER = false');
});
