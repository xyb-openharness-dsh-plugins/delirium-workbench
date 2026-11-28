import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { trialMatch } from '../dsh/readmodels.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function loadTrialMatch() {
  const code = readFileSync(resolve(ROOT, 'prototypes/v0.2/trial-match.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx);
  return ctx.window.TrialMatch;
}

test('健康志愿者与预防性疫苗临床试验触发硬性排除（pct: 0, tier: 硬性条件不满足）', () => {
  const tm = loadTrialMatch();
  const facts = {
    conditionNote: '肺癌骨转移高钙血症合并阿片蓄积急性谵妄',
    camFacts: 'CAM 4 要素阳性观察，Nu-DESC 首日 7 分，RASS +2',
    causeScreening: '已完成低氧/低血糖/高钙/血氨与药物核查',
    preferInterventional: true
  };
  const hv = tm.matchTrial(facts, {
    title: 'Safety and Pharmacokinetics Study in Healthy Volunteers',
    studyType: 'Interventional'
  });
  assert.equal(hv.pct, 0);
  assert.equal(hv.tier, '硬性条件不满足');

  const vac = tm.matchTrial(facts, {
    title: 'A Phase I Preventive Vaccine Study for General Adult Population',
    studyType: 'Interventional'
  });
  assert.equal(vac.pct, 0);
  assert.equal(vac.tier, '硬性条件不满足');
});

test('可对照项 < 2 不给百分数（pct: null），高吻合谵妄试验输出百分数与分母行', () => {
  const tm = loadTrialMatch();
  const sparse = tm.matchTrial({}, { title: 'Postoperative Delirium Prevention Study', studyType: '' });
  assert.equal(sparse.pct, null);
  assert.equal(sparse.tier, '待补充');

  const full = tm.matchTrial(
    {
      conditionNote: '肺癌骨转移高钙合并吗啡蓄积突发急性谵妄',
      camFacts: '已记录 CAM 4 要素与 Nu-DESC 7 分 / RASS +2',
      causeScreening: '已排查低氧、低血糖、高钙、低钠与用药蓄积',
      preferInterventional: true
    },
    { title: 'Non-Pharmacological Reorientation for Delirium in Hospitalized Cancer Patients', studyType: 'Interventional' }
  );
  assert.equal(full.pct, 100);
  assert.equal(full.tier, '字段都对得上');
  assert.ok(full.denomText.includes('项对得上'));
  assert.ok(full.denomText.includes('不是入组资格'));
});

test('真实临床试验 SQLite 快照可读且带诚实性声明', () => {
  const res = trialMatch('delirium', ROOT);
  assert.ok(res.total > 0, `快照总条数应 > 0，实得 ${res.total}`);
  assert.ok(res.items.length > 0, 'delirium 检索应命中真实条目');
  assert.ok(res.honestyNote.includes('未核实'));
});
