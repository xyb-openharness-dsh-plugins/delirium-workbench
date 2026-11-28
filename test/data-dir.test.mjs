import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Workbench } from '../dsh/workbench.js';
import { isUnsafeRootDir } from '../dsh/store.js';

test('资料目录安全拒绝清单拦截主目录/桌面/下载根目录/tmp 并允许专用子目录落库', () => {
  assert.equal(isUnsafeRootDir('/'), true);
  assert.equal(isUnsafeRootDir('/tmp'), true);
  assert.equal(isUnsafeRootDir('/Users/tester'), true);
  assert.equal(isUnsafeRootDir('/Users/tester/Desktop'), true);
  assert.equal(isUnsafeRootDir('/Users/tester/Downloads'), true);
  assert.equal(isUnsafeRootDir('/Users/tester/delirium-records'), false);

  const dir = mkdtempSync(join(tmpdir(), 'delirium-dir-'));
  const wb = new Workbench({ root: dir });
  try {
    const bad = wb.setDataDir('/tmp');
    assert.equal(bad.ok, false);
    const goodPath = '/Users/tester/delirium-records';
    const good = wb.setDataDir(goodPath);
    assert.equal(good.ok, true);
    assert.equal(wb.getDataDir().persisted, true);
    assert.equal(wb.getDataDir().dir, goodPath);
  } finally {
    wb.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
