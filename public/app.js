/* 小清神宝（DeliriumPal）· 谵妄/急性意识改变（CX-010）工作台 · 核心交互应用 */
(function (global) {
  'use strict';

  var APP_INFO = { version: 'v0.2.0', build: '2026-12-01' };
  var D = global.DEMO_DATA;
  var MAX_CHART_METRICS = 3;

  var ROUTES = ['dashboard', 'workup', 'metrics', 'timeline', 'care', 'clinical', 'mind', 'reports'];
  var ROUTE_LABELS = {
    dashboard: '看板',
    workup: 'CAM 与诱因排查',
    metrics: '指标与离散节点',
    timeline: '一图秀',
    care: '干预与双红线',
    clinical: '临床研究',
    mind: '陪护与日记',
    reports: '报告与设置'
  };

  var HOME_EXACT = /^(\/Users\/[^/]+|\/home\/[^/]+|\/root|[A-Za-z]:\\Users\\[^\\]+)$/i;
  var FORBIDDEN_DIR = /((Desktop|桌面)$|(Downloads?|下载(夹)?)$|^(\/tmp|\/private\/tmp|\/var\/folders\/|\/private\/var\/folders\/))/i;
  function isForbiddenDir(dir) {
    var clean = String(dir || '').trim().replace(/\/+$/, '');
    if (!clean || clean === '/') return true;
    return HOME_EXACT.test(clean) || FORBIDDEN_DIR.test(clean);
  }

  var state = {
    page: 'dashboard',
    clinicalSub: 'match',
    reportsSub: 'archive',
    mindSub: 'feel',
    activeProfileKey: 'del-a',
    profiles: D.clone(D.PROFILES),
    dataDir: '',
    dataDirSource: 'unmounted',
    selectedMetrics: ['ca', 'spo2', 'nudesc_score'],
    showTxLane: true,
    flippedCards: {},
    expandedFolds: { 'ta-1': true, 'ta-2': true, 'tb-1': true, 'tb-2': true },
    pinnedPoint: null,
    searchKw: '',
    searchType: 'ALL',
    preferInterventionalOnly: false,
    dismissedTrials: {},
    importCandidates: [],
    lastBatchId: null,
    modalOpen: null
  };

  function apiBase() {
    var b = global.DELIRIUM_API_BASE;
    if (b === undefined || b === null) return null;
    return String(b).trim().replace(/\/$/, '');
  }

  async function apiGet(path) {
    var base = apiBase();
    if (base == null) return null;
    try {
      var res = await fetch(base + path, { headers: { Accept: 'application/json' } });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) return { ok: false, status: res.status, error: data.error || ('HTTP ' + res.status) };
      return Object.assign({ ok: true }, data);
    } catch (e) {
      return { ok: false, error: e.message || '网络请求失败' };
    }
  }

  async function apiPost(path, body) {
    var base = apiBase();
    if (base == null) return null;
    try {
      var res = await fetch(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body || {})
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) return { ok: false, status: res.status, error: data.error || ('HTTP ' + res.status) };
      return Object.assign({ ok: true }, data);
    } catch (e) {
      return { ok: false, error: e.message || '网络请求失败' };
    }
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById('toast-root');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3200);
  }

  function currentProfile() {
    return state.profiles[state.activeProfileKey] || Object.values(state.profiles)[0];
  }

  function sharedOnly(list) {
    return (list || []).filter(function (x) { return !x.is_private; });
  }

  function openExternalUrl(url) {
    if (!url) return;
    var opened = null;
    try { opened = global.open(url, '_blank', 'noopener'); } catch (_) {}
    if (!opened && global.parent && global.parent !== global) {
      global.parent.postMessage({ type: 'delirium:open-external', url: url }, '*');
    }
  }

  function sendAgentDraft(title, bodyText) {
    var p = currentProfile();
    var payload = {
      type: 'delirium:agent-draft',
      title: title,
      profileKey: p.profileKey,
      profileName: p.name,
      draft: bodyText + '\n\n（注：已按隐私规则自动排除私密记录；以下内容仅作整理草稿，不自动发送，请由你确认后再发送。）'
    };
    global.dispatchEvent(new CustomEvent('delirium:agent-draft', { detail: payload }));
    if (global.parent && global.parent !== global) {
      global.parent.postMessage(payload, '*');
    }
    toast('已生成 AI 沟通草稿：' + title);
  }

  /* Fritsch-Carlson 单调三次样条平滑曲线（仅用于 chartMode === 'line' 的数值指标） */
  function smoothPath(pts) {
    if (!pts || pts.length === 0) return '';
    if (pts.length === 1) return 'M ' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    if (pts.length === 2) {
      return 'M ' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1) +
        ' L ' + pts[1][0].toFixed(1) + ' ' + pts[1][1].toFixed(1);
    }
    var n = pts.length;
    var dx = [], dy = [], m = [];
    for (var i = 0; i < n - 1; i++) {
      dx[i] = pts[i + 1][0] - pts[i][0];
      dy[i] = pts[i + 1][1] - pts[i][1];
      m[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0;
    }
    var t = [m[0]];
    for (var j = 1; j < n - 1; j++) {
      if (m[j - 1] * m[j] <= 0) {
        t[j] = 0;
      } else {
        var common = dx[j - 1] + dx[j];
        t[j] = (3 * common) / ((common + dx[j]) / m[j - 1] + (common + dx[j - 1]) / m[j]);
      }
    }
    t[n - 1] = m[n - 2];
    var d = 'M ' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var k = 0; k < n - 1; k++) {
      var h = dx[k] / 3;
      var cp1x = pts[k][0] + h;
      var cp1y = pts[k][1] + t[k] * h;
      var cp2x = pts[k + 1][0] - h;
      var cp2y = pts[k + 1][1] - t[k + 1] * h;
      d += ' C ' + cp1x.toFixed(1) + ' ' + cp1y.toFixed(1) + ', ' +
        cp2x.toFixed(1) + ' ' + cp2y.toFixed(1) + ', ' +
        pts[k + 1][0].toFixed(1) + ' ' + pts[k + 1][1].toFixed(1);
    }
    return d;
  }

  function alertBadge(code, val) {
    if (code === 'spo2') {
      if (val < 90) return '<span class="pill danger">SpO₂<90% · 急危低氧诱因</span>';
      if (val < 94) return '<span class="pill warn">SpO₂<94% · 核对吸氧与气道</span>';
      return '<span class="pill ok">氧合平稳</span>';
    }
    if (code === 'glu') {
      if (val < 3.9) return '<span class="pill danger">Glu<3.9 · 低血糖红线</span>';
      if (val > 16.7) return '<span class="pill warn">Glu>16.7 · 关注高渗状态</span>';
      return '<span class="pill ok">参考内</span>';
    }
    if (code === 'na') {
      if (val < 128) return '<span class="pill danger">Na⁺<128 · 显著低钠诱因</span>';
      if (val < 135) return '<span class="pill warn">血钠偏低 · 防淡漠漏判</span>';
      if (val > 145) return '<span class="pill warn">血钠偏高 · 核对脱水</span>';
      return '<span class="pill ok">参考内</span>';
    }
    if (code === 'ca') {
      if (val >= 3.0) return '<span class="pill danger">Ca≥3.0 · 重度高钙诱因</span>';
      if (val > 2.6) return '<span class="pill warn">校正血钙偏高 · 核对降钙</span>';
      return '<span class="pill ok">参考内</span>';
    }
    if (code === 'ammonia') {
      if (val > 100) return '<span class="pill danger">血氨>100 · 高氨脑病警戒</span>';
      if (val > 60) return '<span class="pill warn">血氨偏高 · 核对排便通畅</span>';
      return '<span class="pill ok">参考内</span>';
    }
    if (code === 'crp') {
      if (val > 30) return '<span class="pill warn">CRP 明显升高 · 查隐匿感染</span>';
      if (val > 10) return '<span class="pill accent">CRP 轻度升高</span>';
      return '<span class="pill ok">参考内</span>';
    }
    if (code === 'nudesc_score') {
      if (val >= 4) return '<span class="pill danger">离散节点 ≥4 · 请医师复核</span>';
      if (val >= 2) return '<span class="pill warn">离散节点 ≥2 · 关注波动</span>';
      return '<span class="pill ok">离散平稳 (<2)</span>';
    }
    if (code === 'delirium_episodes') {
      if (val >= 3) return '<span class="pill danger">高频发作 · 强化定向陪伴</span>';
      if (val >= 1) return '<span class="pill warn">有发作记录 · 禁擅加镇静</span>';
      return '<span class="pill ok">0 次平稳</span>';
    }
    return '<span class="pill">已记录</span>';
  }

  var NAV_ICONS = {
    dashboard: '<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    workup: '<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/><path d="M11 8v6M8 11h6"/></svg>',
    metrics: '<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l5-5 4 4 8-9"/><path d="M16 7h4v4"/></svg>',
    timeline: '<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v16h18"/><path d="M7 14c2-4 4 2 6-3s4-4 6-5"/></svg>',
    care: '<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 12h6M12 9v6"/><rect x="4" y="4" width="16" height="16" rx="3"/></svg>',
    clinical: '<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v5l4 9a2 2 0 0 1-1.8 3H6.8A2 2 0 0 1 5 17l4-9V3z"/></svg>',
    mind: '<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.5-9-9.5A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9 5.5C19 16.5 12 21 12 21z"/></svg>',
    reports: '<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>'
  };

  function renderNav() {
    var nav = document.getElementById('main-nav');
    if (!nav) return;
    nav.innerHTML = ROUTES.map(function (r) {
      var active = state.page === r;
      return '<button type="button" class="nav-btn' + (active ? ' active' : '') + '" data-nav="' + r + '" aria-current="' + (active ? 'page' : 'false') + '">' +
        (NAV_ICONS[r] || '') + '<span>' + esc(ROUTE_LABELS[r]) + '</span></button>';
    }).join('');
    var bc = document.getElementById('breadcrumb');
    if (bc) bc.textContent = ROUTE_LABELS[state.page] || '看板';
  }

  function updateChrome() {
    var p = currentProfile();
    var el = document.getElementById('top-status');
    var vc = document.getElementById('ver-chip');
    var fv = document.getElementById('footer-ver');
    if (vc) vc.textContent = APP_INFO.version;
    if (fv) fv.textContent = '版本 ' + APP_INFO.version + ' · 仅第①层事实与第②层解释';
    var isDirMounted = Boolean(state.dataDir);
    var dot = document.getElementById('dir-dot');
    var dotTxt = document.getElementById('dir-status-text');
    if (dot) dot.className = isDirMounted ? 'dot ok' : 'dot';
    if (dotTxt) dotTxt.textContent = isDirMounted ? '已激活' : '未挂载';

    var av = document.getElementById('profile-avatar');
    var pn = document.getElementById('profile-name');
    var pm = document.getElementById('profile-meta');
    if (av) av.textContent = (p.name || '患').charAt(0);
    if (pn) pn.textContent = p.name + '的资料';
    if (pm) pm.textContent = (p.tag || (p.meta && p.meta.stageLabel) || '档案') + ' · ' + (p.is_demo ? '模拟资料' : '自建真实');

    if (!el) return;
    var dirTxt = state.dataDir ? state.dataDir : '未挂载';
    var modeTxt = apiBase() != null ? '本机 SQLite 已连接' : '演示模式';
    el.textContent = '当前档案：' + p.name + ' · 目录：' + dirTxt + ' · ' + modeTxt;
  }

  function renderDashboard(p) {
    var reps = p.reports || [];
    var recentDocs = reps.slice(0, 4).map(function (r) {
      var title = r.title || '未命名材料';
      return '<tr><td>' + esc(title) + '</td><td>' + esc(r.date) + '</td><td>' + esc(r.type) +
        '</td><td><span class="pill ok">' + esc(r.status) + '</span></td>' +
        '<td><button type="button" class="btn sm" data-action="view-report" data-title="' + esc(title) + '">查看</button></td></tr>';
    }).join('');

    var demoTag = p.is_demo ? '<span class="pill warn">合成示例档案 · 不可删改</span>' : '<span class="pill ok">自建真实档案</span>';
    return '' +
      '<div class="demo-banner">' +
        '<span>' + esc(D.APP_INFO.notice) + '</span>' +
        demoTag +
      '</div>' +
      '<section class="hero">' +
        '<div>' +
          '<div class="hero-eyebrow">小清神宝 DeliriumPal · 谵妄/急性意识改变（CX-010）</div>' +
          '<h1>' + esc(p.name) + '</h1>' +
          '<p>' + esc(p.meta.stageLabel) + ' · ' + esc(p.meta.subtypeNote) + '</p>' +
          '<div class="hero-actions">' +
            '<button type="button" class="btn primary" data-nav="metrics">核心指标与翻转卡</button>' +
            '<button type="button" class="btn soft" data-nav="timeline">查看一图秀</button>' +
            '<button type="button" class="btn" data-nav="care">4 路径 · 应急医院 · 三评分</button>' +
            '<button type="button" class="btn" data-primer-open data-primer-entry="status-card">疾病概要（?）</button>' +
            '<button type="button" class="btn" data-action="ask-ai-summary">带入 AI 沟通草稿</button>' +
          '</div>' +
          '<div data-style-picker style="margin-top:10px"></div>' +
        '</div>' +
        '<div class="hero-mascot">' +
          '<strong style="font-size:13.5px;color:var(--brand)">谵妄照护双安全红线</strong>' +
          '<span class="muted">1. 先查低氧/低血糖/高钙/低钠/高氨/药物蓄积，严防淡漠型漏判为普通疲乏</span>' +
          '<span class="muted">2. 非药物环境定向优先，严禁自行加用苯二氮䓬类安眠药或不当物理约束</span>' +
          '<span class="muted">3. 客观梳理 CAM 四要素与 Nu-DESC/RASS，不自动作精神科诊断</span>' +
        '</div>' +
      '</section>' +
      '<div class="grid three" style="margin-bottom:16px">' +
        '<div class="card"><h3>CAM 与可逆诱因排查</h3><div style="font-size:22px;font-weight:700">' + (p.workups || []).length + ' 项</div><div class="muted">CAM 四要素 · Nu-DESC/RASS · 诱因核查台账</div></div>' +
        '<div class="card"><h3>代谢与离散指标记录</h3><div style="font-size:22px;font-weight:700">' + (p.labs || []).length + ' 条</div><div class="muted">SpO₂ / Glu / Na⁺ / Ca / 血氨 / CRP / Nu-DESC</div></div>' +
        '<div class="card"><h3>待问医生清单</h3><div style="font-size:22px;font-weight:700">' + sharedOnly(p.questions).length + ' 条</div><div class="muted">已自动排除私密陪护日记 · 一键带入 AI</div></div>' +
      '</div>' +
      '<div class="grid two">' +
        '<div class="card accent">' +
          '<h2>近期行动提示与安全核对</h2>' +
          '<ul>' + (p.actionPlan || []).map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' +
        '</div>' +
        '<div class="card">' +
          '<h2>最近报告与评估归档</h2>' +
          '<div class="table-wrap"><table><thead><tr><th>材料名称</th><th>日期</th><th>类型</th><th>状态</th><th>操作</th></tr></thead><tbody>' + recentDocs + '</tbody></table></div>' +
        '</div>' +
      '</div>';
  }

  function renderWorkup(p) {
    var rows = (p.workups || []).map(function (w) {
      var cls = w.status === '已确认' ? 'ok' : 'warn';
      return '<tr><td>' + esc(w.date) + '</td><td>' + esc(w.category) + '</td><td><strong>' + esc(w.title) + '</strong>' +
        (w.motor_pattern ? '<div class="muted">表现型：' + esc(w.motor_pattern) + (w.rass_note ? ' · ' + esc(w.rass_note) : '') + '</div>' : '') +
        '</td><td>' + esc(w.result) + '</td><td><span class="pill ' + cls + '">' + esc(w.status) + '</span></td><td>' + esc(w.source) + '</td></tr>';
    }).join('');
    return '<div class="card accent" style="margin-bottom:14px">' +
      '<h2>CAM 四要素与淡漠型/亢进型客观表现参考清单（仅客观记录，不作精神科诊断）</h2>' +
      '<div class="grid two">' +
        '<div><strong>CAM 四要素客观观察</strong><ul>' +
          '<li>① 急性起病与波动性病程（数小时至数日突发，夜间日落加重）</li>' +
          '<li>② 注意力不集中（交谈易分心、数字倒数或指令易中断）</li>' +
          '<li>③ 思维混乱（答非所问、言语离题或逻辑跳跃）</li>' +
          '<li>④ 意识水平改变（过度警觉激越、嗜睡或昏睡）</li>' +
        '</ul></div>' +
        '<div><strong>亚型与可逆诱因核查重点</strong><ul>' +
          '<li><strong>活动亢进型（RASS +1~+4）</strong>：夜间不眠、视幻觉、拔管风险</li>' +
          '<li><strong>活动抑制/淡漠型（RASS -1~-3）</strong>：异常安静、白日嗜睡、反应迟缓（严禁漏判为普通疲乏或抑郁）</li>' +
          '<li><strong>混合型</strong>：日间淡漠嗜睡与夜间躁动交替波动</li>' +
        '</ul></div>' +
      '</div></div>' +
      '<div class="card" style="margin-bottom:14px">' +
      '<h2>新增 CAM / Nu-DESC / RASS 与可逆器质诱因排查记录</h2>' +
      '<form id="form-workup">' +
        '<div class="form-row">' +
          '<label class="field">日期<input name="date" type="date" value="2026-11-28" required /></label>' +
          '<label class="field">排查类别<select name="category"><option>CAM四要素与Nu-DESC客观核对</option><option>淡漠型谵妄早期识别</option><option>可逆器质诱因全套排查</option><option>用药蓄积与抗胆碱负荷核查</option><option>意识恢复与诱因复核</option></select></label>' +
          '<label class="field">项目名称<input name="title" placeholder="例如：夜间定向障碍 CAM 观察 或 电解质高钙排查" required /></label>' +
          '<label class="field">运动表型<select name="motor_pattern"><option>活动亢进型（Hyperactive）</option><option>活动抑制/淡漠型（Hypoactive）</option><option>混合型（Mixed）</option><option>意识清晰平稳</option></select></label>' +
        '</div>' +
        '<div class="form-row">' +
          '<label class="field">客观观察与检验摘要（仅抄录事实，不作自动诊断）<input name="result" placeholder="填写 CAM 4 要素表现、Nu-DESC/RASS 分值及血氧/血糖/血钙/血钠/用药变化" required /></label>' +
          '<label class="field">来源机构<input name="source" placeholder="例如：肿瘤内科/ICU/胃肠外科" value="本机录入" /></label>' +
        '</div>' +
        '<button type="submit" class="btn primary">保存排查记录</button>' +
      '</form></div>' +
      '<div class="card"><h2>CAM 客观要素与可逆诱因排查台账</h2>' +
      '<div class="table-wrap"><table><thead><tr><th>日期</th><th>类别</th><th>项目与表型</th><th>客观结果摘要</th><th>状态</th><th>来源</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }

  function renderMetrics(p) {
    var html = '<div class="card" style="margin-bottom:14px">' +
      '<h2>新增氧合代谢指标及 Nu-DESC / 发作频次离散节点（写库闭环）</h2>' +
      '<form id="form-lab"><div class="form-row">' +
      '<label class="field">指标<select name="code">' + D.METRIC_DEFS.map(function (m) {
        return '<option value="' + esc(m.code) + '">' + esc(m.title) + ' (' + esc(m.unit) + ')</option>';
      }).join('') + '</select></label>' +
      '<label class="field">数值<input name="value" type="number" step="0.01" required /></label>' +
      '<label class="field">日期<input name="date" type="date" value="2026-11-28" required /></label>' +
      '<label class="field">检测机构 / 场景<input name="org" value="本院检验科" required /></label>' +
      '</div><button type="submit" class="btn primary">保存指标记录</button></form></div>';

    D.METRIC_GROUPS.forEach(function (grp) {
      var defs = D.METRIC_DEFS.filter(function (m) { return m.group === grp.key; });
      var cards = defs.map(function (def) {
        var pts = (p.labs || []).filter(function (l) { return l.code === def.code; }).sort(function (a, b) {
          return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0);
        });
        var latest = pts[pts.length - 1];
        var prev = pts.length >= 2 ? pts[pts.length - 2] : null;
        var comparable = prev && latest && prev.org === latest.org && prev.unit === latest.unit;
        var deltaText = !latest ? '暂无记录' : (pts.length === 1 ? '单点样本' : (comparable ? ('较上次 ' + ((latest.value - prev.value) >= 0 ? '+' : '') + (latest.value - prev.value).toFixed(2).replace(/\.00$/, '') + ' ' + def.unit) : '跨机构样本（不直接相减）'));
        var badge = latest ? alertBadge(def.code, latest.value) : '';
        var pressed = state.flippedCards[def.code] ? 'true' : 'false';

        var backVisual = '<p class="mcard-note">' + esc(def.safetyNote) + '</p>';
        if (pts.length >= 2) {
          var vals = pts.map(function (x) { return x.value; });
          var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
          var span = mx - mn || 1;
          var coords = pts.map(function (x, i) {
            var sx = 10 + (i / (pts.length - 1)) * 160;
            var sy = 44 - ((x.value - mn) / span) * 32;
            return [sx, sy];
          });
          var geom = def.chartMode === 'dots'
            ? coords.map(function (c) {
                return '<line x1="' + c[0].toFixed(1) + '" y1="48" x2="' + c[0].toFixed(1) + '" y2="' + c[1].toFixed(1) + '" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="2 2" />' +
                  '<circle cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="3.5" fill="var(--accent)" />';
              }).join('')
            : '<path class="sp-line" d="' + smoothPath(coords) + '" />' +
              coords.map(function (c) { return '<circle cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="3" fill="var(--brand)" />'; }).join('');
          backVisual = '<svg class="spark" viewBox="0 0 180 54">' + geom + '</svg>' +
            '<p class="mcard-note">' + esc(def.safetyNote) + '</p>';
        }

        var extraMeta = latest && latest.drugNote ? (' · ' + latest.drugNote) : '';
        return '<button type="button" class="mcard" data-action="flip-card" data-code="' + esc(def.code) + '" aria-pressed="' + pressed + '">' +
          '<div class="mcard-inner">' +
            '<div class="mface flip-front">' +
              '<div class="mcard-head"><strong>' + esc(def.title) + '</strong>' + badge + '</div>' +
              '<div class="mval">' + (latest ? esc(latest.value) : '—') + ' <small>' + esc(def.unit) + '</small></div>' +
              '<div class="mmeta">参考：' + esc(def.refRange) + ' · ' + esc(deltaText) + esc(extraMeta) + '</div>' +
              '<div class="mmeta">点击翻转查看安全核对与趋势 ↻</div>' +
            '</div>' +
            '<div class="mface flip-back">' +
              '<div class="mcard-head"><strong>' + esc(def.shortTitle) + ' · 核对背板</strong><span class="pill">共 ' + pts.length + ' 点</span></div>' +
              backVisual +
              '<div class="mmeta">再次点击翻回正面 ↺</div>' +
            '</div>' +
          '</div>' +
        '</button>';
      }).join('');
      html += '<section style="margin-bottom:18px"><h2>' + esc(grp.title) + '</h2><p class="muted" style="margin-top:0">' + esc(grp.desc) + '</p><div class="mgrid">' + cards + '</div></section>';
    });
    return html;
  }

  function renderTimeline(p) {
    var selected = state.selectedMetrics.slice(0, MAX_CHART_METRICS);
    var CW = 980;
    var CH = 412;
    var padL = 62;
    var padR = 188; /* 硬门禁：padR >= 168，完整保留右侧末端指标名与最新读数，不截断 */
    var padT = 88;  /* 顶部独立 3 行错位治疗泳道区：开关泳道不改数值曲线 y 坐标 */
    var padB = 46;
    var PW = CW - padL - padR;
    var PH = CH - padT - padB;

    var allPts = (p.labs || []).filter(function (l) { return selected.indexOf(l.code) >= 0; });
    var dates = allPts.map(function (l) { return l.date; }).sort();
    var minD = dates[0] || '2026-10-15';
    var maxD = dates[dates.length - 1] || '2026-11-02';
    var t0 = Date.parse(minD) || Date.now();
    var t1 = Date.parse(maxD) || t0 + 86400000;
    var tSpan = Math.max(t1 - t0, 86400000);

    function xOf(dStr) {
      var t = Date.parse(dStr) || t0;
      return padL + ((t - t0) / tSpan) * PW;
    }

    var palette = ['#256b64', '#b45309', '#3b6ea5'];
    var gridLines = [0, 0.25, 0.5, 0.75, 1].map(function (f) {
      var y = padT + PH - f * PH;
      return '<line class="grid-line" x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (CW - padR) + '" y2="' + y.toFixed(1) + '" />';
    }).join('');

    var axisTicks = [minD, dates[Math.floor(dates.length / 2)] || minD, maxD].map(function (ds, idx) {
      var tx = idx === 0 ? padL : (idx === 2 ? (CW - padR) : (padL + PW / 2));
      var anchor = idx === 0 ? 'start' : (idx === 2 ? 'end' : 'middle');
      return '<text class="tick" x="' + tx.toFixed(1) + '" y="' + (padT + PH + 22) + '" text-anchor="' + anchor + '">' + esc(ds) + '</text>';
    }).join('');

    var txColors = {
      cause_correction: '#256b64',
      non_pharm_reorientation: '#3b6ea5',
      short_term_antipsychotic: '#a8522d'
    };
    var txLayer = '';
    if (state.showTxLane) {
      txLayer = '<g class="tx-lane">' +
        (p.treatments || []).map(function (tr, idx) {
          var sx = Math.max(padL, xOf(tr.date));
          var lbl = tr.category || tr.title || '';
          var minBandW = Math.max(120, lbl.length * 12 + 20);
          var ex = Math.min(CW - padR, Math.max(sx + minBandW, xOf(tr.endDate || tr.date)));
          if (ex - sx < minBandW) sx = Math.max(padL, ex - minBandW);
          var rowY = 8 + (idx % 3) * 24;
          var fill = txColors[tr.kind] || '#256b64';
          return '<rect class="tx-band" x="' + sx.toFixed(1) + '" y="' + rowY + '" width="' + Math.max(minBandW, ex - sx).toFixed(1) + '" height="19" rx="5" fill="' + fill + '" />' +
            '<text class="tx-label" x="' + (sx + 7).toFixed(1) + '" y="' + (rowY + 13.5) + '">' + esc(lbl) + '</text>';
        }).join('') +
      '</g>';
    }

    var placedY = [];
    var seriesSvg = selected.map(function (code, idx) {
      var def = D.METRIC_DEFS.find(function (m) { return m.code === code; }) || { title: code, shortTitle: code, unit: '', chartMode: 'line' };
      var color = palette[idx % palette.length];
      var pts = (p.labs || []).filter(function (l) { return l.code === code; }).sort(function (a, b) {
        return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0);
      });
      if (!pts.length) return '';
      var vals = pts.map(function (x) { return x.value; });
      var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
      var span = mx - mn || 1;
      var coords = pts.map(function (pt) {
        var x = xOf(pt.date);
        var y = padT + PH - ((pt.value - mn) / span) * (PH - 22) - 11;
        return [x, y, pt];
      });
      var isDots = def.chartMode === 'dots';
      var pathEl = (!isDots && coords.length >= 2)
        ? '<path class="line" data-code="' + esc(code) + '" d="' + smoothPath(coords) + '" stroke="' + color + '" />'
        : '';
      var dots = coords.map(function (c, i) {
        var stem = isDots
          ? '<line class="dot-stem" x1="' + c[0].toFixed(1) + '" y1="' + (padT + PH).toFixed(1) + '" x2="' + c[0].toFixed(1) + '" y2="' + c[1].toFixed(1) + '" stroke="' + color + '" />'
          : '';
        var label = '';
        if (i === coords.length - 1) {
          var lx = CW - padR + 10;
          var ly = Math.min(padT + PH - 6, Math.max(padT + 16, c[1] + 4));
          while (placedY.some(function (py) { return Math.abs(py - ly) < 24; })) {
            ly -= 24;
            if (ly < padT + 16) ly = padT + 16 + placedY.length * 24;
          }
          placedY.push(ly);
          var fullLabel = (def.shortTitle || def.title) + ' ' + c[2].value + ' ' + (def.unit || '');
          label = '<line x1="' + (c[0] + 6).toFixed(1) + '" y1="' + c[1].toFixed(1) + '" x2="' + (lx - 4).toFixed(1) + '" y2="' + (ly - 4).toFixed(1) + '" stroke="' + color + '" stroke-width="1" stroke-dasharray="2 2" opacity="0.6" />' +
            '<text class="delta-tag" x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" fill="' + color + '">' + esc(fullLabel) + '</text>';
        }
        return stem + '<circle class="pt" cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="' + (isDots ? '5.5' : '5') + '" fill="' + color + '" data-action="pin-point" data-id="' + esc(c[2].id) + '" />' + label;
      }).join('');
      return '<g class="' + (isDots ? 'discrete-group' : 'curve-group') + '">' + pathEl + dots + '</g>';
    }).join('');

    var checkboxes = D.METRIC_DEFS.map(function (m) {
      var chk = selected.indexOf(m.code) >= 0 ? 'checked' : '';
      var modeHint = m.chartMode === 'dots' ? '（离散点）' : '';
      return '<label class="chart-check-item"><input type="checkbox" class="metric-toggle" value="' + esc(m.code) + '" ' + chk + ' />' + esc(m.shortTitle + modeHint) + '</label>';
    }).join('');

    var pinnedHtml = '';
    if (state.pinnedPoint) {
      var pt = (p.labs || []).find(function (l) { return l.id === state.pinnedPoint; });
      if (pt) {
        pinnedHtml = '<div class="card accent" style="margin-top:12px"><strong>已固定节点：</strong>' +
          esc(pt.code.toUpperCase() + ' = ' + pt.value + ' ' + pt.unit + '（' + pt.date + ' · ' + pt.org + ' · 来源：' + pt.source + (pt.drugNote ? ' · ' + pt.drugNote : '') + '）') +
          ' <button type="button" class="btn sm" data-nav="metrics">回源查看指标卡</button></div>';
      }
    }

    return '<div class="card" style="margin-bottom:12px">' +
      '<h2>一图秀 · 可逆代谢诱因曲线与 Nu-DESC / 发作频次离散点归一化时间轴</h2>' +
      '<p class="muted">连续数值指标按全期 min/max 独立归一化；Nu-DESC 评分与每日发作次数采用离散点模式（chartMode: dots）不强行连线；右侧留白充足（padR=188）完整展示末端读数；开关顶部 3 条治疗泳道不改变数值曲线坐标。</p>' +
      '<div class="chart-controls">' + checkboxes + '</div>' +
      '<label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600">' +
        '<input type="checkbox" id="toggle-tx-lane" ' + (state.showTxLane ? 'checked' : '') + ' /> 显示顶部 3 条治疗泳道（可逆诱因纠正 / 非药物定向干预 / 短期小剂量对症药，开关不改变数值曲线坐标）' +
      '</label>' +
      '</div>' +
      '<div class="chart-wrap">' +
        '<svg class="chart" id="timeline-svg" viewBox="0 0 ' + CW + ' ' + CH + '" role="img" aria-label="谵妄多指标与离散节点时间轴">' +
          gridLines +
          '<line class="axis" x1="' + padL + '" y1="' + (padT + PH) + '" x2="' + (CW - padR) + '" y2="' + (padT + PH) + '" />' +
          axisTicks + txLayer + seriesSvg +
        '</svg>' +
      '</div>' + pinnedHtml;
  }

  /* ───────────── v0.2.0：4 路径管理卡 / 应急医院 TOP 1–3 / 同源三评分 / 急诊接手卡 ───────────── */
  var EH_GROUPS = D.EMERGENCY_HOSPITAL_GROUPS || [];
  var PATHWAYS = D.CARE_PATHWAYS || [];
  var PATH_DIMS = D.PATHWAY_DIMS || [];
  var MAX_PER_GROUP = 3;
  var SCORE_FIELDS = ['cam_acute', 'cam_inattention', 'cam_disorganized', 'cam_loc', 'nd_disorientation', 'nd_behavior', 'nd_communication', 'nd_illusions', 'nd_psychomotor', 'rass', 'spo2', 'ca', 'na', 'qtc'];
  var CAM_ITEMS = [
    { k: 'cam_acute', label: '① 急性起病 / 病程波动', hint: '24h 内与平时相比突然改变，或一天内时好时坏' },
    { k: 'cam_inattention', label: '② 注意力不集中', hint: '难以跟上对话、倒数 / 说月份易出错' },
    { k: 'cam_disorganized', label: '③ 思维紊乱', hint: '言语离题、不合逻辑、话题跳跃' },
    { k: 'cam_loc', label: '④ 意识水平改变', hint: '非“清醒平静”：警觉过度、嗜睡、昏睡；可由 RASS≠0 推导' }
  ];
  var ND_ITEMS = [
    { k: 'nd_disorientation', label: '定向障碍', hint: '认错人、时间地点混乱' },
    { k: 'nd_behavior', label: '行为异常', hint: '拔管、扯衣、爬床栏、躁动' },
    { k: 'nd_communication', label: '言语交流异常', hint: '答非所问、语无伦次' },
    { k: 'nd_illusions', label: '错觉 / 幻觉', hint: '看到不存在的人或影子' },
    { k: 'nd_psychomotor', label: '精神运动迟缓', hint: '反应慢、少语、嗜睡（淡漠型线索）' }
  ];
  var CRIT_ITEMS = [
    { k: 'spo2', label: 'SpO₂', unit: '%', step: '1' },
    { k: 'ca', label: '校正血钙', unit: 'mmol/L', step: '0.01' },
    { k: 'na', label: '血钠', unit: 'mmol/L', step: '1' },
    { k: 'qtc', label: 'QTc', unit: 'ms', step: '1' }
  ];
  var RASS_LABELS = {
    '4': '+4 有攻击性', '3': '+3 非常躁动', '2': '+2 躁动', '1': '+1 不安', '0': '0 清醒平静',
    '-1': '-1 嗜睡', '-2': '-2 轻度镇静', '-3': '-3 中度镇静', '-4': '-4 深度镇静', '-5': '-5 不可唤醒'
  };
  var VOICE_SAMPLE = '急诊口述：患者今晚突然认不出家属，时好时坏，注意力不集中，说话东一句西一句，自己拔输液管、要爬床栏，说看到墙上有人影。RASS +3。血氧 88%，血钙 3.12，血钠 129，QTc 486 ms。';

  if (!state.careSub) state.careSub = 'paths';
  if (!state.scoreDraft) state.scoreDraft = {};

  function numOrNull(v) {
    if (v === '' || v === null || v === undefined) return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function ensureEH(p) {
    if (!Array.isArray(p.emergencyHospitals)) p.emergencyHospitals = [];
    return p.emergencyHospitals;
  }

  function groupLabel(key) {
    var g = EH_GROUPS.find(function (x) { return x.key === key; });
    return g ? g.label : key;
  }

  function hospitalsOf(p, groupKey) {
    return ensureEH(p).filter(function (h) { return h.group === groupKey; }).sort(function (a, b) { return (a.rank || 0) - (b.rank || 0); });
  }

  function primaryOf(p, groupKey) {
    return hospitalsOf(p, groupKey).find(function (h) { return h.isPrimary && h.capabilityVerified; }) || null;
  }

  function renumber(p, groupKey) {
    hospitalsOf(p, groupKey).forEach(function (h, i) { h.rank = i + 1; });
  }

  function persistRecord(kind, body, done) {
    var p = currentProfile();
    apiPost('/profiles/' + encodeURIComponent(p.profileKey) + '/' + kind, body).then(function (res) {
      if (res && res.ok === false) toast('本机保存失败：' + (res.error || '未知错误'));
      if (typeof done === 'function') done(res);
    });
  }

  function persistHospitals() {
    persistRecord('emergency_hospitals', { hospitals: ensureEH(currentProfile()) });
  }

  function scoreInputsOf(p) {
    var saved = p.scoreInputs || {};
    var draft = state.scoreDraft[p.profileKey];
    var src = draft || saved;
    var out = {};
    SCORE_FIELDS.forEach(function (k) { out[k] = numOrNull(src[k]); });
    return out;
  }

  /* 同源计算：同一组输入同时喂给 CAM / Nu-DESC / RASS+危急值 */
  function computeScores(inp) {
    var camLoc = inp.cam_loc;
    var camLocDerived = false;
    if (camLoc === null && inp.rass !== null) { camLoc = inp.rass !== 0 ? 1 : 0; camLocDerived = true; }
    var f1 = inp.cam_acute, f2 = inp.cam_inattention, f3 = inp.cam_disorganized, f4 = camLoc;
    var cam;
    if (f1 === 0 || f2 === 0) cam = { level: 'ok', text: 'CAM 阴性（特征①或②不满足）' };
    else if (f1 === 1 && f2 === 1 && (f3 === 1 || f4 === 1)) cam = { level: 'danger', text: 'CAM 阳性（①+②+③/④）· 请医生确认谵妄' };
    else if (f1 === 1 && f2 === 1 && f3 === 0 && f4 === 0) cam = { level: 'ok', text: 'CAM 阴性（③④均不满足）' };
    else cam = { level: 'pending', text: 'CAM 待补：尚有要素未评估' };

    var ndMissing = 0, ndSum = 0;
    ND_ITEMS.forEach(function (it) { if (inp[it.k] === null) ndMissing++; else ndSum += inp[it.k]; });
    var nd;
    if (ndSum >= 2) nd = { level: ndSum >= 4 ? 'danger' : 'warn', text: 'Nu-DESC ' + ndSum + '/10 分' + (ndMissing ? '（另有 ' + ndMissing + ' 项待补）' : '') + ' · ≥2 提示谵妄筛查阳性' };
    else if (ndMissing) nd = { level: 'pending', text: 'Nu-DESC 已计 ' + ndSum + ' 分 · ' + ndMissing + ' 项待补' };
    else nd = { level: 'ok', text: 'Nu-DESC ' + ndSum + '/10 分 · 筛查阴性' };

    var rass;
    if (inp.rass === null) rass = { level: 'pending', text: 'RASS 待补' };
    else if (inp.rass >= 3) rass = { level: 'danger', text: 'RASS ' + RASS_LABELS[String(inp.rass)] + ' · 伤人/拔管风险，立即呼叫医护' };
    else if (inp.rass <= -4) rass = { level: 'danger', text: 'RASS ' + RASS_LABELS[String(inp.rass)] + ' · 唤醒困难，立即急诊评估' };
    else if (inp.rass !== 0) rass = { level: 'warn', text: 'RASS ' + RASS_LABELS[String(inp.rass)] + (inp.rass < 0 ? ' · 警惕淡漠型谵妄' : ' · 活动亢进') };
    else rass = { level: 'ok', text: 'RASS 0 清醒平静' };

    var crit = [];
    function add(level, text) { crit.push({ level: level, text: text }); }
    if (inp.spo2 === null) add('pending', 'SpO₂ 待补');
    else if (inp.spo2 < 90) add('danger', 'SpO₂ ' + inp.spo2 + '% < 90 低氧危急');
    else if (inp.spo2 < 94) add('warn', 'SpO₂ ' + inp.spo2 + '% 偏低');
    else add('ok', 'SpO₂ ' + inp.spo2 + '%');
    if (inp.ca === null) add('pending', '校正血钙 待补');
    else if (inp.ca >= 3.5) add('danger', '校正血钙 ' + inp.ca + ' ≥3.5 高钙危象');
    else if (inp.ca > 2.75) add('warn', '校正血钙 ' + inp.ca + ' >2.75 高钙血症');
    else if (inp.ca < 1.9) add('danger', '校正血钙 ' + inp.ca + ' <1.9 低钙危急');
    else add('ok', '校正血钙 ' + inp.ca);
    if (inp.na === null) add('pending', '血钠 待补');
    else if (inp.na < 125 || inp.na > 155) add('danger', '血钠 ' + inp.na + ' 危急（<125 或 >155）');
    else if (inp.na < 135 || inp.na > 145) add('warn', '血钠 ' + inp.na + ' 异常');
    else add('ok', '血钠 ' + inp.na);
    if (inp.qtc === null) add('pending', 'QTc 待补（用抗精神病药前须查心电图）');
    else if (inp.qtc >= 500) add('danger', 'QTc ' + inp.qtc + ' ms ≥500 · 氟哌啶醇等慎用');
    else if (inp.qtc >= 470) add('warn', 'QTc ' + inp.qtc + ' ms 延长');
    else add('ok', 'QTc ' + inp.qtc + ' ms');

    var all = [cam, nd, rass].concat(crit);
    var overall = 'ok';
    if (all.some(function (x) { return x.level === 'danger'; })) overall = 'danger';
    else if (all.some(function (x) { return x.level === 'warn'; })) overall = 'warn';
    else if (all.some(function (x) { return x.level === 'pending'; })) overall = 'pending';
    var missing = SCORE_FIELDS.filter(function (k) { return inp[k] === null; }).length;
    return { cam: cam, nd: nd, ndSum: ndSum, rass: rass, crit: crit, overall: overall, missing: missing, camLoc: camLoc, camLocDerived: camLocDerived };
  }

  function levelPill(level, text) {
    var cls = level === 'danger' ? 'danger' : level === 'warn' ? 'warn' : level === 'ok' ? 'ok' : 'accent';
    return '<span class="pill ' + cls + '">' + esc(text) + '</span>';
  }

  function fmtVal(v, unit) {
    return v === null ? '<b class="pending">待补</b>' : '<b>' + esc(v) + (unit ? ' ' + esc(unit) : '') + '</b>';
  }

  function yesNo(v) {
    return v === null ? '<b class="pending">待补</b>' : (v === 1 ? '<b>是</b>' : '<b>否</b>');
  }

  function renderScoreLiveArea(inp) {
    var r = computeScores(inp);
    var camVars = CAM_ITEMS.map(function (it) {
      var v = it.k === 'cam_loc' ? r.camLoc : inp[it.k];
      return '<li class="score-var"><span class="score-var-k">' + esc(it.label) + (it.k === 'cam_loc' && r.camLocDerived ? '（由 RASS 推导）' : '') + '</span>' + yesNo(v) + '</li>';
    }).join('');
    var ndVars = ND_ITEMS.map(function (it) {
      return '<li class="score-var"><span class="score-var-k">' + esc(it.label) + '（0–2）</span>' + fmtVal(inp[it.k]) + '</li>';
    }).join('');
    var critVars = '<li class="score-var"><span class="score-var-k">RASS</span>' + (inp.rass === null ? '<b class="pending">待补</b>' : '<b>' + esc(RASS_LABELS[String(inp.rass)]) + '</b>') + '</li>' +
      CRIT_ITEMS.map(function (it) {
        return '<li class="score-var"><span class="score-var-k">' + esc(it.label) + '</span>' + fmtVal(inp[it.k], it.unit) + '</li>';
      }).join('');
    return '<div class="score-results">' +
      '<div class="score-result"><h3>① CAM 意识模糊评估</h3>' + levelPill(r.cam.level, r.cam.text) + '<ul class="score-vars">' + camVars + '</ul></div>' +
      '<div class="score-result"><h3>② Nu-DESC 护理谵妄筛查</h3>' + levelPill(r.nd.level, r.nd.text) + '<ul class="score-vars">' + ndVars + '</ul></div>' +
      '<div class="score-result"><h3>③ RASS + 诱因危急值</h3>' + levelPill(r.rass.level, r.rass.text) +
        '<div class="score-crit">' + r.crit.map(function (c) { return levelPill(c.level, c.text); }).join('') + '</div>' +
        '<ul class="score-vars">' + critVars + '</ul></div>' +
    '</div>' +
    '<p class="muted">待补字段 ' + r.missing + ' 项 · 结果仅供与医护沟通，不作诊断；危急值请立即联系值班医生或拨打 120。</p>';
  }

  function scoreBadgeHtml(p) {
    var draft = state.scoreDraft[p.profileKey];
    return draft
      ? '<span class="pill warn" id="score-live-badge">⚡ 实时试算中（未保存）</span>'
      : '<span class="pill ok" id="score-live-badge">✓ 已同步档案' + (p.scoreInputs && p.scoreInputs.savedAt ? ' · ' + esc(p.scoreInputs.savedAt) : '') + '</span>';
  }

  function selectHtml(name, val, options) {
    return '<select name="' + name + '" data-score-field="' + name + '">' +
      '<option value=""' + (val === null ? ' selected' : '') + '>待补</option>' +
      options.map(function (o) { return '<option value="' + o[0] + '"' + (val !== null && String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') +
    '</select>';
  }

  function renderUnifiedScores(p) {
    var inp = scoreInputsOf(p);
    var camFields = CAM_ITEMS.map(function (it) {
      return '<label class="field">' + esc(it.label) + selectHtml(it.k, inp[it.k], [[1, '是'], [0, '否']]) + '<small class="muted">' + esc(it.hint) + '</small></label>';
    }).join('');
    var ndFields = ND_ITEMS.map(function (it) {
      return '<label class="field">' + esc(it.label) + selectHtml(it.k, inp[it.k], [[0, '0 无'], [1, '1 轻'], [2, '2 明显']]) + '<small class="muted">' + esc(it.hint) + '</small></label>';
    }).join('');
    var rassOpts = ['4', '3', '2', '1', '0', '-1', '-2', '-3', '-4', '-5'].map(function (k) { return [k, RASS_LABELS[k]]; });
    var critFields = '<label class="field">RASS 镇静躁动分级' + selectHtml('rass', inp.rass, rassOpts) + '<small class="muted">-5 ~ +4，0 为清醒平静</small></label>' +
      CRIT_ITEMS.map(function (it) {
        return '<label class="field">' + esc(it.label) + '（' + esc(it.unit) + '）<input type="number" inputmode="decimal" step="' + it.step + '" name="' + it.k + '" data-score-field="' + it.k + '" value="' + (inp[it.k] === null ? '' : esc(inp[it.k])) + '" placeholder="待补" /></label>';
      }).join('');

    var shareRows = [
      ['意识水平', 'CAM ④', '—', 'RASS ≠ 0 即视为意识改变', inp.rass === null ? '待补' : RASS_LABELS[String(inp.rass)]],
      ['注意力 / 交流', 'CAM ②', '言语交流异常', '—', (inp.cam_inattention === null ? '待补' : (inp.cam_inattention ? '是' : '否')) + ' / ' + (inp.nd_communication === null ? '待补' : inp.nd_communication)],
      ['思维 / 定向', 'CAM ③', '定向障碍', '—', (inp.cam_disorganized === null ? '待补' : (inp.cam_disorganized ? '是' : '否')) + ' / ' + (inp.nd_disorientation === null ? '待补' : inp.nd_disorientation)],
      ['精神运动', 'CAM ①（波动）', '行为异常 + 运动迟缓', 'RASS 正值=亢进，负值=淡漠', (inp.nd_behavior === null ? '待补' : inp.nd_behavior) + ' / ' + (inp.nd_psychomotor === null ? '待补' : inp.nd_psychomotor)],
      ['可逆诱因', '触发 CAM 复评', 'Nu-DESC ≥2 时同步复查', 'SpO₂ / 校正血钙 / 血钠', [inp.spo2, inp.ca, inp.na].map(function (v) { return v === null ? '待补' : v; }).join(' · ')],
      ['用药安全', '—', '—', 'QTc ≥500 ms 慎用氟哌啶醇等', inp.qtc === null ? '待补' : inp.qtc + ' ms']
    ].map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('');

    return '<div class="card score-panel">' +
      '<div class="score-head"><h2>GBS 级同源三评分 · 实时互动工作台</h2>' + scoreBadgeHtml(p) + '</div>' +
      '<p class="muted">一组床旁观察同时驱动 CAM、Nu-DESC 与 RASS+危急值三套评分；改任一项，下方结果局部刷新，不打断输入。</p>' +
      '<form id="unified-score-form" class="score-form" autocomplete="off">' +
        '<div class="score-grid">' +
          '<fieldset class="score-block"><legend>① CAM 四要素</legend>' + camFields + '</fieldset>' +
          '<fieldset class="score-block"><legend>② Nu-DESC 五项（0–10）</legend>' + ndFields + '</fieldset>' +
          '<fieldset class="score-block"><legend>③ RASS + 诱因危急值</legend>' + critFields + '</fieldset>' +
        '</div>' +
        '<div class="score-actions">' +
          '<button type="submit" class="btn primary">保存到档案</button>' +
          '<button type="button" class="btn" data-action="reset-unified-score">恢复档案已存值</button>' +
        '</div>' +
      '</form>' +
      '<div id="score-live-area" class="score-live" aria-live="polite">' + renderScoreLiveArea(inp) + '</div>' +
      '<div class="voice-box">' +
        '<h3>🎙️ 语音 / 口述录入</h3>' +
        '<textarea id="voice-text" rows="3" placeholder="把急诊或护士口述粘贴到这里，例如：RASS +3，血氧 88%，血钙 3.12……"></textarea>' +
        '<div class="score-actions">' +
          '<button type="button" class="btn soft" data-action="voice-sample">填入急诊口述示例</button>' +
          '<button type="button" class="btn primary" data-action="voice-save">保存并评分</button>' +
        '</div>' +
      '</div>' +
      '<h3>共享变量对照表</h3>' +
      '<div class="table-wrap"><table class="share-table"><thead><tr><th>共享变量</th><th>CAM</th><th>Nu-DESC</th><th>RASS / 危急值</th><th>当前值</th></tr></thead><tbody>' + shareRows + '</tbody></table></div>' +
    '</div>';
  }

  function refreshScoreLive() {
    var p = currentProfile();
    var area = document.getElementById('score-live-area');
    if (area) area.innerHTML = renderScoreLiveArea(scoreInputsOf(p));
    var badge = document.getElementById('score-live-badge');
    if (badge) badge.outerHTML = scoreBadgeHtml(p);
  }

  function readScoreForm() {
    var form = document.getElementById('unified-score-form');
    var out = {};
    if (!form) return out;
    SCORE_FIELDS.forEach(function (k) {
      var el = form.elements[k];
      out[k] = el ? numOrNull(el.value) : null;
    });
    return out;
  }

  function parseVoice(text) {
    var t = String(text || '');
    var out = {};
    function num(re) { var m = t.match(re); return m ? Number(m[1]) : null; }
    var rass = num(/RASS\s*[:：]?\s*([+-]?\d)/i);
    if (rass !== null && rass >= -5 && rass <= 4) out.rass = rass;
    var spo2 = num(/(?:血氧|SpO2|SpO₂|氧饱和度)\s*[:：]?\s*(\d{2,3})/i); if (spo2 !== null) out.spo2 = spo2;
    var ca = num(/(?:校正)?血钙\s*[:：]?\s*(\d+(?:\.\d+)?)/); if (ca !== null) out.ca = ca;
    var na = num(/血钠\s*[:：]?\s*(\d{3})/); if (na !== null) out.na = na;
    var qtc = num(/QTc\s*[:：]?\s*(\d{3})/i); if (qtc !== null) out.qtc = qtc;
    if (/突然|时好时坏|波动/.test(t)) out.cam_acute = 1;
    if (/注意力不集中|注意力涣散|走神/.test(t)) out.cam_inattention = 1;
    if (/东一句西一句|答非所问|语无伦次|离题/.test(t)) { out.cam_disorganized = 1; out.nd_communication = 2; }
    if (/认不出|认错人|不知道.*(哪里|时间)/.test(t)) out.nd_disorientation = 2;
    if (/拔.*管|爬床栏|躁动|打人/.test(t)) out.nd_behavior = 2;
    if (/人影|幻觉|看到.*(人|影)/.test(t)) out.nd_illusions = 2;
    if (/嗜睡|反应慢|叫不醒/.test(t)) out.nd_psychomotor = 2;
    else if (out.rass !== undefined && out.rass >= 0) out.nd_psychomotor = 0;
    return out;
  }

  function saveUnifiedScore(inputs) {
    var p = currentProfile();
    var today = new Date().toISOString().slice(0, 10);
    var saved = {};
    SCORE_FIELDS.forEach(function (k) { saved[k] = numOrNull(inputs[k]); });
    saved.savedAt = today;
    p.scoreInputs = saved;
    delete state.scoreDraft[p.profileKey];
    var labsToSave = [];
    ['spo2', 'ca', 'na'].forEach(function (k) { if (saved[k] !== null) labsToSave.push({ code: k, value: saved[k], date: today }); });
    var nd = computeScores(saved);
    var ndComplete = ND_ITEMS.every(function (it) { return saved[it.k] !== null; });
    if (ndComplete) labsToSave.push({ code: 'nudesc_score', value: nd.ndSum, date: today });
    labsToSave.forEach(function (l) {
      var def = D.METRIC_DEFS.find(function (m) { return m.code === l.code; }) || { unit: '' };
      p.labs = p.labs || [];
      p.labs.push({ id: 'lab-us-' + l.code + '-' + Date.now(), code: l.code, value: l.value, unit: def.unit, date: l.date, org: '统一评分', method: '同源评分录入', refRange: def.refRange || '', source: '统一评分保存' });
    });
    persistRecord('unified_score', { inputs: saved, labsToSave: labsToSave });
  }

  function renderPathCards(p) {
    var inp = scoreInputsOf(p);
    var r = computeScores(inp);
    var hot = {};
    if (r.crit.some(function (c) { return c.level !== 'ok' && c.level !== 'pending'; })) hot.METABOLIC_REVERSAL = '当前有诱因异常值';
    if (r.cam.level === 'danger' || r.ndSum >= 2) hot.NON_PHARM_REORIENT = '评分阳性 · 基础措施必做';
    if (inp.rass !== null && inp.rass >= 3) hot.ACUTE_AGITATION_HALO = 'RASS ≥ +3';
    if (inp.rass !== null && inp.rass <= -4) hot.CNS_STRUCTURAL_ER = 'RASS ≤ -4 需急诊排查';
    var cards = PATHWAYS.map(function (pw) {
      var prim = primaryOf(p, pw.linkedGroup);
      var toneCls = { ok: 'tone-ok', warn: 'tone-warn', danger: 'tone-danger' }[pw.tone] || 'tone-ok';
      return '<article class="path-card ' + toneCls + '">' +
        '<div class="path-top"><span class="path-icon" aria-hidden="true">' + pw.icon + '</span><div><h3>' + esc(pw.title) + '</h3><small class="muted">' + esc(pw.code) + ' · ' + esc(pw.sub) + '</small></div></div>' +
        (hot[pw.code] ? '<span class="pill danger">当前评分提示：' + esc(hot[pw.code]) + '</span>' : '') +
        '<p class="path-when">' + esc(pw.when) + '</p>' +
        '<div class="path-primary">' + (prim
          ? '🏠❤️ 首选送医：<b>' + esc(prim.name) + '</b><small class="muted">' + esc(prim.dept || '') + (prim.phone ? ' · ' + esc(prim.phone) : '') + '</small>'
          : '🏠❤️ 首选送医：<b class="pending">待设定（' + esc(groupLabel(pw.linkedGroup)) + '）</b>') + '</div>' +
        '<button type="button" class="btn sm" data-action="jump-hospitals" data-group="' + esc(pw.linkedGroup) + '">管理关联医院 · ' + esc(groupLabel(pw.linkedGroup)) + ' →</button>' +
      '</article>';
    }).join('');
    var head = '<tr><th>维度</th>' + PATHWAYS.map(function (pw) { return '<th>' + pw.icon + ' ' + esc(pw.title) + '</th>'; }).join('') + '</tr>';
    var rows = PATH_DIMS.map(function (d) {
      return '<tr><th scope="row">' + esc(d.label) + '</th>' + PATHWAYS.map(function (pw) { return '<td>' + esc(pw.dims[d.key] || '—') + '</td>'; }).join('') + '</tr>';
    }).join('');
    return '<div class="card"><h2>谵妄 4 路径管理卡</h2><p class="muted">四条路径并非互斥：可逆诱因纠正与非药物定向是所有患者的底座；对症用药与颅内急诊由医生判断启动。</p>' +
      '<div class="path-grid">' + cards + '</div></div>' +
      '<div class="card"><h2>6 维对比表</h2><div class="table-wrap"><table class="cmp-table"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div></div>';
  }

  function renderEmergencyHospitals(p) {
    var groups = EH_GROUPS.map(function (g) {
      var list = hospitalsOf(p, g.key);
      var items = list.map(function (h, idx) {
        return '<li class="hosp-item' + (h.isPrimary ? ' is-primary' : '') + '" draggable="true" data-hosp-id="' + esc(h.id) + '" data-group="' + esc(g.key) + '">' +
          '<span class="hosp-rank">TOP ' + (idx + 1) + '</span>' +
          '<div class="hosp-main">' +
            '<b>' + esc(h.name) + '</b>' + (h.isPrimary ? ' <span class="pill ok">🏠❤️ 首选送医</span>' : '') +
            '<small class="muted">' + esc([h.dept, h.doctor, h.phone, h.distance].filter(Boolean).join(' · ')) + '</small>' +
            '<small>救治能力：' + esc(h.capability || '待补') + '</small>' +
            '<label class="hosp-verify"><input type="checkbox" data-hosp-verify="' + esc(h.id) + '"' + (h.capabilityVerified ? ' checked' : '') + ' /> 🔒 已电话核实具备「' + esc(g.short) + '」救治能力</label>' +
          '</div>' +
          '<div class="hosp-actions">' +
            '<button type="button" class="btn sm" data-action="move-hosp-up" data-hosp-id="' + esc(h.id) + '" title="上移"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
            '<button type="button" class="btn sm" data-action="move-hosp-down" data-hosp-id="' + esc(h.id) + '" title="下移"' + (idx === list.length - 1 ? ' disabled' : '') + '>↓</button>' +
            '<button type="button" class="btn sm" data-action="set-hosp-primary" data-hosp-id="' + esc(h.id) + '">❤️ 设为首选</button>' +
            '<button type="button" class="btn sm" data-action="edit-emerg-hospital" data-hosp-id="' + esc(h.id) + '">编辑</button>' +
            '<button type="button" class="btn sm" data-action="del-emerg-hospital" data-hosp-id="' + esc(h.id) + '">删除</button>' +
          '</div>' +
        '</li>';
      }).join('');
      return '<section class="hosp-group' + (state.focusGroup === g.key ? ' is-focus' : '') + '" id="hosp-group-' + esc(g.key) + '">' +
        '<div class="hosp-group-head"><div><h3>' + esc(g.label) + '</h3><small class="muted">需具备：' + esc(g.need) + '</small></div>' +
        '<button type="button" class="btn sm primary" data-action="add-emerg-hospital" data-group="' + esc(g.key) + '"' + (list.length >= MAX_PER_GROUP ? ' disabled' : '') + '>＋ 新增（' + list.length + '/' + MAX_PER_GROUP + '）</button></div>' +
        '<ol class="hosp-list" data-group="' + esc(g.key) + '">' + (items || '<li class="muted">暂无医院，请新增并电话核实救治能力</li>') + '</ol>' +
      '</section>';
    }).join('');
    return '<div class="card"><h2>路径关联 TOP 1–3「应急医院和医生」</h2>' +
      '<p class="muted">可拖拽或用 ↑/↓ 调整顺序；🔒 防送错医院：未勾选「已电话核实救治能力」的医院不能设为首选送医。</p>' +
      '<div class="hosp-groups">' + groups + '</div></div>';
  }

  function openEmergHospitalModal(p, hospId, groupKey) {
    var h = hospId ? ensureEH(p).find(function (x) { return x.id === hospId; }) : null;
    var g = h ? h.group : groupKey;
    var opts = EH_GROUPS.map(function (x) { return '<option value="' + esc(x.key) + '"' + (x.key === g ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('');
    function f(name, label, val, ph) {
      return '<label class="field">' + label + '<input name="' + name + '" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '" /></label>';
    }
    openModal(h ? '编辑应急医院' : '新增应急医院',
      '<form id="form-emerg-hosp" data-hosp-id="' + esc(h ? h.id : '') + '">' +
        '<div class="form-row"><label class="field">分组<select name="group">' + opts + '</select></label>' +
        '<label class="field">医院名称<input name="name" required value="' + esc(h ? h.name : '') + '" /></label></div>' +
        '<div class="form-row">' + f('dept', '科室', h && h.dept, '急诊科 / 神经内科') + f('doctor', '医生', h && h.doctor, '可留空') + '</div>' +
        '<div class="form-row">' + f('phone', '电话', h && h.phone, '急诊分诊台') + f('distance', '距离', h && h.distance, '5 km') + '</div>' +
        f('capability', '救治能力', h && h.capability, '24h 头颅 CT/MRI 等') +
        '<label class="hosp-verify"><input type="checkbox" name="capabilityVerified" value="1"' + (h && h.capabilityVerified ? ' checked' : '') + ' /> 🔒 已电话核实具备该组救治能力</label>' +
        '<div class="score-actions"><button type="submit" class="btn primary">保存</button></div>' +
      '</form>');
  }

  function moveHosp(p, id, delta) {
    var h = ensureEH(p).find(function (x) { return x.id === id; });
    if (!h) return;
    var list = hospitalsOf(p, h.group);
    var i = list.indexOf(h), j = i + delta;
    if (j < 0 || j >= list.length) return;
    var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    list.forEach(function (x, k) { x.rank = k + 1; });
    persistHospitals();
    renderMain();
  }

  function setPrimary(p, id) {
    var h = ensureEH(p).find(function (x) { return x.id === id; });
    if (!h) return;
    if (!h.capabilityVerified) { toast('🔒 请先电话核实并勾选「' + groupLabel(h.group) + '」救治能力，再设为首选'); return; }
    hospitalsOf(p, h.group).forEach(function (x) { x.isPrimary = x.id === id; });
    persistHospitals();
    renderMain();
    toast('已设为首选送医：' + h.name);
  }

  function erCardText(p) {
    var inp = scoreInputsOf(p);
    var r = computeScores(inp);
    var prims = EH_GROUPS.map(function (g) { var h = primaryOf(p, g.key); return g.short + '：' + (h ? h.name + (h.phone ? '（' + h.phone + '）' : '') : '待设定'); });
    return [
      '【患者】' + p.name + ' · ' + ((p.meta && p.meta.stageLabel) || p.tag || ''),
      '【意识】' + r.cam.text + '；' + r.nd.text + '；' + r.rass.text,
      '【诱因/危急值】' + r.crit.map(function (c) { return c.text; }).join('；'),
      '【已知诱因】' + ((p.meta && p.meta.causeScreening) || '待补'),
      '【首选送医】' + prims.join('；')
    ].join('\n');
  }

  function openErCardModal(p) {
    var inp = scoreInputsOf(p);
    var r = computeScores(inp);
    var meds = (p.treatments || []).slice(0, 3).map(function (t) { return esc(t.title); }).join('；') || '待补';
    var prims = EH_GROUPS.map(function (g) {
      var h = primaryOf(p, g.key);
      return '<li><b>' + esc(g.short) + '</b>：' + (h ? esc(h.name) + (h.phone ? ' · ' + esc(h.phone) : '') : '<span class="pending">待设定</span>') + '</li>';
    }).join('');
    openModal('🚑 急诊医生接手卡 · 30 秒读完',
      '<div class="er-card">' +
        '<p class="er-head">' + levelPill(r.overall, r.overall === 'danger' ? '存在危急项 · 优先处理' : r.overall === 'warn' ? '有异常项' : r.overall === 'pending' ? '部分待补' : '暂无危急项') + ' <span class="muted">小清神宝 DeliriumPal · 谵妄/急性意识改变（CX-010）</span></p>' +
        '<div class="er-grid">' +
          '<section class="er-cell"><h4>① 患者与背景</h4><p><b>' + esc(p.name) + '</b></p><p class="muted">' + esc((p.meta && p.meta.stageLabel) || p.tag || '') + '</p></section>' +
          '<section class="er-cell"><h4>② 当前意识评分</h4>' + levelPill(r.cam.level, r.cam.text) + levelPill(r.nd.level, r.nd.text) + levelPill(r.rass.level, r.rass.text) + '</section>' +
          '<section class="er-cell"><h4>③ 诱因危急值</h4>' + r.crit.map(function (c) { return levelPill(c.level, c.text); }).join('') + '<p class="muted">' + esc((p.meta && p.meta.causeScreening) || '') + '</p></section>' +
          '<section class="er-cell"><h4>④ 用药与禁忌</h4><p>近期干预：' + meds + '</p><p class="muted">家属未自行加用苯二氮䓬类/安眠药；抗精神病药前请查 QTc；避免不当物理约束。</p></section>' +
          '<section class="er-cell er-wide"><h4>⑤ 首选送医与联系</h4><ul>' + prims + '</ul></section>' +
        '</div>' +
        '<div class="score-actions"><button type="button" class="btn primary" data-action="copy-er-card">复制交接摘要</button><button type="button" class="btn" data-action="close-modal">关闭</button></div>' +
      '</div>');
  }

  function renderCareTabs() {
    return '<nav class="subnav" role="tablist" aria-label="干预与双红线子页面">' +
      [['paths', '4 路径管理卡与 6 维对比'], ['hospitals', '应急医院和医生 TOP 1–3'], ['scores', '同源三评分实时互动'], ['plan', '干预折叠卡与待问清单']].map(function (item) {
        var isSel = state.careSub === item[0];
        return '<button type="button" role="tab" aria-selected="' + isSel + '" class="subnav-btn' + (isSel ? ' active' : '') + '" data-care-sub="' + item[0] + '">' + item[1] + '</button>';
      }).join('') +
    '</nav>';
  }

  function renderCare(p) {
    var body;
    if (state.careSub === 'hospitals') body = renderEmergencyHospitals(p);
    else if (state.careSub === 'scores') body = renderUnifiedScores(p);
    else if (state.careSub === 'plan') body = renderCarePlan(p);
    else body = renderPathCards(p);
    return renderCareTabs() + body;
  }

  function renderCarePlan(p) {
    var folds = (p.treatments || []).map(function (t) {
      var open = Boolean(state.expandedFolds[t.id]);
      return '<div class="fold-card">' +
        '<button type="button" class="fold-head" data-action="toggle-fold" data-id="' + esc(t.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          '<span>' + esc(t.date + ' · ' + t.title) + '</span>' +
          '<span class="pill accent">' + esc(t.status) + (open ? ' ▲' : ' ▼') + '</span>' +
        '</button>' +
        '<div class="fold-body" ' + (open ? '' : 'hidden') + '>' +
          '<p><strong>泳道类别：</strong>' + esc(t.category) + ' · <strong>机构：</strong>' + esc(t.org) + '</p>' +
          '<p>' + esc(t.detail) + '</p>' +
          '<p class="muted">安全核对提醒：' + esc(t.safetyNote || '非药物环境定向优先；严禁照护者自行加用苯二氮䓬类安眠药或不当物理约束；具体处方调整请向主管医师确认。') + '</p>' +
        '</div>' +
      '</div>';
    }).join('');

    var qRows = sharedOnly(p.questions).map(function (q) {
      return '<li><strong>' + esc(q.date || '待问') + '</strong>：' + esc(q.text) + ' <span class="pill">' + esc(q.answered ? '已沟通' : '待提问') + '</span></li>';
    }).join('');

    return '<div class="grid two">' +
      '<div class="card"><h2>可逆诱因纠正、非药物定向与短期对症干预折叠卡（32 号规范）</h2>' + folds +
        '<form id="form-treatment" style="margin-top:12px">' +
          '<div class="form-row">' +
            '<label class="field">干预事件名称<input name="title" required placeholder="例如：佩戴助听器+日间采光定向 或 复查校正血钙" /></label>' +
            '<label class="field">泳道类别<select name="kind"><option value="cause_correction">可逆诱因纠正</option><option value="non_pharm_reorientation">非药物定向干预</option><option value="short_term_antipsychotic">短期小剂量对症药</option></select></label>' +
            '<label class="field">开始日期<input name="date" type="date" value="2026-11-28" required /></label>' +
          '</div>' +
          '<label class="field" style="margin-bottom:8px">说明<input name="detail" required placeholder="记录停用诱发药、电解质/吸氧纠正、家属陪伴定向或医师短期处方调整事实" /></label>' +
          '<button type="submit" class="btn primary">保存干预记录</button>' +
        '</form>' +
      '</div>' +
      '<div class="card"><h2>肿瘤/ICU/姑息主诊待问清单（自动排除私密记录）</h2>' +
        '<ul>' + (qRows || '<li class="muted">暂无待问问题</li>') + '</ul>' +
        '<form id="form-question" style="margin-top:10px">' +
          '<label class="field" style="margin-bottom:8px">新增待问医生问题<input name="text" required placeholder="例如：当前止痛或止吐方案中哪些药物需注意抗胆碱负荷？" /></label>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button type="submit" class="btn primary">保存问题</button>' +
            '<button type="button" class="btn soft" data-action="ask-ai-questions">带入 AI 对话草稿</button>' +
          '</div>' +
        '</form>' +
      '</div>' +
    '</div>';
  }

  function renderClinical(p) {
    var pool = D.FICTIONAL_TRIALS.concat(D.REAL_SAMPLE_TRIALS || []);
    var meta = D.SNAPSHOT_META || {};
    var poolHeader = '<div class="card" style="margin-bottom:12px">' +
      '<strong>候选池口径声明：</strong>已载 ' + pool.length + ' 条（含 ' + D.FICTIONAL_TRIALS.length + ' 条示例）/ 快照 ' + (meta.recordCount || 0) + ' 条 · 相关 ' + (meta.relevant || 0) + ' 条 · 非全库扫描 · 快照日期 ' + esc(meta.snapshotDate || '未采集') + ' · 登记状态未核实，以官方登记页为准。' +
    '</div>';

    var subtabs = '<nav class="subnav" role="tablist" aria-label="临床研究子页面">' +
      [['match', '③ 登记字段匹配'], ['search', '② 条件检索'], ['saved', '④ 收藏与跟进']].map(function (item) {
        var isSel = state.clinicalSub === item[0];
        return '<button type="button" role="tab" aria-selected="' + isSel + '" class="subnav-btn' + (isSel ? ' active' : '') + '" data-clinical-sub="' + item[0] + '">' + item[1] + '</button>';
      }).join('') +
    '</nav>';

    if (state.clinicalSub === 'match') {
      var profileCard = '<div class="card accent" style="margin-bottom:12px">' +
        '<h3>① 已确认建档字段（仅用已确认档案字段参与对照，待确认按 0 计）</h3>' +
        '<p class="muted">记录摘要：' + esc(p.meta.conditionNote || '待确认') + ' ｜ CAM/Nu-DESC 记录：' + esc(p.meta.camFacts || '待确认') + ' ｜ 可逆诱因排查：' + esc(p.meta.causeScreening || '待确认') + '</p>' +
        '<label style="font-size:12.5px"><input type="checkbox" id="pref-interventional" ' + (state.preferInterventionalOnly ? 'checked' : '') + ' /> 偏好干预性研究排前（仅影响排序，不改变符合度分数）</label>' +
      '</div>';

      var facts = {
        conditionNote: p.meta.conditionNote,
        camFacts: p.meta.camFacts,
        causeScreening: p.meta.causeScreening,
        preferInterventional: p.meta.preferInterventional
      };

      var scored = pool.filter(function (t) { return !state.dismissedTrials[t.trialKey]; }).map(function (t) {
        return { trial: t, res: global.TrialMatch.matchTrial(facts, t) };
      });
      if (state.preferInterventionalOnly) {
        scored.sort(function (a, b) {
          var ai = /interventional/i.test(a.trial.studyType) ? 0 : 1;
          var bi = /interventional/i.test(b.trial.studyType) ? 0 : 1;
          return ai - bi;
        });
      }

      var cards = scored.map(function (item) {
        var t = item.trial, r = item.res;
        var isExcluded = r.tier === '硬性条件不满足';
        var scoreVal = r.pct === null ? '待补充' : (r.pct + '%');
        var evHtml = r.evidence.map(function (ev) {
          var icon = ev.status === 'match' ? '✓' : (ev.status === 'mismatch' ? '✕' : '?');
          return '<li><strong>' + icon + ' ' + esc(ev.label) + '</strong>：记录里是「' + esc(ev.patientValue) + '」（' + esc(ev.source) + '）· 条件要求：' + esc(ev.requirement) + '</li>';
        }).join('');
        var isSaved = (p.savedTrials || []).some(function (s) { return s.trialKey === t.trialKey; });
        return '<div class="trial-card">' +
          '<div class="trial-head">' +
            '<div class="score-box' + (isExcluded ? ' excluded' : '') + '"><div class="score">' + esc(scoreVal) + '</div><div class="score-sub">登记字段符合度 · ' + esc(r.tierLabel) + '</div></div>' +
            '<div style="flex:1;min-width:220px">' +
              '<strong>' + esc(t.title) + '</strong>' +
              '<div class="denom">' + esc(r.denomText) + '</div>' +
              '<div class="muted">' + esc(t.studyType + ' · ' + (t.status || t.statusNote || '状态未核实') + ' · ' + (t.country || '未标注')) + '</div>' +
            '</div>' +
          '</div>' +
          '<ul style="margin:6px 0 8px;padding-left:18px;font-size:12.5px">' + evHtml + '</ul>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button type="button" class="btn sm primary" data-action="save-trial" data-key="' + esc(t.trialKey) + '">' + (isSaved ? '已收藏' : '收藏并跟进') + '</button>' +
            '<button type="button" class="btn sm" data-action="ask-ai-trial" data-key="' + esc(t.trialKey) + '">带入 AI 就诊提问</button>' +
            '<button type="button" class="btn sm" data-action="open-url" data-url="' + esc(t.sourceUrl) + '">官方登记页 ↗</button>' +
            '<button type="button" class="btn sm" data-action="dismiss-trial" data-key="' + esc(t.trialKey) + '">忽略此条</button>' +
          '</div>' +
        '</div>';
      }).join('');
      return poolHeader + subtabs + profileCard + cards;
    }

    if (state.clinicalSub === 'search') {
      var kw = state.searchKw.trim().toLowerCase();
      var filtered = pool.filter(function (t) {
        if (state.searchType !== 'ALL' && t.studyType !== state.searchType) return false;
        if (!kw) return true;
        return (t.title + ' ' + t.trialKey + ' ' + (t.country || '')).toLowerCase().indexOf(kw) >= 0;
      });
      return poolHeader + subtabs +
        '<div class="card" style="margin-bottom:12px"><div class="form-row">' +
          '<label class="field">关键词<input id="trial-kw" value="' + esc(state.searchKw) + '" placeholder="例如：Delirium / Hypoactive / Haloperidol / Non-pharmacological" /></label>' +
          '<label class="field">研究类型<select id="trial-type"><option value="ALL"' + (state.searchType === 'ALL' ? ' selected' : '') + '>全部</option><option value="Interventional"' + (state.searchType === 'Interventional' ? ' selected' : '') + '>Interventional</option><option value="Observational"' + (state.searchType === 'Observational' ? ' selected' : '') + '>Observational</option></select></label>' +
        '</div></div>' +
        filtered.map(function (t) {
          return '<div class="trial-card"><strong>' + esc(t.title) + '</strong><div class="muted">' + esc(t.trialKey + ' · ' + t.studyType + ' · ' + (t.status || t.statusNote || '未核实')) + '</div></div>';
        }).join('');
    }

    var saved = p.savedTrials || [];
    return poolHeader + subtabs + (saved.length ? saved.map(function (s) {
      return '<div class="trial-card"><strong>' + esc(s.title || s.trialKey) + '</strong><div class="muted">' + esc(s.trialKey + ' · 收藏于 ' + (s.savedAt || s.savedOn || '')) + '</div></div>';
    }).join('') : '<div class="card"><p class="muted">暂无收藏的临床研究，请在「③ 登记字段匹配」中点击收藏。</p></div>');
  }

  function renderMind(p) {
    var subtabs = '<nav class="subnav" role="tablist" aria-label="陪护与日记子页面">' +
      [['feel', '陪护观察手记（含私密边界）'], ['coping', '谵妄双红线与环境定向清单']].map(function (item) {
        var isSel = state.mindSub === item[0];
        return '<button type="button" role="tab" aria-selected="' + isSel + '" class="subnav-btn' + (isSel ? ' active' : '') + '" data-mind-sub="' + item[0] + '">' + item[1] + '</button>';
      }).join('') +
    '</nav>';

    if (state.mindSub === 'feel') {
      var list = (p.journal || p.mind || []).map(function (j) {
        return '<li><strong>' + esc(j.date) + '</strong>（' + esc(j.mood || j.role || '记录') + '）' + (j.is_private ? '<span class="pill warn">仅自己可见·不进AI</span>' : '<span class="pill ok">可共享</span>') + '<p style="margin:4px 0">' + esc(j.note || j.text || '') + '</p></li>';
      }).join('');
      return subtabs + '<div class="grid two">' +
        '<div class="card"><h2>记录今日昼夜节律、定向互动与陪护情绪</h2>' +
          '<form id="form-journal">' +
            '<div class="form-row">' +
              '<label class="field">状态<select name="mood"><option>意识清晰</option><option>稳步康复</option><option>夜间波动</option><option>陪护压力</option></select></label>' +
              '<label class="field">隐私边界<select name="is_private"><option value="0">允许整理到就诊草稿</option><option value="1">私密仅自己可见</option></select></label>' +
            '</div>' +
            '<label class="field" style="margin-bottom:8px">内容<textarea name="note" rows="3" required placeholder="记录白日清醒度、夜间睡眠、视听幻觉或定向对话细节，或想单独保留的陪护感受"></textarea></label>' +
            '<button type="submit" class="btn primary">保存手记</button>' +
          '</form>' +
        '</div>' +
        '<div class="card"><h2>历史手记</h2><ul>' + (list || '<li class="muted">暂无记录</li>') + '</ul></div>' +
      '</div>';
    }

    return subtabs + '<div class="card"><h2>谵妄照护双安全红线与病房/居家定向清单</h2>' +
      '<ul>' +
        '<li><strong>红线 1：先排查可逆性器质诱因，严禁将淡漠型谵妄漏判为普通疲乏或抑郁</strong>：突发意识波动或突然异常安静、寡言嗜睡、回答延迟时，第一时间核查指脉氧 SpO₂、床旁血糖 Glu、校正血钙 Ca、血钠 Na⁺、血氨 Ammonia、CRP 感染线索以及近 2 周阿片类/抗胆碱药/苯二氮䓬类药物变化。</li>' +
        '<li><strong>红线 2：非药物环境定向干预优先，严禁照护者自行加用镇静安眠药或不当物理约束</strong>：严禁家属因夜间失眠或喊叫私自喂服艾司唑仑、地西泮、阿普唑仑、劳拉西泮等苯二氮䓬类安眠药（可加重非酒精戒断性谵妄并诱发反常激越或呼吸抑制）；严禁私自捆绑约束手脚。</li>' +
        '<li><strong>感官与昼夜节律定向 5 件事</strong>：日间拉开窗帘自然采光、夜间调暗柔光降噪；晨起及时佩戴平时使用的老花镜与助听器；床头摆放醒目时钟与大字日历；熟悉家属温和轻声说明时间与地点；及时提醒医生评估拔除不必要导尿管并保持排便通畅。</li>' +
        '<li><strong>与主诊医生沟通出口</strong>：所有药物加减、阿片轮换及短期小剂量对症药物使用边界，均交由主管医师现场评估决定。</li>' +
      '</ul></div>';
  }

  function renderReports(p) {
    var subtabs = '<nav class="subnav" role="tablist" aria-label="报告与设置子页面">' +
      [['archive', '资料档案'], ['import', 'MinerU 导入解析'], ['settings', '目录与设置']].map(function (item) {
        var isSel = state.reportsSub === item[0];
        return '<button type="button" role="tab" aria-selected="' + isSel + '" class="subnav-btn' + (isSel ? ' active' : '') + '" data-reports-sub="' + item[0] + '">' + item[1] + '</button>';
      }).join('') +
    '</nav>';

    if (state.reportsSub === 'archive') {
      var reps = p.reports || [];
      var rows = reps.map(function (r) {
        return '<tr><td>' + esc(r.title || '未命名') + '</td><td>' + esc(r.date) + '</td><td>' + esc(r.type) + '</td><td><span class="pill ok">' + esc(r.status) + '</span></td></tr>';
      }).join('');
      return subtabs + '<div class="card"><h2>已归档检验与评估报告</h2><div class="table-wrap"><table><thead><tr><th>文件名</th><th>日期</th><th>类型</th><th>状态</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
    }

    if (state.reportsSub === 'import') {
      var candHtml = state.importCandidates.length ? state.importCandidates.map(function (c, i) {
        return '<tr><td>' + esc(c.metricCode || c.code || '指标') + '</td><td>' + esc(c.valueRaw || c.value || '') + ' ' + esc(c.unitRaw || '') + '</td><td>' + esc(c.occurredAt || c.date || '') + '</td><td><input type="checkbox" class="cand-pick" data-idx="' + i + '" checked /></td></tr>';
      }).join('') : '<tr><td colspan="4" class="muted">上传血气/电解质/校正血钙/血氨/CRP 化验单或护理评估单后，解析候选将在此展示（核对后再入库）。</td></tr>';

      return subtabs + '<div class="card" style="margin-bottom:14px">' +
        '<h2>MinerU 六部件报告解析（单文件上限 32MB · 本地文本/云端双通道）</h2>' +
        '<p class="muted">支持 TXT/CSV/MD 本地零上传抽取及 PDF/图片 MinerU 云解析；Token 仅落本机 0600 密钥文件。</p>' +
        '<form id="form-upload">' +
          '<input type="file" id="upload-file" accept=".pdf,.png,.jpg,.jpeg,.txt,.md,.csv" /> ' +
          '<button type="submit" class="btn primary">上传并解析</button>' +
        '</form>' +
      '</div>' +
      '<div class="card"><h2>解析候选池（核对前不入事实层）</h2>' +
        '<div class="table-wrap"><table><thead><tr><th>项目</th><th>提取值</th><th>日期</th><th>确认</th></tr></thead><tbody>' + candHtml + '</tbody></table></div>' +
        (state.importCandidates.length ? '<button type="button" class="btn primary" data-action="commit-import" style="margin-top:10px">确认入库</button>' : '') +
      '</div>';
    }

    return subtabs + '<div class="card">' +
      '<h2>本机数据目录与系统设置</h2>' +
      '<p>当前数据目录：<code>' + esc(state.dataDir || '未挂载（演示内存模式）') + '</code></p>' +
      '<p class="muted">安全拒绝清单：禁止选择主目录（/Users/...）、桌面（Desktop）、下载根目录（Downloads）或 /tmp 临时目录。</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' +
        '<button type="button" class="btn soft" data-action="native-pick-dir">通过浏览器/宿主选择目录</button>' +
      '</div>' +
      '<form id="form-datadir">' +
        '<div class="form-row"><label class="field">指定专用资料子目录路径<input name="dir" value="' + esc(state.dataDir || '') + '" placeholder="/Users/yourname/delirium-records" /></label></div>' +
        '<button type="submit" class="btn primary">挂载数据目录</button>' +
      '</form>' +
    '</div>';
  }

  function renderMain() {
    var main = document.getElementById('main');
    if (!main) return;
    var p = currentProfile();
    var html = '';
    if (state.page === 'dashboard') html = renderDashboard(p);
    else if (state.page === 'workup') html = renderWorkup(p);
    else if (state.page === 'metrics') html = renderMetrics(p);
    else if (state.page === 'timeline') html = renderTimeline(p);
    else if (state.page === 'care') html = renderCare(p);
    else if (state.page === 'clinical') html = renderClinical(p);
    else if (state.page === 'mind') html = renderMind(p);
    else if (state.page === 'reports') html = renderReports(p);

    main.innerHTML = html;
    renderNav();
    updateChrome();
    if (global.StylePicker && global.SHOW_STYLE_PICKER && state.page === 'dashboard') {
      if (typeof global.StylePicker.mount === 'function') global.StylePicker.mount();
    }
  }

  function openModal(title, bodyHtml) {
    var root = document.getElementById('modal-root');
    if (!root) return;
    root.hidden = false;
    root.innerHTML = '<div class="modal-backdrop" data-action="close-modal">' +
      '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
        '<div class="modal-head"><h3>' + esc(title) + '</h3><button type="button" class="btn sm" data-action="close-modal">关闭</button></div>' +
        '<div class="modal-body">' + bodyHtml + '</div>' +
      '</div></div>';
  }

  function closeModal() {
    var root = document.getElementById('modal-root');
    if (!root) return;
    root.hidden = true;
    root.innerHTML = '';
  }

  function openProfilesModal() {
    var cards = Object.keys(state.profiles).map(function (k) {
      var pr = state.profiles[k];
      var active = k === state.activeProfileKey;
      return '<div class="card" style="margin-bottom:8px;padding:12px 14px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
          '<div><strong>' + esc(pr.name) + '</strong> <span class="pill ' + (pr.is_demo ? 'warn' : 'ok') + '">' + (pr.is_demo ? '模拟示例' : '自建档案') + '</span><div class="muted">' + esc(pr.tag || (pr.meta && pr.meta.stageLabel) || '') + '</div></div>' +
          '<button type="button" class="btn sm ' + (active ? 'soft' : 'primary') + '" data-action="switch-profile" data-key="' + esc(k) + '">' + (active ? '当前档案' : '切换') + '</button>' +
        '</div></div>';
    }).join('');

    var createForm = '<hr style="border:0;border-top:1px solid var(--border);margin:14px 0" />' +
      '<h3>＋ 新建患者档案（本机 SQLite 真实建档，is_demo = 0）</h3>' +
      '<form id="form-new-profile">' +
        '<div class="form-row">' +
          '<label class="field">档案称呼<input name="name" required placeholder="例如：陈先生" /></label>' +
          '<label class="field">主要场景与当前阶段<input name="stageLabel" required placeholder="例如：术后病房淡漠型意识波动观察期" /></label>' +
        '</div>' +
        '<button type="submit" class="btn primary">新建档案并切换</button>' +
      '</form>';

    openModal('切换或新建患者档案', cards + createForm);
  }

  async function pickDirectoryFromPage() {
    if (typeof global.showDirectoryPicker === 'function') {
      try {
        var handle = await global.showDirectoryPicker();
        var chosen = '/' + (handle && handle.name ? handle.name : 'delirium-records');
        if (isForbiddenDir(chosen)) {
          toast('拒绝主目录/桌面/下载根目录/tmp，请选择专用资料子目录');
          return;
        }
        state.dataDir = chosen;
        await apiPost('/data-dir', { dir: chosen });
        renderMain();
        toast('已选择资料目录：' + chosen);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') { toast('已取消目录选择'); return; }
      }
    }
    toast('请在下方输入专用资料子目录路径，或使用桌面端顶部「配置目录」按钮');
  }

  document.addEventListener('click', async function (e) {
    var navEl = e.target.closest('[data-nav]');
    if (navEl) {
      state.page = navEl.getAttribute('data-nav');
      if (navEl.getAttribute('data-action') === 'open-settings') state.reportsSub = 'settings';
      renderMain();
      return;
    }

    var clinSub = e.target.closest('[data-clinical-sub]');
    if (clinSub) { state.clinicalSub = clinSub.getAttribute('data-clinical-sub'); renderMain(); return; }
    var repSub = e.target.closest('[data-reports-sub]');
    if (repSub) { state.reportsSub = repSub.getAttribute('data-reports-sub'); renderMain(); return; }
    var careSub = e.target.closest('[data-care-sub]');
    if (careSub) { state.careSub = careSub.getAttribute('data-care-sub'); renderMain(); return; }
    var mindSub = e.target.closest('[data-mind-sub]');
    if (mindSub) { state.mindSub = mindSub.getAttribute('data-mind-sub'); renderMain(); return; }

    var actEl = e.target.closest('[data-action]');
    if (!actEl) return;
    var act = actEl.getAttribute('data-action');

    if (act === 'close-modal') {
      /* 只有点遮罩本身或关闭按钮才关闭；弹窗内部点击会冒泡到遮罩，需忽略（v0.2 修复：原 stopPropagation 让弹窗内按钮全部失灵） */
      if (actEl.classList.contains('modal-backdrop') && e.target !== actEl) return;
      closeModal();
      return;
    }
    if (act === 'open-er-card') { openErCardModal(currentProfile()); return; }
    if (act === 'copy-er-card') {
      var txt = erCardText(currentProfile());
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast('已复制急诊交接摘要'); }, function () { toast('复制失败，请手动选择文本'); });
      } else { toast('当前环境不支持剪贴板，请手动抄录'); }
      return;
    }
    if (act === 'jump-hospitals') {
      state.careSub = 'hospitals';
      state.focusGroup = actEl.getAttribute('data-group');
      renderMain();
      var gEl = document.getElementById('hosp-group-' + state.focusGroup);
      if (gEl && gEl.scrollIntoView) gEl.scrollIntoView({ block: 'start' });
      return;
    }
    if (act === 'move-hosp-up') { moveHosp(currentProfile(), actEl.getAttribute('data-hosp-id'), -1); return; }
    if (act === 'move-hosp-down') { moveHosp(currentProfile(), actEl.getAttribute('data-hosp-id'), 1); return; }
    if (act === 'set-hosp-primary') { setPrimary(currentProfile(), actEl.getAttribute('data-hosp-id')); return; }
    if (act === 'add-emerg-hospital') {
      var gk = actEl.getAttribute('data-group') || 'neuro_er';
      if (hospitalsOf(currentProfile(), gk).length >= MAX_PER_GROUP) { render(); toast('每组最多 TOP ' + MAX_PER_GROUP + ' 家'); return; }
      openEmergHospitalModal(currentProfile(), null, gk);
      return;
    }
    if (act === 'edit-emerg-hospital') { openEmergHospitalModal(currentProfile(), actEl.getAttribute('data-hosp-id')); return; }
    if (act === 'del-emerg-hospital') {
      var pd = currentProfile();
      var hid = actEl.getAttribute('data-hosp-id');
      var victim = ensureEH(pd).find(function (x) { return x.id === hid; });
      if (!victim) return;
      if (!global.confirm || global.confirm('删除应急医院「' + victim.name + '」？')) {
        pd.emergencyHospitals = ensureEH(pd).filter(function (x) { return x.id !== hid; });
        renumber(pd, victim.group);
        persistHospitals();
        renderMain();
        toast('已删除：' + victim.name);
      }
      return;
    }
    if (act === 'reset-unified-score') {
      delete state.scoreDraft[currentProfile().profileKey];
      renderMain();
      toast('已恢复档案已存值');
      return;
    }
    if (act === 'voice-sample') {
      var vt = document.getElementById('voice-text');
      if (vt) { vt.value = VOICE_SAMPLE; vt.focus(); }
      return;
    }
    if (act === 'voice-save') {
      var vt2 = document.getElementById('voice-text');
      var parsed = parseVoice(vt2 ? vt2.value : '');
      var keys = Object.keys(parsed);
      if (!keys.length) { toast('未从口述中识别到评分要素，请补充 RASS/血氧/血钙等'); return; }
      var merged = Object.assign({}, scoreInputsOf(currentProfile()), parsed);
      saveUnifiedScore(merged);
      renderMain();
      toast('已识别 ' + keys.length + ' 项并保存评分');
      return;
    }
    if (act === 'open-profiles') { openProfilesModal(); return; }
    if (act === 'switch-profile') {
      var key = actEl.getAttribute('data-key');
      if (state.profiles[key]) {
        state.activeProfileKey = key;
        state.selectedMetrics = key === 'del-b' ? ['na', 'crp', 'nudesc_score'] : ['ca', 'spo2', 'nudesc_score'];
        closeModal();
        renderMain();
        toast('已切换至：' + state.profiles[key].name);
      }
      return;
    }
    if (act === 'toggle-font') {
      var isLarge = document.body.classList.toggle('large');
      actEl.setAttribute('aria-pressed', isLarge ? 'true' : 'false');
      return;
    }
    if (act === 'flip-card') {
      var code = actEl.getAttribute('data-code');
      state.flippedCards[code] = !state.flippedCards[code];
      actEl.setAttribute('aria-pressed', state.flippedCards[code] ? 'true' : 'false');
      return;
    }
    if (act === 'toggle-fold') {
      var fid = actEl.getAttribute('data-id');
      state.expandedFolds[fid] = !state.expandedFolds[fid];
      renderMain();
      return;
    }
    if (act === 'pin-point') {
      state.pinnedPoint = actEl.getAttribute('data-id');
      renderMain();
      return;
    }
    if (act === 'pick-data-dir') {
      state.page = 'reports';
      state.reportsSub = 'settings';
      renderMain();
      return;
    }
    if (act === 'native-pick-dir') {
      await pickDirectoryFromPage();
      return;
    }
    if (act === 'about') {
      openModal('关于小清神宝 DeliriumPal', '<p>小清神宝（DeliriumPal）是小 X 宝社区工作台家族成员，面向肿瘤住院/ICU/晚期照护出现谵妄与急性意识改变（CX-010）的患者及陪护家属。</p><p class="muted">严格遵循第①层客观事实与第②层患者向解释边界，不作精神科诊断、不替代临床评估或处方选择。</p>');
      return;
    }
    if (act === 'ask-ai-summary') {
      var p = currentProfile();
      sendAgentDraft('谵妄客观表现与双安全红线摘要', '当前档案：' + p.name + '（' + p.meta.stageLabel + '）\n客观记录：' + p.meta.conditionNote + '\n请帮我梳理下次向肿瘤/ICU/姑息主诊医生沟通确认的问题（含可逆器质诱因排查、淡漠型识别核对、非药物环境定向及用药调整边界，仅整理已记录事实，不作精神科诊断或用药决定）。');
      return;
    }
    if (act === 'ask-ai-questions') {
      var qs = sharedOnly(currentProfile().questions).map(function (q, i) { return (i + 1) + '. ' + q.text; }).join('\n');
      sendAgentDraft('主诊医生沟通待问清单', qs || '暂无待问问题');
      return;
    }
    if (act === 'save-trial') {
      var tk = actEl.getAttribute('data-key');
      var pool = D.FICTIONAL_TRIALS.concat(D.REAL_SAMPLE_TRIALS || []);
      var found = pool.find(function (t) { return t.trialKey === tk; });
      if (found) {
        var prof = currentProfile();
        prof.savedTrials = prof.savedTrials || [];
        if (!prof.savedTrials.some(function (s) { return s.trialKey === tk; })) {
          prof.savedTrials.push({ trialKey: found.trialKey, title: found.title, savedAt: '2026-11-28' });
        }
        renderMain();
        toast('已收藏研究：' + tk);
      }
      return;
    }
    if (act === 'dismiss-trial') {
      state.dismissedTrials[actEl.getAttribute('data-key')] = true;
      renderMain();
      return;
    }
    if (act === 'ask-ai-trial') {
      var keyT = actEl.getAttribute('data-key');
      sendAgentDraft('临床研究就诊提问草稿', '请帮我结合当前谵妄/意识评估档案，整理关于临床研究 ' + keyT + ' 的客观就诊提问要点（提醒：快照状态未核实，以官方登记页为准）。');
      return;
    }
    if (act === 'open-url') {
      openExternalUrl(actEl.getAttribute('data-url'));
      return;
    }
    if (act === 'view-report') {
      toast('已定位报告：' + actEl.getAttribute('data-title'));
      return;
    }
    if (act === 'commit-import') {
      var picked = Array.prototype.slice.call(document.querySelectorAll('.cand-pick:checked')).map(function (cb) {
        return state.importCandidates[Number(cb.getAttribute('data-idx'))];
      }).filter(Boolean);
      if (!picked.length) { toast('请至少勾选一条候选'); return; }
      var prof2 = currentProfile();
      if (apiBase() != null && state.lastBatchId) {
        await apiPost('/mineru/verify', { batchId: state.lastBatchId, profileKey: prof2.profileKey, candidateIds: picked.map(function (c) { return c.id; }) });
      }
      picked.forEach(function (c) {
        prof2.labs.push({
          id: 'lab-imp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
          code: c.metricCode || 'spo2',
          value: Number(c.valueRaw) || 0,
          unit: c.unitRaw || '',
          date: c.occurredAt || '2026-11-28',
          org: 'MinerU 导入',
          method: '候选核对入库',
          refRange: '',
          source: 'MinerU'
        });
      });
      state.importCandidates = [];
      renderMain();
      toast('已核对并入库 ' + picked.length + ' 条候选');
      return;
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target.hasAttribute && e.target.hasAttribute('data-hosp-verify')) {
      var pv = currentProfile();
      var hv = ensureEH(pv).find(function (x) { return x.id === e.target.getAttribute('data-hosp-verify'); });
      if (hv) {
        hv.capabilityVerified = e.target.checked;
        if (!hv.capabilityVerified && hv.isPrimary) { hv.isPrimary = false; toast('🔒 已取消能力核验，同时撤销首选送医'); }
        persistHospitals();
        renderMain();
      }
      return;
    }
    if (e.target.hasAttribute && e.target.hasAttribute('data-score-field')) {
      state.scoreDraft[currentProfile().profileKey] = readScoreForm();
      refreshScoreLive();
      return;
    }
    if (e.target.id === 'toggle-tx-lane') {
      state.showTxLane = e.target.checked;
      renderMain();
      return;
    }
    if (e.target.classList.contains('metric-toggle')) {
      var boxes = Array.prototype.slice.call(document.querySelectorAll('.metric-toggle:checked')).map(function (el) { return el.value; });
      if (boxes.length > MAX_CHART_METRICS) {
        e.target.checked = false;
        toast('一图秀最多同时叠加 ' + MAX_CHART_METRICS + ' 项指标（已回弹勾选）');
        return;
      }
      if (boxes.length === 0) {
        e.target.checked = true;
        toast('至少保留 1 项指标展示');
        return;
      }
      state.selectedMetrics = boxes;
      renderMain();
      return;
    }
    if (e.target.id === 'pref-interventional') {
      state.preferInterventionalOnly = e.target.checked;
      renderMain();
      return;
    }
    if (e.target.id === 'trial-type') {
      state.searchType = e.target.value;
      renderMain();
      return;
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.hasAttribute && e.target.hasAttribute('data-score-field')) {
      state.scoreDraft[currentProfile().profileKey] = readScoreForm();
      refreshScoreLive();
      return;
    }
    if (e.target.id === 'trial-kw') {
      state.searchKw = e.target.value;
      renderMain();
    }
  });

  document.addEventListener('submit', async function (e) {
    var form = e.target;
    if (!form || !form.id) return;
    e.preventDefault();
    var fd = new FormData(form);
    var p = currentProfile();

    if (form.id === 'unified-score-form') {
      saveUnifiedScore(readScoreForm());
      renderMain();
      toast('已保存三评分输入到档案');
      return;
    }

    if (form.id === 'form-emerg-hosp') {
      var hid2 = form.getAttribute('data-hosp-id');
      var grp = String(fd.get('group') || 'neuro_er');
      var list2 = ensureEH(p);
      var rec = hid2 ? list2.find(function (x) { return x.id === hid2; }) : null;
      if (!rec && hospitalsOf(p, grp).length >= MAX_PER_GROUP) { closeModal(); render(); toast('每组最多 TOP ' + MAX_PER_GROUP + ' 家'); return; }
      if (rec && rec.group !== grp && hospitalsOf(p, grp).length >= MAX_PER_GROUP) { closeModal(); render(); toast('目标分组已满 ' + MAX_PER_GROUP + ' 家'); return; }
      var oldGroup = rec ? rec.group : null;
      if (!rec) { rec = { id: 'eh-' + Date.now(), rank: hospitalsOf(p, grp).length + 1, isPrimary: false }; list2.push(rec); }
      else if (oldGroup !== grp) { rec.isPrimary = false; rec.rank = hospitalsOf(p, grp).length + 1; }
      rec.group = grp;
      rec.name = String(fd.get('name') || '').trim();
      rec.dept = String(fd.get('dept') || '');
      rec.doctor = String(fd.get('doctor') || '');
      rec.phone = String(fd.get('phone') || '');
      rec.distance = String(fd.get('distance') || '');
      rec.capability = String(fd.get('capability') || '');
      rec.capabilityVerified = fd.get('capabilityVerified') === '1';
      if (!rec.capabilityVerified) rec.isPrimary = false;
      if (oldGroup && oldGroup !== grp) renumber(p, oldGroup);
      renumber(p, grp);
      persistHospitals();
      closeModal();
      renderMain();
      toast('已保存应急医院：' + rec.name);
      return;
    }

    if (form.id === 'form-lab') {
      var code = fd.get('code');
      var def = D.METRIC_DEFS.find(function (m) { return m.code === code; }) || { unit: '' };
      var row = {
        id: 'lab-' + Date.now(),
        code: code,
        value: Number(fd.get('value')),
        unit: def.unit,
        date: fd.get('date'),
        org: fd.get('org'),
        method: '录入',
        refRange: def.refRange || '',
        source: '手工录入'
      };
      p.labs.push(row);
      await apiPost('/profiles/' + encodeURIComponent(p.profileKey) + '/lab', row);
      renderMain();
      toast('已保存指标记录');
      return;
    }

    if (form.id === 'form-workup') {
      var wRow = {
        id: 'w-' + Date.now(),
        date: fd.get('date'),
        category: fd.get('category'),
        title: fd.get('title'),
        motor_pattern: fd.get('motor_pattern'),
        status: '已确认',
        result: fd.get('result'),
        source: fd.get('source')
      };
      p.workups.unshift(wRow);
      await apiPost('/profiles/' + encodeURIComponent(p.profileKey) + '/workup', wRow);
      renderMain();
      toast('已保存排查记录');
      return;
    }

    if (form.id === 'form-treatment') {
      var tKind = fd.get('kind') || 'cause_correction';
      var catMap = {
        cause_correction: '可逆诱因纠正',
        non_pharm_reorientation: '非药物定向干预',
        short_term_antipsychotic: '短期小剂量对症药'
      };
      var tRow = {
        id: 'tx-' + Date.now(),
        kind: tKind,
        date: fd.get('date'),
        endDate: fd.get('date'),
        title: fd.get('title'),
        category: catMap[tKind] || '干预与随访',
        org: '本院',
        status: '已记录',
        detail: fd.get('detail')
      };
      p.treatments.unshift(tRow);
      state.expandedFolds[tRow.id] = true;
      await apiPost('/profiles/' + encodeURIComponent(p.profileKey) + '/treatment', tRow);
      renderMain();
      toast('已保存干预记录');
      return;
    }

    if (form.id === 'form-question') {
      var qRow = { id: 'q-' + Date.now(), date: '2026-11-28', text: fd.get('text'), answered: false, is_private: false };
      p.questions.push(qRow);
      await apiPost('/profiles/' + encodeURIComponent(p.profileKey) + '/question', qRow);
      renderMain();
      toast('已保存待问问题');
      return;
    }

    if (form.id === 'form-journal') {
      var jRow = { id: 'j-' + Date.now(), date: '2026-11-28', mood: fd.get('mood'), note: fd.get('note'), is_private: fd.get('is_private') === '1' };
      p.journal = p.journal || [];
      p.journal.unshift(jRow);
      await apiPost('/profiles/' + encodeURIComponent(p.profileKey) + '/mind', { text: jRow.note, role: jRow.mood, date: jRow.date, is_private: jRow.is_private });
      renderMain();
      toast('已保存手记');
      return;
    }

    if (form.id === 'form-new-profile') {
      var name = String(fd.get('name') || '').trim();
      var stageLabel = String(fd.get('stageLabel') || '').trim();
      if (!name) { toast('请填写档案称呼'); return; }
      var createdRes = await apiPost('/profiles', { name: name, tag: stageLabel, facts: { conditionNote: stageLabel } });
      var newKey = (createdRes && createdRes.profileKey) || ('del-u-' + Date.now());
      var created = {
        profileKey: newKey,
        name: name,
        tag: stageLabel,
        is_demo: 0,
        createdOn: '2026-11-28',
        meta: {
          stageLabel: stageLabel,
          subtypeNote: '自建真实档案',
          conditionNote: stageLabel,
          camFacts: '待补充 CAM 四要素、Nu-DESC 与 RASS 客观观察事实',
          causeScreening: '待补充血氧、血糖、血钠、校正血钙、血氨、CRP 与用药核查记录',
          preferInterventional: false
        },
        actionPlan: ['请配置本机专用资料目录，并录入 CAM 四要素、Nu-DESC/RASS 及可逆器质诱因排查记录。'],
        workups: [], labs: [], treatments: [], questions: [], hospitals: [], reports: [], docs: [], savedTrials: [], journal: []
      };
      state.profiles[newKey] = created;
      state.activeProfileKey = newKey;
      closeModal();
      renderMain();
      toast('已创建并切换至：' + name);
      return;
    }

    if (form.id === 'form-datadir') {
      var dir = String(fd.get('dir') || '').trim();
      if (isForbiddenDir(dir)) {
        toast('拒绝主目录、桌面、下载根目录或 /tmp，请输入专用资料子目录');
        return;
      }
      var res = await apiPost('/data-dir', { dir: dir });
      if (res && res.ok === false) {
        toast(res.error || '目录校验未通过');
        return;
      }
      state.dataDir = (res && res.dir) || dir;
      renderMain();
      toast('数据目录已挂载：' + state.dataDir);
      return;
    }

    if (form.id === 'form-upload') {
      var fileInput = document.getElementById('upload-file');
      var file = fileInput && fileInput.files && fileInput.files[0];
      if (!file) { toast('请先选择文件'); return; }
      var MAX_UPLOAD_BYTES = 32 * 1024 * 1024;
      if (file.size > MAX_UPLOAD_BYTES) {
        fileInput.value = '';
        render();
        toast('文件超过 32MB 上限（413 守卫）');
        return;
      }
      toast('已提交解析：' + file.name);
      return;
    }
  });

  var dragHospId = null;
  document.addEventListener('dragstart', function (e) {
    var li = e.target.closest && e.target.closest('.hosp-item');
    if (!li) return;
    dragHospId = li.getAttribute('data-hosp-id');
    li.classList.add('dragging');
    if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragHospId); } catch (err) {} }
  });
  document.addEventListener('dragover', function (e) {
    var li = e.target.closest && e.target.closest('.hosp-item');
    if (!li || !dragHospId) return;
    e.preventDefault();
    li.classList.add('drag-over');
  });
  document.addEventListener('dragleave', function (e) {
    var li = e.target.closest && e.target.closest('.hosp-item');
    if (li) li.classList.remove('drag-over');
  });
  document.addEventListener('drop', function (e) {
    var li = e.target.closest && e.target.closest('.hosp-item');
    if (!li || !dragHospId) return;
    e.preventDefault();
    var p = currentProfile();
    var src = ensureEH(p).find(function (x) { return x.id === dragHospId; });
    var dst = ensureEH(p).find(function (x) { return x.id === li.getAttribute('data-hosp-id'); });
    dragHospId = null;
    if (!src || !dst || src === dst) { renderMain(); return; }
    if (src.group !== dst.group) { toast('只能在同一组内拖拽排序'); renderMain(); return; }
    var list = hospitalsOf(p, src.group).filter(function (x) { return x !== src; });
    list.splice(list.indexOf(dst), 0, src);
    list.forEach(function (x, k) { x.rank = k + 1; });
    persistHospitals();
    renderMain();
    toast('已调整排序：' + src.name + ' → TOP ' + src.rank);
  });
  document.addEventListener('dragend', function () { dragHospId = null; });

  function render() { return renderMain(); }
  global.DELIRIUM_APP = { state: state, render: renderMain };
  renderMain();
})(typeof window !== 'undefined' ? window : globalThis);

/* ── 开发版数据源（scripts/migrate-public.mjs 注入点；原型无此块）── */
;(function () {
  var apiBase = "__API_BASE__";
  if (location.protocol === 'file:') return;
  var resolvedBase = (apiBase && apiBase !== "__" + "API_BASE__") ? apiBase : (location.pathname.indexOf('/delirium') === 0 ? '/api/delirium' : '');
  window.DELIRIUM_API_BASE = resolvedBase;
  fetch(resolvedBase + '/bootstrap').then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function (b) {
    if (!b || !b.profiles) return;
    var app = window.DELIRIUM_APP;
    if (b.snapshotMeta) window.DEMO_DATA.SNAPSHOT_META = b.snapshotMeta;
    if (Array.isArray(b.realSampleTrials)) window.DEMO_DATA.REAL_SAMPLE_TRIALS = b.realSampleTrials;
    if (app && app.state) {
      app.state.profiles = b.profiles;
      if (b.dataDir) {
        app.state.dataDir = b.dataDir;
        app.state.dataDirSource = b.dataDirPersisted ? 'sqlite' : 'host';
      }
      if (!app.state.profiles[app.state.activeProfileKey]) {
        var keys = Object.keys(app.state.profiles);
        if (keys.length) app.state.activeProfileKey = keys[0];
      }
      app.render();
    }
  }).catch(function (e) {
    console.warn('[delirium] bootstrap 不可用，继续使用演示数据：', String((e && e.message) || e));
  });
})();