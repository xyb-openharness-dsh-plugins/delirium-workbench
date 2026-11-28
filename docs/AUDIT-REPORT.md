# Track B 独立审计报告：谵妄/急性意识改变工作台（小清神宝 DeliriumPal · CX-010）

- **审计对象**：`/Users/qinxiaoqiang/Downloads/delirium-workbench`
- **审计角色**：`auditor-b3`（独立只读 Auditor）
- **审计基准**：小 X 宝工作台三大防错门禁、M2/M3/M5/M6 规范、双安全红线与视觉肉眼核验标准
- **审计结论**：**[audit-pass] 全部通过（Exit 0 / 零告警 / 零残留 / 视觉肉眼验收合格）**
- **审计日期**：2026-11-28

---

## 一、门禁与测试执行结果

### 1. `npm run check` 门禁执行（Exit 0 全绿）
- **首两项防错门禁**：严格遵循规范前置：
  - `node scripts/check-frontend-syntax.mjs .`：35/35 个 JS 文件全部通过语法检验。
  - `node scripts/check-css-classes.mjs .`：全量扫描使用 97 类，**未定义 CSS 类 0 个（≤ 2 硬门禁通过）**。
- **全栈与宿主契约检查**：
  - `check-workbench-package.mjs`：静态包结构校验通过，`customFrame: true`、`businessSide: left`、`businessWidth: 0.65`。
  - `check-host-contract.mjs` & `smoke-activate.mjs`：宿主 7 条契约自查与双会话形态激活烟测通过。
  - `check-static-refs.mjs`：`public/index.html` 10 个本地静态引用全部真实存在。
  - `check-derivative-leftovers.mjs .`：扫描 95 个文件、25 条前任词条字典，**0 底本残留**。
  - `check-trial-snapshot.mjs .`：`research/delirium` 91 条记录、35 条 sourceStatuses 快照一致性全过。
  - `check-patient-create.mjs`：多档案（`is_demo=0`）新建与隔离全绿。
  - `check-schema-words.mjs`：0 判读类命名。
  - `check-placeholder-free.mjs`：扫描 46 个文件，占位符 = 0。
  - `check-wording.mjs`：扫描 41 个文件，8 条患者端禁词规则 0 命中。
  - `check-ui-parity.mjs`：`public/` 八部件与 `prototypes/v0.2` 定点移植一致。
- **单元测试套件**：15/15 单测在 `check` 中全部 PASS（0 fail, 0 skipped）。

### 2. `npm test` 独立单测运行（Exit 0）
```
✔ 资料目录安全拒绝清单拦截主目录/桌面/下载根目录/tmp 并允许专用子目录落库
✔ MinerU Token 0600 落盘且文件优先于环境变量
✔ MinerU 本地抽取 SpO2/血钠/校正血钙/血氨 候选、核对入库与重复冲突拦截
✔ server readJsonBody 超过上限触发 413 守卫
✔ tgz 里必须有 cordis.patch.yml
✔ 有 public/ 就必须随包发出
✔ 有 schema/migrations/ 就必须随包发出
✔ files 白名单里声明的每个路径都真实存在于仓库
✔ schema/0001_initial.sql 与 schema/schema.sql 逐字节一致且为 17 张表
✔ freeze-contract.md 登记的 SHA-256 与 0001_initial.sql 一致
✔ 健康志愿者与预防性疫苗临床试验触发硬性排除（pct: 0, tier: 硬性条件不满足）
✔ 可对照项 < 2 不给百分数（pct: null），高吻合谵妄试验输出百分数与分母行
✔ 真实临床试验 SQLite 快照可读且带诚实性声明
✔ public/ 全部产物与 prototypes/v0.2 定点移植一致且不含风格选择器
✔ 多档案建档（is_demo=0）、各类条目写入、隐私标记与导出排除私密记录
ℹ tests 15, suites 0, pass 15, fail 0
```

### 3. `npm run verify:m2` 综合实机探针与截图校验（Exit 0）
- 8/8 路由遍历（看板、CAM 与诱因排查、指标与离散节点、一图秀、干预与双红线、临床研究、陪护与日记、报告与设置）全通；
- 3D 翻转指标卡等待时间 ≥ 750ms，翻转前后正面与背板无透叠；
- 一图秀治疗泳道错行开关不改曲线 `path[d]` 坐标；
- 390px 移动端视口 8 个路由横向滚动溢出均为 0；
- 控制台错误与未捕获异常均为 0；
- 成功输出并物理校验 4 张截图（体积均 > 5KB，路径位于 `docs/shots/`）。

---

## 二、源码、数据模型与医学规范审计

### 1. 数据库模型与不可篡改契约
- `schema/0001_initial.sql` 与 `schema/schema.sql` 逐字节比对完全一致（`diff -u` 0 差异）；
- SHA-256 校验和：`f8f64d3840e54d29f410dd415a8b1d5b893b4dd39ddbf26c510d3d36cf6cd854` 与 `schema/freeze-contract.md` 登记完全吻合；
- 17 张规范表全部符合第①层客观事实记录原则，**严格 0 判读列**（无 `diagnosis`、`risk_level`、`eligible`、`grade`）。

### 2. 双安全红线与医学伦理落地
- **红线 1（先查可逆器质诱因 + 防漏判淡漠型谵妄）**：
  - 核心诱因涵盖：低氧（SpO₂）、低血糖（Glu）、高钙血症（Ca）、低钠（Na⁺）、血氨（Ammonia）、中枢与全身感染（CRP）、阿片类/苯二氮䓬/抗胆碱药蓄积；
  - 显式提示医护与照护者严禁将淡漠型/活动抑制型谵妄简单误判为“普通疲劳”或“老年性抑郁”，防范器质性危象漏诊。
- **红线 2（非药物环境定向优先 + 严禁照护者自行加用镇静药/不当物理约束）**：
  - 优先环境干预措施：日间采光、佩戴老花镜与助听器、床头大字日历时钟定向、熟悉家属陪伴；
  - 严禁自行加用苯二氮䓬类镇静安眠药（非酒精戒断型谵妄可加剧反常激越与意识模糊）及未经医生评估的强制物理约束。
- **无自动诊断原则**：CAM 4 要素与 Nu-DESC/RASS 均为纯客观梳理与事实记录，不输出精神科结论。

### 3. 一图秀与离散节点视觉硬契约
- **离散点模式**：Nu-DESC 评分（`nudesc_score`）与每日发作次数（`delirium_episodes`）在 `public/app.js` 与 `prototypes/v0.2/app.js` 中均配置为 `chartMode: 'dots'`，独立绘制数据圆点与垂直垂线，不进行样条折线强行插值；
- **末端标签避让**：右侧边距 `padR = 188 >= 168`，末端标签完整显示指标名称及最新读数（如 `血氧 SpO₂ 98 %`、`Nu-DESC 评分 1 分`、`校正血钙 Ca 2.36 mmol/L`），无任何裁剪或重叠；
- **3 条错行治疗泳道**：可逆诱因纠正、非药物定向干预、短期小剂量对症药顶部错位排布，泳道开关显隐不改变底层数值曲线 `path[d]`。

### 4. 临床试验硬性排除契约
- `public/trial-match.js` 与 `prototypes/v0.2/trial-match.js` 严格实现健康志愿者（Healthy Volunteer）及预防性疫苗试验的硬排除判定；
- 命中后返回 `pct: 0, tier: '硬性条件不满足'`，不给百分数，并在证据链首位清晰警示。

---

## 三、实渲截图肉眼审阅（`read_file` 逐张核对）

按照用户规则“必须用 `read_file` 亲自审阅看板、3D 翻转指标卡与一图秀的实渲截图，严禁只看探针通过就宣称外观合格”，已使用 `read_file` 逐张深入审阅：

1. **`docs/shots/01-dashboard-overview.png`（看板全景实渲）**：
   - 经典两栏布局居中对齐，左侧导航树各入口无文本溢出；
   - 顶部合成档案警示条、患者基本情况（陆先生，68岁，高钙血症合并阿片加量急性期）与双安全红线警示框层次清晰；
   - 3 项统计卡、近期行动提示与报告归档列表布局工整，字体渲染锐利，零重叠截断。
2. **`docs/shots/02-metrics-cards-flip.png`（3D 翻转卡实渲）**：
   - 校正血钙（Ca）卡片成功 3D 翻转至背面，背板文字居中正向展示；
   - `.flip-front` / `.flip-back` 显式 `backface-visibility: hidden` 完美生效，正面大字与图表完全隐去，背板无任何正背透叠，无镜像反转。
3. **`docs/shots/03-timeline-chart.png`（一图秀与离散点实渲）**：
   - 顶部 3 条治疗泳道错行清晰，未遮挡底层时间轴；
   - 氧合与血钙连续曲线平滑，Nu-DESC 离散点以独立圆点呈现，垂直垂线直达底轴；
   - 右侧留白充裕（`padR = 188`），三个末端读数标签完整陈列，无文字重叠，时间刻度完整。
4. **`docs/shots/04-mobile-390.png`（390px 移动端响应式实渲）**：
   - 页面顶栏、资料目录状态、患者卡片与操作按钮自适应收缩换行；
   - 页面无任何横向滚动条或元素切边溢出（`document.documentElement.scrollWidth === window.innerWidth`）。

---

## 四、审计总结

Track B「谵妄/急性意识改变工作台（小清神宝 DeliriumPal · CX-010）」在数据规范、前后端契约、安全红线、离散图表表现力与响应式视觉质感上均完全达标，准予交付发布。
