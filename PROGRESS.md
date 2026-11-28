# 项目进度（小清神宝 DeliriumPal · 谵妄/急性意识改变工作台）

- **包名**：`@xyb-community/delirium-workbench`
- **Slug**：`delirium`
- **品牌**：小清神宝 DeliriumPal
- **病种**：谵妄 / 急性意识改变（Delirium / Acute Confusional State · CX-010）
- **当前版本**：`0.1.0`

## 里程碑状态

| 阶段 | 内容 | 状态 | 产物 |
| --- | --- | --- | --- |
| M0 | 领单查重与工程初始化 | 已完成 | `package.json`, `project.config.json` |
| M1 | 医学调研、需求与交互设计 | 已完成 | `docs/g1-medical-spec.md`, `docs/SPEC.md`, `docs/DEV-REQUIREMENTS*.md`, `docs/CLINICAL-DATA.md`, `docs/signoffs/G1-自动签认.md` |
| M2 | 精致 HTML 原型与疾病概要 | 进行中 | `public/`, `prototypes/` |
| M3 | 数据模型与建表脚本 | 进行中 | `schema/0001_initial.sql`（17 表零判读列）, `docs/signoffs/G3-自动签认.md` |
| M4 | 临床研究匹配与硬性排除 | 进行中 | `public/trial-match.js`（健康志愿者 `pct: 0, tier: '硬性条件不满足'`） |
| M5 | 全栈后端、MinerU 与测试 | 待合流 | `dsh/`, `lib/client.js`, `test/*.test.mjs`, `audit` |
| M6 | 浏览器探针、截图与装机推送 | 待合流 | `docs/shots/`, Playwright 探针与实渲截图验收 |
