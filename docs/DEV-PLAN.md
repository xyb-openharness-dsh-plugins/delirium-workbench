# 开发计划（DEV-PLAN）

- **项目**：`@xyb-community/delirium-workbench`（小清神宝 DeliriumPal）
- **目标**：完成 M1–M6 全周期连续开发，交付可直接安装至 DSH Desktop 的生产级谵妄 / 急性意识改变（CX-010）工作台插件。

## 里程碑规划

| 阶段 | 核心交付 | 验收门禁 |
| --- | --- | --- |
| **M1** | 医学调研、需求基线、`docs/g1-medical-spec.md`、`README.md` 疾病概要四段、全套设计文档 | `G1-自动签认.md` 完成 |
| **M2** | 两栏高颜值界面（`del-a` 肺癌骨转移高钙+阿片蓄积夜间视幻觉急性期 / `del-b` 胃癌术后 ICU 转出淡漠型谵妄低钠与抗胆碱药停药恢复期双档案、3D 翻转卡、一图秀 `padR >= 168` 与离散点、`primer` 疾病概要整页） | `check-frontend-syntax.mjs`、`check-css-classes.mjs` 未定义类 `<= 2`（目标 `0`）、`check-derivative-leftovers.mjs` 0 命中 |
| **M3** | `schema/0001_initial.sql` 与 `schema/schema.sql`（17 表零判读列）及 `schema/freeze-contract.md` | `G3-自动签认.md` 完成、`check-schema-words.mjs` 通过 |
| **M4** | 临床研究匹配与健康受试者/预防性疫苗硬性排除（`pct: 0, tier: '硬性条件不满足'`） | `check-trial-matching.mjs` 与 `check-trial-chain.mjs` PASS |
| **M5** | `dsh/` 双形态服务、MinerU 六部件、`src/client.js` 14 项 AI 面板契约、单测 | `npm run check && npm test && npm run audit` 全部绿灯 |
| **M6** | Playwright 探针（`scripts/verify-m2.mjs` 8/8 路由 + 390px 0 溢出）与 4 张高清截图 | `docs/shots/01~04.png` 视觉肉眼验收无透叠/镜像/截断 |
