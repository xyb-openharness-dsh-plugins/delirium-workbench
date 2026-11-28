/* 36 号 · 疾病概要数据（小清神宝 DeliriumPal · 谵妄/急性意识改变 CX-010） */
(function (global) {
  'use strict';

  global.DISEASE_PRIMER = {
    brand: '小清神宝 DeliriumPal',
    name: '谵妄 / 急性意识改变',
    en: 'Delirium / Acute Confusional State',
    updated: '2026-11-28',
    title: '谵妄 / 急性意识改变（Delirium · 肿瘤住院/ICU/晚期照护并发症 CX-010）',
    subtitle: '第 ② 层患者向解释 · 不作精神科诊断或用药处方 · 具体评估与处置请以主诊医生与多学科团队为准',
    disclaimer: '本页仅用于帮助患者与陪护家属理解公开医学指南与沟通背景；「如何界定可逆诱因、何时轮换阿片或是否短期使用对症药物」固定出口：这一句需要问你的医生。',
    sections: [
      {
        id: 'definition',
        title: '定义',
        intro: '谵妄（Delirium）是肿瘤住院、外科术后 ICU 转出及晚期姑息照护患者常见且易被漏判的急性脑功能障碍综合征，表现为数小时至数日内突然起病并呈昼夜波动的注意力涣散、思维混乱与意识水平改变。其本质多由全身可逆器质性诱因（低氧、低血糖、高钙血症、低钠、肝肾脑病、感染或药物蓄积）触发，并非单纯衰老或心理脆弱。',
        points: [
          'CAM（意识模糊评估法）4 要素客观事实：① 急性起病与波动性病程（常伴夜间日落加重）；② 注意力不集中；③ 思维混乱与言语离题；④ 意识水平改变（过度警觉、嗜睡或昏睡）。',
          'Nu-DESC（0–10 分）与 RASS（-5 至 +4 分）及三大亚型：临床按运动表现区分为活动亢进型（RASS +1~+4，躁动/视幻觉/拔管风险）、活动抑制/淡漠型（RASS -1~-3，异常安静/寡言/白日嗜睡/反应迟缓，占比常超半数）与混合型。',
          '本工作台仅客观梳理 CAM 4 要素、Nu-DESC 离散节点、RASS 观察与 8 项生化/症状事实，绝不自动出具精神科诊断结论。'
        ],
        sources: [
          {
            org: 'ESMO / PubMed',
            doc: 'Delirium in adult cancer patients: ESMO Clinical Practice Guidelines (Bush SH et al., Ann Oncol 2018, PMID 29992308)',
            version: 'ESMO 肿瘤谵妄临床指南 · PubMed',
            url: 'https://pubmed.ncbi.nlm.nih.gov/29992308/',
            original: true,
            kind: 'fulltext',
            note: 'PubMed 官方 ESMO 成人肿瘤患者谵妄临床实践指南条目'
          },
          {
            org: 'PubMed / CAM',
            doc: 'Clarifying confusion: the confusion assessment method (Inouye SK et al., Ann Intern Med 1990, PMID 2240918)',
            version: 'CAM 原始量表文献 · PubMed',
            url: 'https://pubmed.ncbi.nlm.nih.gov/2240918/',
            original: true,
            kind: 'fulltext',
            note: 'PubMed 官方 CAM 意识模糊评估法 4 要素原始文献条目'
          }
        ]
      },
      {
        id: 'evidence',
        title: '医学资料规范和指南情况',
        intro: 'ESMO 肿瘤谵妄指南、SCCM PADIS 成人 ICU 指南与 NICE CG103 指南均把「先排查可逆器质诱因、警惕淡漠型漏诊、非药物环境定向干预一线优先、避免非戒断性谵妄使用苯二氮䓬类」列为核心安全规范。',
        points: [
          '安全红线 1（先查可逆器质诱因 + 防漏判淡漠型）：突发意识波动或突然异常安静嗜睡时，优先记录并核对 SpO₂、床旁血糖 Glu、白蛋白校正血钙 Ca、血钠 Na⁺、血氨 Ammonia、CRP 及近期阿片类/抗胆碱药/苯二氮䓬类用药变化；严禁将淡漠型谵妄漏判为普通肿瘤疲乏或抑郁。',
          '安全红线 2（非药物定向优先 + 禁擅自加镇静安眠药与不当物理约束）：保持日间自然采光、夜间暗光降噪、佩戴老花眼镜与助听器、床头大字日历时钟及熟悉家属陪伴；严禁照护者因夜间失眠躁动自行喂服艾司唑仑/地西泮/阿普唑仑等苯二氮䓬类安眠药，严禁私自用绳带捆绑患者。',
          '规范建档核心清单：发作起止与昼夜波动时间、Nu-DESC 五项分值与 RASS 记录、完整生化诱因数值及近 2 周全部止痛/止吐/解痉/助眠用药变动表。'
        ],
        table: {
          head: ['指南/机构', '核心规范范围', '原件与官方入口'],
          rows: [
            [
              'ESMO Delirium CPG',
              '成人肿瘤患者谵妄筛查（CAM/Nu-DESC）、可逆诱因排查、阿片轮换与非药物/药物路径',
              { text: 'PubMed 文献条目', kind: 'fulltext', url: 'https://pubmed.ncbi.nlm.nih.gov/29992308/' }
            ],
            [
              'SCCM PADIS Guidelines',
              '成人 ICU 疼痛、躁动、谵妄、制动与睡眠中断管理指南（Crit Care Med 2018, PMID 30113379）',
              { text: 'PubMed 文献条目', kind: 'fulltext', url: 'https://pubmed.ncbi.nlm.nih.gov/30113379/' }
            ],
            [
              'NICE CG103',
              '医院与长期照护机构谵妄预防、识别与多模态非药物管理指南',
              { text: 'NICE CG103 官方入口', kind: 'hub', note: 'NICE 官方指南页面，含预防与管理全文及更新说明', url: 'https://www.nice.org.uk/guidance/cg103' }
            ]
          ]
        },
        sources: [
          {
            org: 'SCCM / PubMed',
            doc: 'Clinical Practice Guidelines for the Prevention and Management of Pain, Agitation/Sedation, Delirium, Immobility, and Sleep Disruption in Adult Patients in the ICU (Devlin JW et al., Crit Care Med 2018, PMID 30113379)',
            version: 'SCCM PADIS 指南 · PubMed',
            url: 'https://pubmed.ncbi.nlm.nih.gov/30113379/',
            original: true,
            kind: 'fulltext',
            note: 'SCCM 成人 ICU 谵妄预防与管理官方循证指南 PubMed 条目'
          },
          {
            org: 'NICE',
            doc: 'NICE Guideline CG103: Delirium: prevention, diagnosis and management in hospital and long-term care',
            version: 'NICE 官方指南入口',
            url: 'https://www.nice.org.uk/guidance/cg103',
            entry: true,
            kind: 'hub',
            note: 'NICE CG103 官方公开指南入口，可在线查阅非药物预防与干预规范'
          }
        ]
      },
      {
        id: 'landscape',
        title: '目前治疗全景概要',
        ordering: {
          mode: 'source-order',
          sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/29992308/',
          rationale: '按 ESMO、SCCM PADIS 与 NICE CG103 公开临床路径顺序陈列（可逆器质诱因纠正、非药物环境定向干预、短期小剂量对症药物审慎评估），不作方案优劣排序。'
        },
        intro: '公开指南一致强调「纠正可逆诱因 + 非药物定向干预」为基石，药物仅用于特定高危激越或惊恐幻觉场景的短期审慎过渡。',
        points: [
          '可逆器质诱因纠正：低流量吸氧改善低氧、及时纠正低血糖、骨转移高钙血症水化联合双膦酸盐/地舒单抗降钙、低钠血症由临床医生按安全速率受控纠钠、乳果糖通便降血氨、针对隐匿感染抗感染治疗，以及由主管医师评估停用抗胆碱药/苯二氮䓬类或实施阿片类减量与轮换。',
          '非药物环境定向干预优先：白天自然光照与夜间暗光降噪、协助佩戴老花镜与助听器、床头大字日历时钟、熟悉亲属温和定向陪伴、早期坐起步行及拔除不必要导尿管与监测束缚。',
          '短期小剂量对症药物：仅在存在严重激越、惊恐视幻觉或拔管自伤高危风险时，由主管医师复核 QTc 后短期使用最小有效剂量氟哌啶醇或奥氮平，症状缓解后及时减停。以上全景仅列公开医学路径，不代表任何一项适合你；具体「是否调整止痛药、何时用对症药或减停」，这一句需要问你的医生。'
        ],
        table: {
          head: ['干预泳道维度', '公开指南常见临床路径（不替代个体化医嘱）'],
          rows: [
            ['可逆诱因纠正', '纠正低氧/低血糖/高钙/低钠/高氨/感染 + 医师评估停用抗胆碱药/苯二氮䓬类及阿片轮换'],
            ['非药物定向干预', '日间采光夜间降噪 + 佩戴眼镜助听器 + 日历时钟 + 熟悉家属陪伴 + 禁擅自加镇静药与捆绑约束'],
            ['短期小剂量对症药', '仅限高危激越/惊恐幻觉场景，医师评估后短期小剂量氟哌啶醇或奥氮平并核对 QTc，缓解后及时减停']
          ]
        },
        sources: [
          {
            org: 'ESMO / PubMed',
            doc: 'Delirium in adult cancer patients: ESMO Clinical Practice Guidelines (PMID 29992308)',
            version: 'ESMO 官方指南 · PubMed',
            url: 'https://pubmed.ncbi.nlm.nih.gov/29992308/',
            original: true,
            kind: 'fulltext',
            note: 'ESMO 肿瘤患者谵妄可逆诱因纠正、阿片轮换与非药物/药物管理路径条目'
          }
        ]
      },
      {
        id: 'trend',
        title: '发展趋势',
        intro: '以下仅列已发表文献或已公开登记的客观研究与量表实施进展，不作疗效推断或医疗建议。',
        points: [
          'Nu-DESC 与 RASS 在肿瘤及围术期病房的常规化筛查记录（Gaudreau JD et al., PMID 15857770；Sessler CN et al., PMID 12421743）：多项队列研究记录了每班次快速筛查提升淡漠型谵妄早期检出率的客观实施经验。',
          '多模态非药物家庭参与干预包（HELP / ABCDEF Bundle）登记趋势：ClinicalTrials.gov 已登记多项纳入家属床旁定向、感官辅助与早期活动的多中心临床试验。',
          '昼夜节律调节与精准去镇静策略研究：围绕右美托咪定、褪黑素受体激动剂（雷美替胺）改善 ICU/围术期睡眠-觉醒节律及最小剂量抗精神病药对症边界的干预与观察研究持续更新。'
        ],
        sources: [
          {
            org: 'PubMed / Nu-DESC',
            doc: 'Fast, systematic, and continuous delirium assessment in hospitalized patients: the nursing delirium screening scale (Gaudreau JD et al., J Pain Symptom Manage 2005, PMID 15857770)',
            version: 'Nu-DESC 原始量表文献 · PubMed',
            url: 'https://pubmed.ncbi.nlm.nih.gov/15857770/',
            original: true,
            kind: 'fulltext',
            note: 'PubMed 官方 Nu-DESC 护理谵妄筛查量表原始验证文献'
          },
          {
            org: 'ClinicalTrials.gov',
            doc: 'Delirium Clinical Trials Registry',
            version: '官方临床试验登记检索入口',
            url: 'https://clinicaltrials.gov/search?cond=Delirium',
            entry: true,
            kind: 'hub',
            note: 'ClinicalTrials.gov 谵妄（Delirium）官方公开登记检索页'
          }
        ]
      }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
