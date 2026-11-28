import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, listTableNames } from '../lib/db.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('schema/0001_initial.sql 与 schema/schema.sql 逐字节一致且为 17 张表', () => {
  const s1 = readFileSync(resolve(ROOT, 'schema/0001_initial.sql'), 'utf8');
  const s2 = readFileSync(resolve(ROOT, 'schema/schema.sql'), 'utf8');
  assert.equal(s1, s2, '0001_initial.sql 与 schema.sql 必须一致');

  const db = openDatabase(':memory:');
  try {
    const tables = listTableNames(db);
    assert.equal(tables.length, 17, `应为 17 张表，实得 ${tables.length}: ${tables.join(', ')}`);
  } finally {
    db.close();
  }
});

test('freeze-contract.md 登记的 SHA-256 与 0001_initial.sql 一致', () => {
  const sql = readFileSync(resolve(ROOT, 'schema/0001_initial.sql'), 'utf8');
  const hash = createHash('sha256').update(sql).digest('hex');
  const contract = readFileSync(resolve(ROOT, 'schema/freeze-contract.md'), 'utf8');
  assert.ok(contract.includes(hash), `freeze-contract.md 未包含当前 SHA-256: ${hash}`);
});
