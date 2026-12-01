# 变更记录

只增不删；每条写清"改了什么 + 为什么 + 用户可见结果"。版本号与 VERSION、package.json 三处必须一致。

## 0.2.0 — 2026-12-01

- 对齐 vte-workbench v0.2 四大标准能力：
  - 顶栏首位新增「🚑 急诊医生接手卡」：30 秒 5 宫格（患者背景 / 当前意识评分 / 诱因危急值 / 用药与禁忌 / 首选送医），可复制交接摘要。
  - 「干预与双红线」新增 4 路径管理卡（METABOLIC_REVERSAL / NON_PHARM_REORIENT / ACUTE_AGITATION_HALO / CNS_STRUCTURAL_ER）与 6 维对比表，按当前评分高亮提示路径。
  - 路径关联 TOP 1–3「应急医院和医生」：neuro_er / onc_metabolic / psych_palliative 三组，支持 🏠❤️ 首选送医、HTML5 拖拽、↑/↓、❤️ 设为首选与增删改；🔒 未电话核实救治能力不得设为首选。
  - GBS 级同源三评分：CAM 四要素 + Nu-DESC（0–10）+ RASS（-5~+4）与 SpO₂/校正血钙/血钠/QTc 危急值；逐项明细缺项标「待补」、按键局部刷新不失焦、恢复档案已存值、口述示例解析「保存并评分」、共享变量对照表。
- 持久化：`lib/db.mjs` 以 `profile_facts`（`emergency_hospitals_v2` / `unified_score_inputs_v2`）存储，演示种子、bootstrap 回读与 `addEntry('emergency_hospitals' | 'unified_score')` 已接通；schema 未改。
- 用户可见结果：家属可一键出示急诊交接卡，并在送医前确认首选医院具备对应救治能力。

## 0.1.0 — 2026-11-28

- 由社区脚手架 dsh-wb-cli@1.10.0-rc.64 (a1d1dc5+dirty) 初始化，仅有注册骨架与健康接口，无业务功能。
