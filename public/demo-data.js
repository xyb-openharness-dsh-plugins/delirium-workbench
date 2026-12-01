/* 小清神宝（DeliriumPal）· 谵妄/急性意识改变（CX-010）· 演示数据（全部为合成示例资料） */
(function (global) {
  'use strict';

  var APP_INFO = {
    version: 'v0.2.0',
    build: '2026-12-01',
    notice: '演示数据（合成示例）· 仅做第①层客观事实梳理与第②层患者向解释 · 不作精神科诊断，不替代临床医生评估与处方'
  };

  var METRIC_GROUPS = [
    {
      key: 'oxygen_metabolic',
      title: '氧合与代谢可逆诱因核心指标',
      order: 1,
      desc: '血氧饱和度（SpO₂）、指尖/空腹血糖（Glu）、血钠（Na⁺）与白蛋白校正血钙（Ca）——红线 1 必查可逆器质诱因'
    },
    {
      key: 'encephalopathy_inflam',
      title: '脑病负荷与隐匿感染监测',
      order: 2,
      desc: '血氨（Ammonia）与 C-反应蛋白（CRP）——核查肝性脑病负荷及老年/肿瘤患者不发热的隐匿感染诱因'
    },
    {
      key: 'consciousness_discrete',
      title: '意识筛查与发作频次离散节点（离散点模式）',
      order: 3,
      desc: 'Nu-DESC 谵妄筛查评分与每日昼夜颠倒/幻觉定向障碍发作次数（一图秀使用 chartMode: "dots" 离散点呈现，不强行连线）'
    }
  ];

  var METRIC_DEFS = [
    {
      code: 'spo2',
      title: '血氧饱和度（SpO₂）',
      shortTitle: '血氧 SpO₂',
      unit: '%',
      group: 'oxygen_metabolic',
      kind: 'numeric',
      chartMode: 'line',
      refRange: '95–100 %',
      safetyNote: '红线 1 必查项：SpO₂ < 94%（尤其 < 90%）所致脑缺氧是肿瘤及术后患者突发夜间躁动或定向障碍的首要可逆诱因，须立即核对吸氧管路、痰液阻塞、肺炎或胸腔积液并通知医生。'
    },
    {
      code: 'glu',
      title: '指尖/空腹血糖（Glu）',
      shortTitle: '血糖 Glu',
      unit: 'mmol/L',
      group: 'oxygen_metabolic',
      kind: 'numeric',
      chartMode: 'line',
      refRange: '3.9–6.1 mmol/L',
      safetyNote: '红线 1 必查项：任何突发意识模糊、冷汗、言语混乱或嗜睡均应第一时间测床旁血糖，严防低血糖（< 3.9 mmol/L）伪装为精神异常或造成脑损伤，同时警惕 > 16.7 mmol/L 高渗状态。'
    },
    {
      code: 'na',
      title: '血钠（Na⁺）',
      shortTitle: '血钠 Na⁺',
      unit: 'mmol/L',
      group: 'oxygen_metabolic',
      kind: 'numeric',
      chartMode: 'line',
      refRange: '135–145 mmol/L',
      safetyNote: '红线 1 必查项：低钠血症（< 135 mmol/L，尤其 < 128 mmol/L）极易诱发淡漠、嗜睡、反应迟缓等活动抑制型谵妄；纠钠速率由临床医生严格受控（24h 升高不超过 8–10 mmol/L）以防渗透性脱髓鞘。'
    },
    {
      code: 'ca',
      title: '校正血钙（Ca）',
      shortTitle: '校正血钙 Ca',
      unit: 'mmol/L',
      group: 'oxygen_metabolic',
      kind: 'numeric',
      chartMode: 'line',
      refRange: '2.10–2.60 mmol/L',
      safetyNote: '红线 1 核心诱因：肺癌/乳腺癌/多发性骨髓瘤骨转移患者校正血钙 > 2.60 mmol/L（尤其 ≥ 3.00 mmol/L）常引发急性视幻觉、嗜睡与意识混乱，须及时报告医生评估等渗盐水水化与降钙治疗。'
    },
    {
      code: 'ammonia',
      title: '血氨（Ammonia）',
      shortTitle: '血氨 NH₃',
      unit: 'µmol/L',
      group: 'encephalopathy_inflam',
      kind: 'numeric',
      chartMode: 'line',
      refRange: '18–60 µmol/L',
      safetyNote: '肝转移、门脉低灌注或连续多日便秘肠道产氨增加时，血氨 > 60 µmol/L（尤其 > 100 µmol/L）可诱发扑翼样震颤、昼夜颠倒与淡漠嗜睡，记录排便次数供临床医生评估通便降氨。'
    },
    {
      code: 'crp',
      title: 'C-反应蛋白（CRP）',
      shortTitle: 'C-反应蛋白 CRP',
      unit: 'mg/L',
      group: 'encephalopathy_inflam',
      kind: 'numeric',
      chartMode: 'line',
      refRange: '0.0–10.0 mg/L',
      safetyNote: '老年与晚期肿瘤患者发生肺部感染、尿路感染或导管感染时可能不伴明显高热，常以 CRP > 10 mg/L 合并突发意识波动或淡漠型谵妄为早期表现。'
    },
    {
      code: 'nudesc_score',
      title: 'Nu-DESC 谵妄筛查评分',
      shortTitle: 'Nu-DESC 评分',
      unit: '分',
      group: 'consciousness_discrete',
      kind: 'discrete',
      chartMode: 'dots',
      refRange: '0–1 分 (<2)',
      safetyNote: '离散节点指标（chartMode: dots）：定向障碍、不恰当行为、不恰当沟通、错觉/幻觉、精神运动迟滞 5 项各 0–2 分（总分 0–10）；≥ 2 分提示显著意识波动事实，须结合 CAM 4 要素与 RASS 请临床医生核对，严防漏判淡漠型谵妄。'
    },
    {
      code: 'delirium_episodes',
      title: '每日昼夜颠倒/幻觉定向障碍发作次数',
      shortTitle: '夜间幻觉/定向发作',
      unit: '次/日',
      group: 'consciousness_discrete',
      kind: 'discrete',
      chartMode: 'dots',
      refRange: '0 次/日',
      safetyNote: '离散节点指标（chartMode: dots）：记录每日夜间不眠躁动、认错时间人物、视听幻觉、摸索拔管或白日异常昏睡发作频次；一线坚持非药物定向陪伴，严禁照护者自行喂服苯二氮䓬类安眠药或捆绑约束。'
    }
  ];

  var PROFILES = {
    'del-a': {
      profileKey: 'del-a',
      name: '陆先生（示例）',
      tag: '肺癌骨转移高钙+阿片蓄积急性期',
      is_demo: 1,
      createdOn: '2026-10-18',
      meta: {
        stageLabel: '68 岁右肺腺癌骨转移 · 高钙血症合并吗啡加量蓄积后夜间定向障碍与视幻觉急性期',
        subtypeNote: '活动亢进为主混合型（RASS +2 / -1）· 校正血钙 3.24 → 2.36 mmol/L · Nu-DESC 7 → 1 分',
        conditionNote: '68 岁肺癌骨转移患者高钙血症（3.24 mmol/L）合并吗啡蓄积及低氧诱发急性谵妄与夜间视幻觉定向障碍（急性期缓解过程）',
        camFacts: '已记录 CAM 4 要素：24h 内急性起病且夜间日落加重、注意力明显涣散、思维言语离题、意识水平波动（RASS +2 至 -1）；Nu-DESC 首日 7 分回落至 1 分',
        causeScreening: '已完成可逆器质诱因排查：校正血钙 3.24 mmol/L、SpO₂ 91%、便秘 4 日伴血氨 68 µmol/L、CRP 28.5 mg/L、院外吗啡缓释片翻倍致蓄积；床旁血糖 5.6 mmol/L 排除低血糖',
        preferInterventional: true
      },
      actionPlan: [
        '红线一（先查可逆器质诱因 + 防漏判淡漠型）：已锁定高钙血症（3.24 mmol/L）、低氧（SpO₂ 91%）、便秘轻度高氨（68 µmol/L）及吗啡蓄积四大可逆诱因；若后续白天突然变得异常安静昏睡，切勿当作普通疲乏，须即刻核查 Nu-DESC 与血钙/血氧。',
        '红线二（非药物定向优先 + 严禁擅自加镇静安眠药/物理约束）：坚持女儿床旁温和定向陪伴、日间采光、夜间降噪、佩戴老花镜与助听器、床头大字日历时钟；严禁家属自行喂服艾司唑仑/地西泮等苯二氮䓬类安眠药，严禁使用绳带捆绑手腕。',
        '阿片轮换与对症减停复核：记录芬太尼透皮贴镇痛平稳度、每日排便与饮水出入量，奥氮平 2.5mg qn 短期过渡 5 晚后已按医嘱停药，复查血钙与 QTc 供肿瘤内科医师评估。'
      ],
      workups: [
        {
          id: 'wa-1',
          date: '2026-10-18',
          category: 'CAM四要素与Nu-DESC客观核对',
          title: '入院首日 CAM 4 要素、Nu-DESC 与 RASS 客观记录',
          cam_elements: '①急性起病夜间日落恶化 ②倒数20至1仅3个即中断 ③言语离题称要赶火车 ④夜间RASS+2清晨RASS-1',
          rass_note: '夜间 +2（躁动焦虑、试图拔鼻氧管），清晨 -1（短暂嗜睡）',
          motor_pattern: '活动亢进为主混合型（Hyperactive / Mixed）',
          trigger_factor: '院外3天前吗啡缓释片30mg→60mg q12h翻倍 + 纳差脱水 + 便秘4日',
          medication_review: '吗啡缓释片蓄积（伴轻微肌阵挛），未服苯二氮䓬类',
          result: 'Nu-DESC 总分 7 分（定向障碍2 + 不恰当拔管行为2 + 不恰当沟通1 + 视幻觉2 + 迟滞0），记录客观事实交主管医师复核，不自动作精神科结论',
          status: '已确认',
          source: '肿瘤内科病房床旁评估'
        },
        {
          id: 'wa-2',
          date: '2026-10-18',
          category: '可逆器质诱因全套排查',
          title: '急查血氧、床旁血糖、校正血钙、血钠、血氨与 CRP',
          cam_elements: '同步排查 CHIMBOP 可逆诱因矩阵',
          rass_note: 'RASS +2',
          motor_pattern: '活动亢进为主混合型',
          trigger_factor: '骨转移重度高钙血症 + 痰液潴留低氧 + 便秘高氨',
          medication_review: '由主管医师启动吗啡减量并轮换为芬太尼透皮贴，严禁加用苯二氮䓬类',
          result: 'SpO₂ 91%、床旁 Glu 5.6 mmol/L（排除低血糖）、Na⁺ 138 mmol/L、校正血钙 Ca 3.24 mmol/L（重度高钙）、血氨 68 µmol/L、CRP 28.5 mg/L；头颅 CT 未见急性出血或脑疝',
          status: '已确认',
          source: '急诊生化 / 放射科'
        },
        {
          id: 'wa-3',
          date: '2026-11-02',
          category: '意识恢复与诱因复核',
          title: '纠正高钙、阿片轮换及非药物定向 2 周后复评',
          cam_elements: '昼夜节律恢复，能准确辨认女儿、日期与病房，注意力测试顺利完成',
          rass_note: 'RASS 0（清醒平静）',
          motor_pattern: '意识清晰平稳',
          trigger_factor: '可逆诱因均已纠正，每日排便通畅',
          medication_review: '芬太尼透皮贴镇痛平稳，短期奥氮平已于 10-24 按医嘱停药',
          result: '校正血钙回落至 2.36 mmol/L、SpO₂ 98%、血氨 34 µmol/L、CRP 5.2 mg/L，Nu-DESC 降至 1 分，夜间视幻觉与定向障碍发作降至 0 次/日',
          status: '已确认',
          source: '肿瘤内科随访记录'
        }
      ],
      labs: [
        { id: 'la-1', code: 'spo2', value: 91, unit: '%', date: '2026-10-18', org: '病房监护', method: '指脉氧', refRange: '95–100', drugNote: '吗啡加量伴痰液潴留低氧，即刻鼻导管吸氧', source: '急诊床旁' },
        { id: 'la-2', code: 'spo2', value: 94, unit: '%', date: '2026-10-21', org: '病房监护', method: '指脉氧', refRange: '95–100', drugNote: '低流量吸氧 + 雾化拍背排痰', source: '住院监测' },
        { id: 'la-3', code: 'spo2', value: 96, unit: '%', date: '2026-10-24', org: '病房监护', method: '指脉氧', refRange: '95–100', source: '住院监测' },
        { id: 'la-4', code: 'spo2', value: 97, unit: '%', date: '2026-10-28', org: '病房监护', method: '指脉氧', refRange: '95–100', source: '住院监测' },
        { id: 'la-5', code: 'spo2', value: 98, unit: '%', date: '2026-11-02', org: '病房监护', method: '指脉氧', refRange: '95–100', drugNote: '脱氧下氧合稳定', source: '出院前评估' },

        { id: 'la-6', code: 'glu', value: 5.6, unit: 'mmol/L', date: '2026-10-18', org: '床旁快速血糖', method: '指尖血', refRange: '3.9–6.1', drugNote: '第一时间排除低血糖', source: '急诊床旁' },
        { id: 'la-7', code: 'glu', value: 5.4, unit: 'mmol/L', date: '2026-10-21', org: '床旁快速血糖', method: '指尖血', refRange: '3.9–6.1', source: '住院监测' },
        { id: 'la-8', code: 'glu', value: 5.2, unit: 'mmol/L', date: '2026-10-24', org: '床旁快速血糖', method: '指尖血', refRange: '3.9–6.1', source: '住院监测' },
        { id: 'la-9', code: 'glu', value: 5.3, unit: 'mmol/L', date: '2026-10-28', org: '床旁快速血糖', method: '指尖血', refRange: '3.9–6.1', source: '住院监测' },
        { id: 'la-10', code: 'glu', value: 5.1, unit: 'mmol/L', date: '2026-11-02', org: '本院检验科', method: '静脉空腹', refRange: '3.9–6.1', source: '出院前复查' },

        { id: 'la-11', code: 'na', value: 138, unit: 'mmol/L', date: '2026-10-18', org: '本院检验科', method: '离子选择电极', refRange: '135–145', source: '急诊生化' },
        { id: 'la-12', code: 'na', value: 139, unit: 'mmol/L', date: '2026-10-21', org: '本院检验科', method: '离子选择电极', refRange: '135–145', source: '住院生化' },
        { id: 'la-13', code: 'na', value: 140, unit: 'mmol/L', date: '2026-10-24', org: '本院检验科', method: '离子选择电极', refRange: '135–145', source: '住院生化' },
        { id: 'la-14', code: 'na', value: 139, unit: 'mmol/L', date: '2026-10-28', org: '本院检验科', method: '离子选择电极', refRange: '135–145', source: '住院生化' },
        { id: 'la-15', code: 'na', value: 140, unit: 'mmol/L', date: '2026-11-02', org: '本院检验科', method: '离子选择电极', refRange: '135–145', source: '出院前生化' },

        { id: 'la-16', code: 'ca', value: 3.24, unit: 'mmol/L', date: '2026-10-18', org: '本院检验科', method: '白蛋白校正钙', refRange: '2.10–2.60', drugNote: '骨转移重度高钙血症，启动等渗水化+唑来膦酸 4mg', source: '急诊生化' },
        { id: 'la-17', code: 'ca', value: 2.96, unit: 'mmol/L', date: '2026-10-21', org: '本院检验科', method: '白蛋白校正钙', refRange: '2.10–2.60', drugNote: '水化降钙第 3 日下降', source: '住院生化' },
        { id: 'la-18', code: 'ca', value: 2.68, unit: 'mmol/L', date: '2026-10-24', org: '本院检验科', method: '白蛋白校正钙', refRange: '2.10–2.60', source: '住院生化' },
        { id: 'la-19', code: 'ca', value: 2.48, unit: 'mmol/L', date: '2026-10-28', org: '本院检验科', method: '白蛋白校正钙', refRange: '2.10–2.60', source: '住院生化' },
        { id: 'la-20', code: 'ca', value: 2.36, unit: 'mmol/L', date: '2026-11-02', org: '本院检验科', method: '白蛋白校正钙', refRange: '2.10–2.60', drugNote: '校正血钙回落至参考范围', source: '出院前生化' },

        { id: 'la-21', code: 'ammonia', value: 68, unit: 'µmol/L', date: '2026-10-18', org: '本院检验科', method: '酶法', refRange: '18–60', drugNote: '便秘 4 日伴轻度升高，乳果糖通便', source: '急诊生化' },
        { id: 'la-22', code: 'ammonia', value: 54, unit: 'µmol/L', date: '2026-10-21', org: '本院检验科', method: '酶法', refRange: '18–60', source: '住院生化' },
        { id: 'la-23', code: 'ammonia', value: 45, unit: 'µmol/L', date: '2026-10-24', org: '本院检验科', method: '酶法', refRange: '18–60', source: '住院生化' },
        { id: 'la-24', code: 'ammonia', value: 38, unit: 'µmol/L', date: '2026-10-28', org: '本院检验科', method: '酶法', refRange: '18–60', source: '住院生化' },
        { id: 'la-25', code: 'ammonia', value: 34, unit: 'µmol/L', date: '2026-11-02', org: '本院检验科', method: '酶法', refRange: '18–60', source: '出院前生化' },

        { id: 'la-26', code: 'crp', value: 28.5, unit: 'mg/L', date: '2026-10-18', org: '本院检验科', method: '免疫比浊', refRange: '0.0–10.0', drugNote: '伴轻度肺部渗出', source: '急诊检验' },
        { id: 'la-27', code: 'crp', value: 21.0, unit: 'mg/L', date: '2026-10-21', org: '本院检验科', method: '免疫比浊', refRange: '0.0–10.0', source: '住院检验' },
        { id: 'la-28', code: 'crp', value: 14.2, unit: 'mg/L', date: '2026-10-24', org: '本院检验科', method: '免疫比浊', refRange: '0.0–10.0', source: '住院检验' },
        { id: 'la-29', code: 'crp', value: 8.6, unit: 'mg/L', date: '2026-10-28', org: '本院检验科', method: '免疫比浊', refRange: '0.0–10.0', source: '住院检验' },
        { id: 'la-30', code: 'crp', value: 5.2, unit: 'mg/L', date: '2026-11-02', org: '本院检验科', method: '免疫比浊', refRange: '0.0–10.0', source: '出院前检验' },

        { id: 'la-31', code: 'nudesc_score', value: 7, unit: '分', date: '2026-10-18', org: '病房护理评估', method: 'Nu-DESC 离散节点', refRange: '0–1 (<2)', drugNote: '定向2+行为2+沟通1+视幻觉2+迟滞0', source: '护理评估单' },
        { id: 'la-32', code: 'nudesc_score', value: 5, unit: '分', date: '2026-10-21', org: '病房护理评估', method: 'Nu-DESC 离散节点', refRange: '0–1 (<2)', source: '护理评估单' },
        { id: 'la-33', code: 'nudesc_score', value: 3, unit: '分', date: '2026-10-24', org: '病房护理评估', method: 'Nu-DESC 离散节点', refRange: '0–1 (<2)', source: '护理评估单' },
        { id: 'la-34', code: 'nudesc_score', value: 2, unit: '分', date: '2026-10-28', org: '病房护理评估', method: 'Nu-DESC 离散节点', refRange: '0–1 (<2)', source: '护理评估单' },
        { id: 'la-35', code: 'nudesc_score', value: 1, unit: '分', date: '2026-11-02', org: '病房护理评估', method: 'Nu-DESC 离散节点', refRange: '0–1 (<2)', drugNote: '仅偶有轻微疲劳感，定向清晰', source: '出院前评估' },

        { id: 'la-36', code: 'delirium_episodes', value: 5, unit: '次/日', date: '2026-10-18', org: '家属陪护记录', method: '离散事件计数', refRange: '0', drugNote: '夜间多次见墙上人影飞虫并试图拔氧管', source: '陪护观察单' },
        { id: 'la-37', code: 'delirium_episodes', value: 3, unit: '次/日', date: '2026-10-21', org: '家属陪护记录', method: '离散事件计数', refRange: '0', source: '陪护观察单' },
        { id: 'la-38', code: 'delirium_episodes', value: 2, unit: '次/日', date: '2026-10-24', org: '家属陪护记录', method: '离散事件计数', refRange: '0', source: '陪护观察单' },
        { id: 'la-39', code: 'delirium_episodes', value: 1, unit: '次/日', date: '2026-10-28', org: '家属陪护记录', method: '离散事件计数', refRange: '0', source: '陪护观察单' },
        { id: 'la-40', code: 'delirium_episodes', value: 0, unit: '次/日', date: '2026-11-02', org: '家属陪护记录', method: '离散事件计数', refRange: '0', drugNote: '夜间整夜安睡，无幻觉定向障碍', source: '陪护观察单' }
      ],
      treatments: [
        {
          id: 'ta-1',
          kind: 'cause_correction',
          date: '2026-10-18',
          endDate: '2026-11-02',
          title: '等渗盐水水化 + 唑来膦酸 4mg 降钙 + 吗啡轮换芬太尼贴 + 吸氧通便',
          category: '可逆诱因纠正',
          detail: '针对重度高钙血症（3.24 mmol/L）予等渗生理盐水充分水化并静脉滴注唑来膦酸 4mg；由主管医师将蓄积吗啡按等效剂量减量轮换为芬太尼透皮贴，配合低流量鼻导管吸氧与乳果糖通便排氨。',
          safetyNote: '红线 1 核对：持续复查校正血钙、SpO₂ 与排便情况；任何止痛药剂量变动均须经主诊医生核算。',
          status: '可逆诱因均已稳控',
          org: '肿瘤内科住院部'
        },
        {
          id: 'ta-2',
          kind: 'non_pharm_reorientation',
          date: '2026-10-18',
          endDate: '2026-11-02',
          title: '昼夜节律光照 + 女儿床旁定向陪伴 + 佩戴眼镜助听器 + 免除约束',
          category: '非药物定向干预',
          detail: '白天拉开窗帘保证自然光照并协助佩戴老花镜与助听器，床头放置大字日历时钟；夜间保持柔暗夜灯并由熟悉亲属温和沟通安抚，集中护理减少半夜打扰，严格免除手腕捆绑约束。',
          safetyNote: '红线 2 铁律：非药物环境定向一线优先，严禁家属私自喂服地西泮、艾司唑仑等苯二氮䓬类安眠药。',
          status: '持续落实中',
          org: '病房护理与家属协同'
        },
        {
          id: 'ta-3',
          kind: 'short_term_antipsychotic',
          date: '2026-10-18',
          endDate: '2026-10-23',
          title: '短期小剂量奥氮平 2.5mg qn 过渡 5 晚（QTc 422ms 正常后停用）',
          category: '短期小剂量对症药',
          detail: '因首夜存在严重视幻觉惊恐与拔管风险，主管医师复核心电图 QTc 422ms 正常后予奥氮平 2.5mg 睡前小剂量口服 5 晚；10-23 幻觉消退且血钙显著回落后于 10-24 及时停用。',
          safetyNote: '仅在严重激越/拔管高风险时由主管医师短期最小有效剂量开具，症状缓解后及时减停，不作长期助眠药使用。',
          status: '已按医嘱减停',
          org: '肿瘤内科 / 姑息医学科'
        }
      ],
      questions: [
        { id: 'qa-1', date: '2026-11-02', text: '校正血钙已降至 2.36 mmol/L，出院后下次复查血钙与骨改良药物（唑来膦酸/地舒单抗）间隔多久合适？', answered: false, is_private: false },
        { id: 'qa-2', date: '2026-11-02', text: '更换芬太尼透皮贴后若突发爆发性骨痛，安全解救方案是什么？哪些止痛/助眠药属于绝对禁碰清单？', answered: false, is_private: false },
        { id: 'qa-3', date: '2026-11-02', text: '出院居家期间如果傍晚再次出现认错人或白日突然异常嗜睡，第一时间需要急查哪些项目？', answered: false, is_private: false }
      ],
      emergencyHospitals: [
        { id: 'eha-1', group: 'neuro_er', rank: 1, name: '市第一人民医院急诊科（示例）', dept: '急诊神经内科 + 放射科', doctor: '王医生（示例）', phone: '120 / 急诊分诊台', distance: '4.2 km', capability: '24h 头颅 CT/MRI、腰穿脑脊液、卒中/癫痫绿色通道', capabilityVerified: true, isPrimary: true, note: '新发局灶体征、抽搐或疑脑膜炎首选' },
        { id: 'eha-2', group: 'neuro_er', rank: 2, name: '省肿瘤医院急诊（示例）', dept: '急诊 + 神经肿瘤', doctor: '', phone: '急诊分诊台', distance: '11 km', capability: '头颅增强 MRI、脑转移脱水与放疗评估', capabilityVerified: false, isPrimary: false, note: '待电话确认夜间 MRI 是否开放' },
        { id: 'eha-3', group: 'onc_metabolic', rank: 1, name: '三甲医院肿瘤内科与姑息支持联合病房（示例）', dept: '肿瘤内科', doctor: '李主任（示例）', phone: '病区护士站', distance: '6 km', capability: '高钙血症水化 + 双膦酸盐/地舒单抗、阿片轮换、感染与电解质纠正', capabilityVerified: true, isPrimary: true, note: '主诊 MDT，熟悉既往高钙与吗啡蓄积史' },
        { id: 'eha-4', group: 'psych_palliative', rank: 1, name: '三甲医院心理精神科会诊 + 安宁疗护病区（示例）', dept: '精神心理科 / 安宁疗护', doctor: '周医生（示例）', phone: '会诊中心', distance: '6 km', capability: '谵妄会诊、短期抗精神病药心电监护、终末期躁动安宁照护', capabilityVerified: true, isPrimary: true, note: '严重激越或终末期谵妄时联系' }
      ],
      scoreInputs: { cam_acute: 1, cam_inattention: 1, cam_disorganized: 1, cam_loc: 1, nd_disorientation: 2, nd_behavior: 1, nd_communication: 1, nd_illusions: 2, nd_psychomotor: 1, rass: 2, spo2: 91, ca: 3.24, na: 138, qtc: 462, savedAt: '2026-10-18' },
      hospitals: [
        { id: 'ha-1', name: '三甲医院肿瘤内科与姑息支持联合病房（示例）', role: '主诊 MDT', note: '肿瘤内科 + 姑息照护 + 临床药师联合随访' }
      ],
      reports: [
        { id: 'ra-1', title: '2026-10-18 急诊电解质/校正血钙/血氨/血气报告.pdf', date: '2026-10-18', type: '急诊生化', status: '已确认', source: '急诊检验科' },
        { id: 'ra-2', title: '2026-10-18 头颅平扫 CT 与 12 导联心电图(QTc).pdf', date: '2026-10-18', type: '影像心电', status: '已确认', source: '放射科/心电图室' },
        { id: 'ra-3', title: '2026-11-02 出院前生化复查与 Nu-DESC 评估单.pdf', date: '2026-11-02', type: '复查报告', status: '已整理', source: '本院检验科' }
      ],
      docs: [
        { id: 'da-1', title: '肿瘤内科出院小结与阿片轮换核对卡.pdf', filePath: 'reports/2026-11-02-delirium-discharge.pdf', mimeType: 'application/pdf', date: '2026-11-02' }
      ],
      savedTrials: [],
      journal: [
        { id: 'ja-1', date: '2026-11-02', mood: '意识清晰', note: '父亲今天精神很好，能清楚说出日期和早餐吃了什么，昨晚一觉睡到天亮，也没有再说看到天花板上有影子了。', is_private: false },
        { id: 'ja-2', date: '2026-10-19', mood: '陪护压力', note: '（私密）昨晚父亲一直要拔氧气管还认不出我，我一个人守在床边既害怕又自责，差点想找朋友借安眠药，幸好护士及时拦住并讲解了原因。', is_private: true }
      ]
    },

    'del-b': {
      profileKey: 'del-b',
      name: '沈女士（示例）',
      tag: '胃癌术后 ICU 转病房淡漠型恢复期',
      is_demo: 1,
      createdOn: '2026-10-15',
      meta: {
        stageLabel: '72 岁胃窦腺癌根治术后 ICU 转普通病房 · 活动抑制/淡漠型谵妄停用抗胆碱药与纠低钠恢复期',
        subtypeNote: '活动抑制/淡漠型（RASS -2 → 0）· 血钠 126 → 140 mmol/L · Nu-DESC 5 → 0 分（防漏判为普通疲乏）',
        conditionNote: '72 岁胃癌根治术后 ICU 转普通病房淡漠型/活动抑制型谵妄，经停用东莨菪碱/苯海拉明抗胆碱药、受控纠正低钠血症与昼夜节律定向干预进入康复恢复期',
        camFacts: '已记录 CAM 4 要素：ICU 转出 48h 内突发异常安静嗜睡且午后加重、注意力测试漏按、思维迟缓认错医护、意识水平降低（RASS -2 至 -1）；Nu-DESC 首日 5 分（精神运动迟滞 2 分）恢复至 0 分',
        causeScreening: '已完成可逆器质诱因排查：术后低钠血症 126 mmol/L、CRP 46.0 mg/L 伴轻度肺不张、丁溴东莨菪碱与苯海拉明抗胆碱能负荷叠加；排除低血糖（4.8 mmol/L）与高钙',
        preferInterventional: false
      },
      actionPlan: [
        '红线一（严防将淡漠型谵妄漏判为普通疲乏或抑郁）：术后或高龄肿瘤患者突然变得「异常安静、整天昏睡、叫醒慢半拍」，务必即刻启动 CAM/Nu-DESC 第 5 项迟滞核查与血钠/感染/抗胆碱药排查。',
        '红线二（非药物环境定向一线优先 + 拦截私自喂服阿普唑仑）：继续保持晨起开窗自然光、佩戴助听器与老花镜、床旁全家福定向对话与早日下床步行康复；彻底收起家属自备阿普唑仑片，严禁擅自服用镇静安眠药。',
        '低钠复查与用药清单把关：血钠已按安全速率从 126 稳步纠至 140 mmol/L，后续每次开具止吐、解痉或助眠药前均须向医生出示「避免抗胆碱能与苯二氮䓬类」提醒卡。'
      ],
      workups: [
        {
          id: 'wb-1',
          date: '2026-10-15',
          category: '淡漠型谵妄早期识别',
          title: 'ICU 转普通病房第 2 日 Nu-DESC 与 CAM 4 要素核查',
          cam_elements: '①转出ICU后48h急性起病午后迟钝 ②听数字1-2-1捏手连续漏按 ③把护士认作十年前邻居 ④嗜睡木僵倾向RASS-2',
          rass_note: 'RASS -2（轻度镇静，呼唤睁眼 < 10s）至 -1',
          motor_pattern: '活动抑制 / 淡漠型（Hypoactive Delirium）',
          trigger_factor: '家属初误以为术后普通疲乏与抑郁，查房护士经 Nu-DESC 及时识别',
          medication_review: '术中及术后使用丁溴东莨菪碱解痉针与苯海拉明（强抗胆碱负荷）；及时拦截家属自备阿普唑仑',
          result: 'Nu-DESC 5 分（定向障碍2 + 不恰当行为0 + 不恰当沟通1 + 幻觉0 + 精神运动迟滞2），即刻启动低钠、感染与抗胆碱药诱因排查',
          status: '已确认',
          source: '胃肠外科病房 / ICU 随访组'
        },
        {
          id: 'wb-2',
          date: '2026-10-15',
          category: '可逆诱因生化与药学核查',
          title: '术后电解质、血氨、CRP 与抗胆碱药核查',
          cam_elements: '同步核对可逆代谢及药物诱因',
          rass_note: 'RASS -2',
          motor_pattern: '活动抑制 / 淡漠型',
          trigger_factor: '术后胃肠减压丢失 + 低渗补液致低钠血症 126 mmol/L + 轻度肺不张炎症（CRP 46.0）',
          medication_review: '立即停用丁溴东莨菪碱与苯海拉明，拔除不必要留置导尿管',
          result: 'Na⁺ 126 mmol/L（中重度低钠）、SpO₂ 94%、Glu 4.8 mmol/L、校正 Ca 2.22 mmol/L、血氨 48 µmol/L、CRP 46.0 mg/L；按每日升高 ≤6–8 mmol/L 受控纠钠',
          status: '已确认',
          source: '外科检验 / 临床药师会诊'
        },
        {
          id: 'wb-3',
          date: '2026-11-01',
          category: '康复期定向功能复评',
          title: '停抗胆碱药、纠钠与非药物定向康复 16 日复评',
          cam_elements: '时间地点人物定向完全准确，主动交流与进食意愿恢复，注意力测试满分',
          rass_note: 'RASS 0（清醒平静）',
          motor_pattern: '意识清晰恢复期',
          trigger_factor: '血钠正常、炎症消退、无抗胆碱或镇静药暴露',
          medication_review: '无抗胆碱能药物及苯二氮䓬类暴露',
          result: 'Na⁺ 140 mmol/L、SpO₂ 98%、CRP 4.5 mg/L、Nu-DESC 0 分，每日定向障碍发作 0 次/日',
          status: '已确认',
          source: '胃肠外科康复评估'
        }
      ],
      labs: [
        { id: 'lb-1', code: 'spo2', value: 94, unit: '%', date: '2026-10-15', org: '病房监护', method: '指脉氧', refRange: '95–100', drugNote: '术后轻度肺不张，配合呼吸训练', source: '病房监测' },
        { id: 'lb-2', code: 'spo2', value: 96, unit: '%', date: '2026-10-19', org: '病房监护', method: '指脉氧', refRange: '95–100', source: '病房监测' },
        { id: 'lb-3', code: 'spo2', value: 97, unit: '%', date: '2026-10-23', org: '病房监护', method: '指脉氧', refRange: '95–100', source: '病房监测' },
        { id: 'lb-4', code: 'spo2', value: 98, unit: '%', date: '2026-10-27', org: '病房监护', method: '指脉氧', refRange: '95–100', source: '病房监测' },
        { id: 'lb-5', code: 'spo2', value: 98, unit: '%', date: '2026-11-01', org: '病房监护', method: '指脉氧', refRange: '95–100', source: '出院评估' },

        { id: 'lb-6', code: 'glu', value: 4.8, unit: 'mmol/L', date: '2026-10-15', org: '床旁快速血糖', method: '指尖血', refRange: '3.9–6.1', source: '床旁急查' },
        { id: 'lb-7', code: 'glu', value: 5.1, unit: 'mmol/L', date: '2026-10-19', org: '床旁快速血糖', method: '指尖血', refRange: '3.9–6.1', source: '病房监测' },
        { id: 'lb-8', code: 'glu', value: 5.3, unit: 'mmol/L', date: '2026-10-23', org: '床旁快速血糖', method: '指尖血', refRange: '3.9–6.1', source: '病房监测' },
        { id: 'lb-9', code: 'glu', value: 5.2, unit: 'mmol/L', date: '2026-10-27', org: '床旁快速血糖', method: '指尖血', refRange: '3.9–6.1', source: '病房监测' },
        { id: 'lb-10', code: 'glu', value: 5.4, unit: 'mmol/L', date: '2026-11-01', org: '本院检验科', method: '静脉空腹', refRange: '3.9–6.1', source: '出院复查' },

        { id: 'lb-11', code: 'na', value: 126, unit: 'mmol/L', date: '2026-10-15', org: '本院检验科', method: '离子选择电极', refRange: '135–145', drugNote: '中重度低钠血症，受控纠钠（≤6–8 mmol/L/24h）', source: '急查生化' },
        { id: 'lb-12', code: 'na', value: 131, unit: 'mmol/L', date: '2026-10-19', org: '本院检验科', method: '离子选择电极', refRange: '135–145', drugNote: '血钠平稳回升，精神反应明显好转', source: '住院生化' },
        { id: 'lb-13', code: 'na', value: 135, unit: 'mmol/L', date: '2026-10-23', org: '本院检验科', method: '离子选择电极', refRange: '135–145', source: '住院生化' },
        { id: 'lb-14', code: 'na', value: 138, unit: 'mmol/L', date: '2026-10-27', org: '本院检验科', method: '离子选择电极', refRange: '135–145', source: '住院生化' },
        { id: 'lb-15', code: 'na', value: 140, unit: 'mmol/L', date: '2026-11-01', org: '本院检验科', method: '离子选择电极', refRange: '135–145', drugNote: '恢复正常参考范围', source: '出院复查' },

        { id: 'lb-16', code: 'ca', value: 2.22, unit: 'mmol/L', date: '2026-10-15', org: '本院检验科', method: '白蛋白校正钙', refRange: '2.10–2.60', source: '急查生化' },
        { id: 'lb-17', code: 'ca', value: 2.25, unit: 'mmol/L', date: '2026-10-19', org: '本院检验科', method: '白蛋白校正钙', refRange: '2.10–2.60', source: '住院生化' },
        { id: 'lb-18', code: 'ca', value: 2.28, unit: 'mmol/L', date: '2026-10-23', org: '本院检验科', method: '白蛋白校正钙', refRange: '2.10–2.60', source: '住院生化' },
        { id: 'lb-19', code: 'ca', value: 2.30, unit: 'mmol/L', date: '2026-10-27', org: '本院检验科', method: '白蛋白校正钙', refRange: '2.10–2.60', source: '住院生化' },
        { id: 'lb-20', code: 'ca', value: 2.31, unit: 'mmol/L', date: '2026-11-01', org: '本院检验科', method: '白蛋白校正钙', refRange: '2.10–2.60', source: '出院复查' },

        { id: 'lb-21', code: 'ammonia', value: 48, unit: 'µmol/L', date: '2026-10-15', org: '本院检验科', method: '酶法', refRange: '18–60', source: '急查生化' },
        { id: 'lb-22', code: 'ammonia', value: 42, unit: 'µmol/L', date: '2026-10-19', org: '本院检验科', method: '酶法', refRange: '18–60', source: '住院生化' },
        { id: 'lb-23', code: 'ammonia', value: 36, unit: 'µmol/L', date: '2026-10-23', org: '本院检验科', method: '酶法', refRange: '18–60', source: '住院生化' },
        { id: 'lb-24', code: 'ammonia', value: 33, unit: 'µmol/L', date: '2026-10-27', org: '本院检验科', method: '酶法', refRange: '18–60', source: '住院生化' },
        { id: 'lb-25', code: 'ammonia', value: 30, unit: 'µmol/L', date: '2026-11-01', org: '本院检验科', method: '酶法', refRange: '18–60', source: '出院复查' },

        { id: 'lb-26', code: 'crp', value: 46.0, unit: 'mg/L', date: '2026-10-15', org: '本院检验科', method: '免疫比浊', refRange: '0.0–10.0', drugNote: '术后早期炎症合并肺不张', source: '急查检验' },
        { id: 'lb-27', code: 'crp', value: 29.4, unit: 'mg/L', date: '2026-10-19', org: '本院检验科', method: '免疫比浊', refRange: '0.0–10.0', source: '住院检验' },
        { id: 'lb-28', code: 'crp', value: 16.8, unit: 'mg/L', date: '2026-10-23', org: '本院检验科', method: '免疫比浊', refRange: '0.0–10.0', source: '住院检验' },
        { id: 'lb-29', code: 'crp', value: 9.2, unit: 'mg/L', date: '2026-10-27', org: '本院检验科', method: '免疫比浊', refRange: '0.0–10.0', source: '住院检验' },
        { id: 'lb-30', code: 'crp', value: 4.5, unit: 'mg/L', date: '2026-11-01', org: '本院检验科', method: '免疫比浊', refRange: '0.0–10.0', source: '出院复查' },

        { id: 'lb-31', code: 'nudesc_score', value: 5, unit: '分', date: '2026-10-15', org: '病房护理评估', method: 'Nu-DESC 离散节点', refRange: '0–1 (<2)', drugNote: '定向2+沟通1+精神运动迟滞2（淡漠型突出）', source: '护理评估单' },
        { id: 'lb-32', code: 'nudesc_score', value: 3, unit: '分', date: '2026-10-19', org: '病房护理评估', method: 'Nu-DESC 离散节点', refRange: '0–1 (<2)', source: '护理评估单' },
        { id: 'lb-33', code: 'nudesc_score', value: 2, unit: '分', date: '2026-10-23', org: '病房护理评估', method: 'Nu-DESC 离散节点', refRange: '0–1 (<2)', source: '护理评估单' },
        { id: 'lb-34', code: 'nudesc_score', value: 1, unit: '分', date: '2026-10-27', org: '病房护理评估', method: 'Nu-DESC 离散节点', refRange: '0–1 (<2)', source: '护理评估单' },
        { id: 'lb-35', code: 'nudesc_score', value: 0, unit: '分', date: '2026-11-01', org: '病房护理评估', method: 'Nu-DESC 离散节点', refRange: '0–1 (<2)', drugNote: '淡漠迟滞完全消退', source: '出院评估' },

        { id: 'lb-36', code: 'delirium_episodes', value: 4, unit: '次/日', date: '2026-10-15', org: '家属陪护记录', method: '离散事件计数', refRange: '0', drugNote: '白日异常昏睡难唤醒合并昼夜颠倒错认', source: '陪护观察单' },
        { id: 'lb-37', code: 'delirium_episodes', value: 2, unit: '次/日', date: '2026-10-19', org: '家属陪护记录', method: '离散事件计数', refRange: '0', source: '陪护观察单' },
        { id: 'lb-38', code: 'delirium_episodes', value: 1, unit: '次/日', date: '2026-10-23', org: '家属陪护记录', method: '离散事件计数', refRange: '0', source: '陪护观察单' },
        { id: 'lb-39', code: 'delirium_episodes', value: 0, unit: '次/日', date: '2026-10-27', org: '家属陪护记录', method: '离散事件计数', refRange: '0', source: '陪护观察单' },
        { id: 'lb-40', code: 'delirium_episodes', value: 0, unit: '次/日', date: '2026-11-01', org: '家属陪护记录', method: '离散事件计数', refRange: '0', drugNote: '日间互动主动，夜间安稳入睡', source: '陪护观察单' }
      ],
      treatments: [
        {
          id: 'tb-1',
          kind: 'cause_correction',
          date: '2026-10-15',
          endDate: '2026-10-27',
          title: '停用东莨菪碱/苯海拉明 + 受控纠正低钠（126→138）+ 拔除导尿管',
          category: '可逆诱因纠正',
          detail: '临床药师与主管医师核查后立即停用丁溴东莨菪碱解痉针及苯海拉明，消除强抗胆碱负荷；按每日升高 ≤6–8 mmol/L 安全速率补充氯化钠纠正低钠血症，并拔除不必要导尿管、开展肺部呼吸康复。',
          safetyNote: '红线 1 核对：淡漠型谵妄须优先清除抗胆碱药物负荷并受控纠正低钠，严禁误当普通术后虚弱观察。',
          status: '可逆诱因已完全清除',
          org: '胃肠外科 / 临床药师'
        },
        {
          id: 'tb-2',
          kind: 'non_pharm_reorientation',
          date: '2026-10-15',
          endDate: '2026-11-01',
          title: '日间采光 + 佩戴助听器眼镜 + 全家福定向对话 + 早期步行康复',
          category: '非药物定向干预',
          detail: '晨起准时开窗采光并协助佩戴助听器与老花镜，家属携带全家福照片每日 3 次温和定向提醒时间与手术康复进展，鼓励床边坐起与走廊步行；及时拦截家属自备阿普唑仑片。',
          safetyNote: '红线 2 铁律：淡漠型谵妄核心依靠日间感官激活与昼夜节律重建，严禁自行喂服苯二氮䓬类安眠药。',
          status: '康复效果良好',
          org: '护理团队与家属'
        },
        {
          id: 'tb-3',
          kind: 'short_term_antipsychotic',
          date: '2026-10-15',
          endDate: '2026-10-17',
          title: '夜间节律倒置短暂错觉极小剂量奥氮平 1.25mg 过渡 2 晚即停',
          category: '短期小剂量对症药',
          detail: '淡漠型谵妄以非药物激活与清除诱因为绝对核心；仅在 10-15 至 10-16 夜间严重睡眠-觉醒节律倒置伴短暂错觉时由主管医师予 1.25mg 极小剂量过渡 2 晚，随后即停用。',
          safetyNote: '淡漠型谵妄不常规持续使用镇静性抗精神病药，任何短期对症药物均由主管医师评估后及时停用。',
          status: '已按医嘱停用',
          org: '胃肠外科 / 会诊医师'
        }
      ],
      questions: [
        { id: 'qb-1', date: '2026-11-01', text: '母亲术后恢复期出院后，后续辅助化疗期间哪些止吐药或抗过敏药含抗胆碱成分需要提前提醒医生规避？', answered: false, is_private: false },
        { id: 'qb-2', date: '2026-11-01', text: '居家复查电解质血钠的间隔周期怎么安排？如果饮食偏清淡需要留意哪些低钠早期信号？', answered: false, is_private: false }
      ],
      emergencyHospitals: [
        { id: 'ehb-1', group: 'neuro_er', rank: 1, name: '区中心医院急诊科（示例）', dept: '急诊 + 神经内科', doctor: '', phone: '120 / 急诊分诊台', distance: '3 km', capability: '24h 头颅 CT、急诊生化电解质', capabilityVerified: true, isPrimary: true, note: '距离最近，突发意识下降先就近排除结构性病变' },
        { id: 'ehb-2', group: 'onc_metabolic', rank: 1, name: '胃肠外科与老年围术期康复门诊（示例）', dept: '胃肠外科 / 老年医学', doctor: '赵医生（示例）', phone: '门诊预约', distance: '8 km', capability: '术后低钠纠正、感染排查与营养支持', capabilityVerified: true, isPrimary: true, note: '术后随访中心' },
        { id: 'ehb-3', group: 'psych_palliative', rank: 1, name: '市精神卫生中心联络会诊（示例）', dept: '联络精神科', doctor: '', phone: '会诊预约', distance: '15 km', capability: '谵妄与抑郁鉴别、淡漠型谵妄评估', capabilityVerified: false, isPrimary: false, note: '待确认是否接收外院会诊' }
      ],
      scoreInputs: { cam_acute: 1, cam_inattention: 1, cam_disorganized: null, cam_loc: 1, nd_disorientation: 1, nd_behavior: 0, nd_communication: 1, nd_illusions: 0, nd_psychomotor: 2, rass: -2, spo2: 96, ca: 2.28, na: 126, qtc: null, savedAt: '2026-10-15' },
      hospitals: [
        { id: 'hb-1', name: '胃肠外科与老年围术期康复门诊（示例）', role: '术后随访中心', note: '外科术后营养、电解质与认知节律随访' }
      ],
      reports: [
        { id: 'rb-1', title: '2026-10-15 ICU 转出交接与 Nu-DESC 淡漠型筛查单.pdf', date: '2026-10-15', type: '护理评估', status: '已确认', source: '胃肠外科' },
        { id: 'rb-2', title: '2026-10-15 急查血钠(126)/CRP/血氨生化报告.pdf', date: '2026-10-15', type: '急诊生化', status: '已确认', source: '本院检验科' },
        { id: 'rb-3', title: '2026-11-01 术后康复期电解质与认知复评报告.pdf', date: '2026-11-01', type: '复查报告', status: '已确认', source: '本院检验科' }
      ],
      docs: [
        { id: 'db-1', title: '胃癌术后防谵妄药物规避提示卡.pdf', filePath: 'reports/2026-11-01-postop-delirium-card.pdf', mimeType: 'application/pdf', date: '2026-11-01' }
      ],
      savedTrials: [],
      journal: [
        { id: 'jb-1', date: '2026-11-01', mood: '稳步康复', note: '今天妈妈自己戴上老花镜看报纸，还提醒我下午两点要复查血钠，和刚从 ICU 转出来时判若两人。', is_private: false },
        { id: 'jb-2', date: '2026-10-16', mood: '照护反思', note: '（私密）之前还觉得妈妈不哭不闹很省心，差点错把淡漠型谵妄当成术后没力气，还险些给她吃安眠药，后怕不已。', is_private: true }
      ]
    }
  };

  var FICTIONAL_TRIALS = [
    {
      trialKey: 'DEMO-DEL-001',
      title: '【合成示例】肿瘤住院及姑息照护患者多模态非药物家庭定向干预（HELP/昼夜光照包）预防与缩短谵妄病程随机对照研究',
      studyType: 'Interventional',
      status: '示例条目（非真实招募 · 未核实）',
      country: '中国 / 多中心（示例）',
      sourceUrl: 'https://clinicaltrials.gov/search?cond=Delirium',
      snapshotDate: '2026-11-28',
      fictional: true
    },
    {
      trialKey: 'DEMO-DEL-002',
      title: '【合成示例】老年胃肠肿瘤术后 ICU 转普通病房 Nu-DESC 常规筛查早期识别淡漠型谵妄（Hypoactive Delirium）多中心观察研究',
      studyType: 'Observational',
      status: '示例条目（非真实招募 · 未核实）',
      country: '中国（示例）',
      sourceUrl: 'https://clinicaltrials.gov/search?cond=Delirium',
      snapshotDate: '2026-11-28',
      fictional: true
    },
    {
      trialKey: 'DEMO-HV-EXCLUSION-003',
      title: '【硬性排除对照示例】健康志愿者（Healthy Volunteers）褪黑素受体激动剂药代动力学与预防性疫苗安全性 I 期研究',
      studyType: 'Interventional',
      status: '仅招募健康受试者（用于验证硬性条件不满足排除 · 未核实）',
      country: '对照样本（示例）',
      sourceUrl: 'https://clinicaltrials.gov/',
      snapshotDate: '2026-11-28',
      fictional: true
    }
  ];

  var SNAPSHOT_META = {
    snapshotDate: '2026-11-28',
    recordCount: 91,
    relevant: 37,
    channels: ['ClinicalTrials.gov v2 API']
  };

  var REAL_SAMPLE_TRIALS = [];

  var EMERGENCY_HOSPITAL_GROUPS = [
    { key: 'neuro_er', label: '急诊神经内科与头颅影像组', short: '神经急诊/影像', need: '24h 头颅 CT/MRI、腰穿与卒中/癫痫绿色通道' },
    { key: 'onc_metabolic', label: '肿瘤内科代谢感染纠正组', short: '肿瘤代谢纠正', need: '高钙/低钠/低氧/感染/阿片蓄积的可逆诱因纠正能力' },
    { key: 'psych_palliative', label: '精神心理会诊与安宁组', short: '精神会诊/安宁', need: '谵妄会诊、短期抗精神病药心电监护与终末期安宁照护' }
  ];

  var CARE_PATHWAYS = [
    {
      code: 'METABOLIC_REVERSAL', icon: '🧪', title: '可逆诱因纠正', sub: '低氧 / 电解质 / 感染 / 阿片蓄积',
      linkedGroup: 'onc_metabolic', tone: 'ok',
      when: 'CAM 阳性或 Nu-DESC ≥2 时第一步：SpO₂、血糖、血钠、校正血钙、血氨、CRP、近期新增阿片/抗胆碱/苯二氮䓬类药物逐项排查',
      dims: { goal: '找到并纠正可逆病因（谵妄最常见且最有效的处理）', speed: '数小时–数天，随诱因纠正而改善', who: '肿瘤内科/主管医生 + 临床药师', risk: '纠正过快（如低钠快速补钠）有渗透性脱髓鞘风险，须遵医嘱', monitor: '复查电解质/血氧/感染指标；Nu-DESC 每班一次', home: '记录用药变更时间与症状起始时间，带全药盒就诊' }
    },
    {
      code: 'NON_PHARM_REORIENT', icon: '🕰️', title: '非药物定向陪护', sub: '昼夜节律 / 陪护 / 防拔管跌倒',
      linkedGroup: 'psych_palliative', tone: 'ok',
      when: '所有谵妄患者的基础措施；淡漠型与活动亢进型均适用，与其他路径并行',
      dims: { goal: '恢复定向、减少激越与跌倒拔管', speed: '持续执行，1–3 天可见节律改善', who: '家属/陪护 + 责任护士', risk: '几乎无药物风险；不当物理约束反而加重谵妄', monitor: '夜间睡眠、拔管/跌倒事件、RASS 每班记录', home: '大字日历时钟、眼镜助听器、日间采光夜间降噪、熟人陪伴' }
    },
    {
      code: 'ACUTE_AGITATION_HALO', icon: '⚠️', title: '严重激越短期对症', sub: '低剂量氟哌啶醇 / 奥氮平 + 监护',
      linkedGroup: 'psych_palliative', tone: 'warn',
      when: 'RASS ≥ +3 伤人/自伤或拔管、非药物措施无效时，由医生决定短期低剂量用药；非常规预防用药',
      dims: { goal: '短期控制危险激越、保障安全（不缩短谵妄病程）', speed: '数十分钟–数小时起效', who: '主管医生 / 精神科会诊处方', risk: 'QTc 延长、锥体外系反应、过度镇静；苯二氮䓬类可加重谵妄（酒精戒断除外）', monitor: '用药前后心电图 QTc（≥500 ms 慎用）、RASS、血压与呼吸', home: '家属严禁自行喂安眠药/镇静药；记录用药时间与反应' }
    },
    {
      code: 'CNS_STRUCTURAL_ER', icon: '🧠', title: '颅内结构性急诊', sub: '脑转移 / 脑膜炎 / 卒中 → CT/MRI',
      linkedGroup: 'neuro_er', tone: 'danger',
      when: '新发局灶神经体征、抽搐、剧烈头痛呕吐、发热颈抵抗，或诱因纠正后仍无改善 → 即刻急诊',
      dims: { goal: '排除并处理脑转移、出血/卒中、脑膜炎、非惊厥性癫痫持续状态', speed: '分钟–小时级，延误可致不可逆损害', who: '急诊科 + 神经内科 + 放射科（必要时神经外科/放疗）', risk: '转运途中误吸跌倒；增强造影需评估肾功能', monitor: 'GCS/瞳孔、生命体征、头颅影像与脑脊液结果', home: '拨打 120，带既往影像与用药清单，说明肿瘤病史' }
    }
  ];

  var PATHWAY_DIMS = [
    { key: 'goal', label: '目标' }, { key: 'speed', label: '起效/时窗' }, { key: 'who', label: '主导团队' },
    { key: 'risk', label: '主要风险' }, { key: 'monitor', label: '监测要点' }, { key: 'home', label: '家属可做' }
  ];

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  global.DEMO_DATA = {
    APP_INFO: APP_INFO,
    METRIC_GROUPS: METRIC_GROUPS,
    METRIC_DEFS: METRIC_DEFS,
    PROFILES: PROFILES,
    FICTIONAL_TRIALS: FICTIONAL_TRIALS,
    REAL_SAMPLE_TRIALS: REAL_SAMPLE_TRIALS,
    SNAPSHOT_META: SNAPSHOT_META,
    EMERGENCY_HOSPITAL_GROUPS: EMERGENCY_HOSPITAL_GROUPS,
    CARE_PATHWAYS: CARE_PATHWAYS,
    PATHWAY_DIMS: PATHWAY_DIMS,
    clone: clone
  };
})(typeof window !== 'undefined' ? window : globalThis);
