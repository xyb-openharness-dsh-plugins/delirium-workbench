import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Workbench } from '../dsh/workbench.js';

test('多档案建档（is_demo=0）、各类条目写入、隐私标记与导出排除私密记录', () => {
  const dir = mkdtempSync(join(tmpdir(), 'delirium-wb-'));
  const wb = new Workbench({ root: dir });
  try {
    const initProfiles = wb.listProfiles();
    assert.ok(initProfiles.some((p) => p.profileKey === 'del-a' && p.is_demo === 1));
    assert.ok(initProfiles.some((p) => p.profileKey === 'del-b' && p.is_demo === 1));

    const created = wb.createProfile({ name: '陈先生（真实测试）', tag: '术后 ICU 转出淡漠型观察', facts: { conditionNote: '术后急性意识波动排查' } });
    assert.equal(created.ok, true);
    assert.equal(created.is_demo, 0);

    const wRes = wb.addEntry(created.profileKey, 'workup', {
      title: '床旁 CAM 四要素与 Nu-DESC 核查', motor_pattern: '活动抑制/淡漠型', rass_note: 'RASS -2', result: 'Nu-DESC 4 分，启动低钠与抗胆碱药核查'
    });
    assert.equal(wRes.ok, true);

    const lRes = wb.addEntry(created.profileKey, 'lab', { code: 'ca', value: 2.92, date: '2026-11-28', drugNote: '骨转移复查校正钙' });
    assert.equal(lRes.ok, true);

    const qPub = wb.addEntry(created.profileKey, 'question', { text: '公开待问问题', is_private: false });
    const qPriv = wb.addEntry(created.profileKey, 'question', { text: '私密陪护日记不导出', is_private: true });
    assert.equal(qPub.ok, true);
    assert.equal(qPriv.ok, true);

    const exp = wb.exportProfile(created.profileKey);
    assert.equal(exp.questions.length, 1);
    assert.equal(exp.questions[0].text, '公开待问问题');

    const toggle = wb.setPrivacy(created.profileKey, 'question', qPub.id, true);
    assert.equal(toggle.isPrivate, true);
    const exp2 = wb.exportProfile(created.profileKey);
    assert.equal(exp2.questions.length, 0);
  } finally {
    wb.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
