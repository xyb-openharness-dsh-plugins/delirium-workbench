/* 小清神宝（DeliriumPal）· 谵妄/急性意识改变（CX-010）工作台 · 核心交互应用 */
(function (global) {
  'use strict';

  var APP_INFO = { version: 'v0.1.0', build: '2026-11-28' };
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

  function renderCare(p) {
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
      '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" onclick="event.stopPropagation()">' +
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
    var mindSub = e.target.closest('[data-mind-sub]');
    if (mindSub) { state.mindSub = mindSub.getAttribute('data-mind-sub'); renderMain(); return; }

    var actEl = e.target.closest('[data-action]');
    if (!actEl) return;
    var act = actEl.getAttribute('data-action');

    if (act === 'close-modal') { closeModal(); return; }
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