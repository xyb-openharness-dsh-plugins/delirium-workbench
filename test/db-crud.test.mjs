import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Workbench } from '../dsh/workbench.js';
import { readJsonFact, EMERGENCY_HOSPITALS_KEY, UNIFIED_SCORE_KEY } from '../lib/db.mjs';

test('v0.2.0 应急医院 TOP 1–3 与同源三评分：种子、写入、回读（profile_facts）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'delirium-crud-'));
  const wb = new Workbench({ root: dir });
  try {
    const boot = wb.bootstrap();
    const a = boot.profiles['del-a'];
    assert.ok(Array.isArray(a.emergencyHospitals) && a.emergencyHospitals.length >= 3, '演示档案应带应急医院种子');
    assert.ok(a.emergencyHospitals.some((h) => h.group === 'neuro_er' && h.isPrimary && h.capabilityVerified));
    assert.equal(a.scoreInputs.rass, 2);
    assert.equal(a.meta[EMERGENCY_HOSPITALS_KEY], undefined, 'JSON 事实不得混入 meta');

    const created = wb.createProfile({ name: '测试谵妄档案', tag: '急诊测试' });
    const pk = created.profileKey;
    const res = wb.addEntry(pk, 'emergency_hospitals', {
      hospitals: [
        { id: 'x1', group: 'neuro_er', rank: 2, name: '乙医院', capabilityVerified: true, isPrimary: true },
        { id: 'x2', group: 'neuro_er', rank: 1, name: '甲医院', capabilityVerified: false, isPrimary: true },
        { id: 'x3', group: 'psych_palliative', rank: 1, name: '丙医院', capabilityVerified: true },
        { id: 'x4', group: 'bogus', rank: 1, name: '非法分组' }
      ]
    });
    assert.equal(res.ok, true);
    assert.equal(res.hospitals.length, 3, '非法分组被丢弃');
    const back = wb.readSubject(pk).emergencyHospitals;
    const neuro = back.filter((h) => h.group === 'neuro_er');
    assert.deepEqual(neuro.map((h) => h.name), ['甲医院', '乙医院'], '按 rank 回读排序');
    assert.equal(neuro[0].isPrimary, false, '🔒 未核实能力不得为首选');
    assert.equal(neuro[1].isPrimary, true);
    assert.equal(readJsonFact(wb.db, pk, EMERGENCY_HOSPITALS_KEY).length, 3);

    const sRes = wb.addEntry(pk, 'unified_score', {
      inputs: { cam_acute: 1, cam_inattention: 1, cam_disorganized: '', rass: 3, spo2: 88, ca: 3.1, na: 129, qtc: 510, junk: 9 },
      labsToSave: [{ code: 'spo2', value: 88 }, { code: 'ca', value: 3.1 }, { code: 'nope', value: 1 }]
    });
    assert.equal(sRes.ok, true);
    assert.equal(sRes.savedLabs.length, 2, '只写入已定义指标');
    const subj = wb.readSubject(pk);
    assert.equal(subj.scoreInputs.rass, 3);
    assert.equal(subj.scoreInputs.qtc, 510);
    assert.equal(subj.scoreInputs.cam_disorganized, null, '缺项回读为 null（前端标待补）');
    assert.equal(subj.scoreInputs.junk, undefined);
    assert.ok(readJsonFact(wb.db, pk, UNIFIED_SCORE_KEY).savedAt);
    const p2 = wb.bootstrap().profiles[pk];
    assert.equal(p2.scoreInputs.spo2, 88);
    assert.ok(p2.labs.some((l) => l.code === 'ca' && l.value === 3.1));
  } finally {
    wb.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
