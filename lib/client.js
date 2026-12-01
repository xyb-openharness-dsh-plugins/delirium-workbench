/* 由 scripts/build-client.mjs 从 src/client.js 生成，勿手改。 */
/* 面板参数来自 lib/layout.js，版本来自 lib/version.js（VERSION 派生）。 */
window.__ModuleLoader__.load({
  id: "@xyb-community/delirium-workbench",
  factory(require) {
    const React = require('react')
    /* 注入点：与 lib/layout.js 同源，客户端不许另写一份 0.65 */
    const __PANEL_LAYOUT__ = {"customFrame":true,"businessSide":"left","businessWidth":0.65,"businessWidthMin":0.55,"businessWidthMax":0.7}
    /* 会话面板参数（默认/最小/最大/步进）同源于 lib/layout.js */
    const __AGENT_PANE__ = {"default":0.35,"min":0.25,"max":0.45,"step":0.02,"hideable":true,"resizable":true}
    const __VERSION__ = "0.2.0"

    /**
     * DSH Desktop 工作台客户端外壳（A 家族 customFrame: true · 小清神宝 DeliriumPal）。
     * 业务界面来自 public/，由 iframe 装入；右侧为宿主原生 AI 会话面板（完整满足 14 项契约）。
     */
    const UI_ENTRY = '/delirium/';
    const HEALTH_URL = '/api/delirium/health';
    const DATA_ROOT_URL = '/api/delirium/data-dir';

    const HOME_EXACT = /^(\/Users\/[^/]+|\/home\/[^/]+|\/root|[A-Za-z]:\\Users\\[^\\]+)$/i;
    const FORBIDDEN_DIR = /((Desktop|桌面)$|(Downloads?|下载(夹)?)$|^(\/tmp|\/private\/tmp|\/var\/folders\/|\/private\/var\/folders\/))/i;
    const isForbiddenDir = (dir) => HOME_EXACT.test(dir) || FORBIDDEN_DIR.test(dir);

    const META = {
      title: '小清神宝工作台 · 谵妄/急性意识改变',
      panelTitle: '小清神宝（DeliriumPal）· 谵妄/急性意识改变工作台',
      icon: '🌿',
      repository: 'https://github.com/xyb-openharness-dsh-plugins/delirium-workbench',
      description: '面向肿瘤住院、ICU 及晚期照护患者的本机优先工作台：CAM 四要素与 Nu-DESC/RASS 客观事实记录、可逆器质诱因排查与淡漠型防漏判、非药物定向优先双安全红线、8 项核心指标与 3 条治疗泳道一图秀、临床试验粗筛与 MinerU 报告解析入库',
      audience: '肿瘤住院/ICU/姑息照护出现急性意识与注意力波动的患者及陪护家属',
      requirements: '本机数据整理；不做精神科诊断、不替代临床评估或处方选择，判断由用户与其医生做出。',
      author: '小清神宝社区贡献者'
    };

    const CLIENT_NAME = 'delirium-workbench';
    const INJECT = ['desktopWorkbenches', 'sessions'];

    const LOAD_GRACE_MS = 8000;
    const NO_SESSION_CAPABILITY_NOTE = '当前 Desktop 版本不支持从面板调起会话；请从左侧会话列表新建会话';

    const AGENT = __AGENT_PANE__;
    const AGENT_DEFAULT = Number(AGENT.default);
    const AGENT_MIN = Number(AGENT.min);
    const AGENT_MAX = Number(AGENT.max);
    const AGENT_STEP = Number(AGENT.step || 0.02);
    const NARROW_BELOW = 760;
    const DRAWER_MAX = 520;
    const WIDTH_KEY = 'delirium.agent-pane.v1';
    const DRAFT_KEY = 'delirium.agent-drafts.v1';

    const clampWidth = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(AGENT_MAX, Math.max(AGENT_MIN, n)) : AGENT_DEFAULT;
    };
    const snapWidth = (v) => clampWidth(Math.round(v / AGENT_STEP) * AGENT_STEP);
    const round4 = (v) => Math.round(v * 10000) / 10000;

    function loadWidth() {
      try { return clampWidth(localStorage.getItem(WIDTH_KEY)); } catch { return AGENT_DEFAULT; }
    }
    function saveWidth(w) {
      try { localStorage.setItem(WIDTH_KEY, String(w)); } catch {}
    }

    function rememberDraft(entry) {
      try {
        const list = JSON.parse(localStorage.getItem(DRAFT_KEY) || '[]');
        list.push({ ...entry, ts: Date.now() });
        localStorage.setItem(DRAFT_KEY, JSON.stringify(list.slice(-10)));
      } catch {}
    }

    function onboardingPrompt() {
      return '你好，我正在使用小清神宝（谵妄/急性意识改变工作台）整理最近的 CAM 四要素、Nu-DESC/RASS 客观表现、血氧 SpO₂、血糖 Glu、血钠 Na⁺、校正血钙 Ca、血氨、CRP 以及可逆诱因纠正与非药物定向干预时间轴。请帮我梳理下次与主诊医生沟通可以确认的问题清单（仅整理已记录事实，不作精神科诊断或用药决定）。';
    }

    function createPanel(React, host) {
      const { createElement: h, useState, useEffect, useRef } = React;
      const service = host?.desktopWorkbenches?.service || host?.desktopWorkbenches;

      return function Panel(props) {
        const { conversation } = props || {};
        const [phase, setPhase] = useState('loading');
        const [detail, setDetail] = useState('');
        const [version, setVersion] = useState('');
        const [attempt, setAttempt] = useState(0);
        const [paneOpen, setPaneOpen] = useState(true);
        const [connecting, setConnecting] = useState(false);
        const [width, setWidth] = useState(loadWidth);
        const [narrow, setNarrow] = useState(false);
        const [dragging, setDragging] = useState(false);
        const [note, setNote] = useState('');
        const [dataDir, setDataDir] = useState('');

        const timer = useRef(null);
        const shellRef = useRef(null);
        const dragHostRef = useRef(null);
        const frameRef = useRef(null);
        const creatingRef = useRef(false);

        const [sessionTick, setSessionTick] = useState(0);
        const ownedSession = () => {
          try {
            const id = service?.currentSession?.();
            return id && service?.ownsSession?.(id) ? id : null;
          } catch {
            return null;
          }
        };
        const activeSession = ownedSession();
        void sessionTick;
        const hasConversation = Boolean(activeSession); // pane-contract-allow: 已用 ownsSession(currentSession()) 判归属
        const canOpenSession = typeof service?.newSession === 'function';

        useEffect(() => {
          const interval = setInterval(() => {
            try {
              const list = JSON.parse(localStorage.getItem(DRAFT_KEY) || '[]');
              if (!list.length) return;
              const sid = ownedSession();
              if (!sid) return;
              const fn = service?.appendDraft || service?.setDraft;
              if (typeof fn === 'function') {
                const latest = list[list.length - 1];
                fn(sid, latest.prompt);
                localStorage.setItem(DRAFT_KEY, '[]');
                setNote('草稿已填入会话，按回车发送（不自动发送）');
              }
            } catch {}
          }, 500);
          const unsubscribe = service?.subscribe?.(() => {
            setNote('');
            setSessionTick((n) => n + 1);
          });
          return () => {
            clearInterval(interval);
            unsubscribe?.();
          };
        }, []);

        useEffect(() => {
          setPhase('loading');
          setDetail('');
          const controller = new AbortController();
          fetch(HEALTH_URL, { signal: controller.signal, credentials: 'same-origin' })
            .then(async (r) => {
              if (!r.ok) throw new Error(`服务连接失败 (${r.status})`);
              return r.json();
            })
            .then((health) => {
              if (!controller.signal.aborted) {
                setVersion(health.version || '');
                setPhase('ready');
              }
            })
            .catch((err) => {
              if (controller.signal.aborted) return;
              setDetail(err.message);
              setPhase('broken');
            });

          fetch(DATA_ROOT_URL, { signal: controller.signal, credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (d && d.dir && !controller.signal.aborted) setDataDir(d.dir); })
            .catch(() => {});

          timer.current = setTimeout(() => {
            setPhase((cur) => (cur === 'loading' ? 'broken' : cur));
          }, LOAD_GRACE_MS);
          return () => { controller.abort(); clearTimeout(timer.current); };
        }, [attempt]);

        useEffect(() => {
          const onMsg = (ev) => {
            const d = ev?.data;
            if (!d || typeof d !== 'object') return;
            if (d.type === 'delirium:open-external' && typeof d.url === 'string' && /^https?:\/\//i.test(d.url)) {
              try { window.open(d.url, '_blank', 'noopener'); } catch {}
            }
            if (d.type === 'delirium:agent-draft' && typeof d.draft === 'string') {
              void openAgent(d.draft);
            }
          };
          window.addEventListener('message', onMsg);
          return () => window.removeEventListener('message', onMsg);
        });

        useEffect(() => {
          const node = shellRef.current;
          if (!node || typeof ResizeObserver !== 'function') return undefined;
          const obs = new ResizeObserver((entries) => {
            const w = entries[0]?.contentRect?.width ?? 0;
            setNarrow(w > 0 && w < NARROW_BELOW);
          });
          obs.observe(node);
          return () => obs.disconnect();
        }, []);

        const applyWidth = (next) => {
          const snapped = round4(snapWidth(next));
          setWidth(snapped);
          saveWidth(snapped);
        };

        useEffect(() => {
          if (!dragging) return undefined;
          const onMove = (ev) => {
            const rect = dragHostRef.current?.getBoundingClientRect?.();
            if (!rect?.width) return;
            applyWidth((rect.right - ev.clientX) / rect.width);
          };
          const stop = () => { dragHostRef.current = null; setDragging(false); };
          document.addEventListener('pointermove', onMove);
          document.addEventListener('pointerup', stop);
          document.addEventListener('pointercancel', stop);
          return () => {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', stop);
            document.removeEventListener('pointercancel', stop);
          };
        }, [dragging]);

        async function pickDirectory() {
          const picker = host?.uiWorkspace?.pickDirectory || window.uiWorkspace?.pickDirectory;
          if (typeof picker !== 'function') {
            setNote('当前宿主未提供 uiWorkspace.pickDirectory，请在工作台设置页查看降级提示');
            return;
          }
          try {
            const chosen = await picker({ title: '选择小清神宝患者资料目录（勿选桌面/下载根目录/主目录/tmp）' });
            if (!chosen) { setNote('已取消目录选择'); return; }
            if (isForbiddenDir(chosen)) {
              setNote('不可选择主目录、桌面、下载根目录或 /tmp');
              return;
            }
            const r = await fetch(DATA_ROOT_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ dir: chosen })
            }).then((x) => x.json());
            if (r && r.ok) {
              setDataDir(r.dir || chosen);
              setNote('已保存资料目录：' + (r.dir || chosen));
            } else {
              setNote('目录保存失败：' + (r?.error || '未知错误'));
            }
          } catch (err) {
            setNote('选择目录异常：' + (err?.message || err));
          }
        }

        async function openAgent(prompt = null) {
          setNote('');
          if (!canOpenSession) {
            setNote(NO_SESSION_CAPABILITY_NOTE);
            return;
          }
          const existing = ownedSession();
          if (existing) {
            setPaneOpen(true);
            if (prompt) {
              rememberDraft({ sessionId: existing, prompt });
              setNote('已填入会话草稿，按回车发送（不自动发送）');
            }
            return;
          }
          if (creatingRef.current) return;
          creatingRef.current = true;
          setConnecting(true);
          try {
            let workspaceId;
            try { workspaceId = service?.defaultWorkspace?.()?.workspaceId; } catch { workspaceId = undefined; }
            const id = await service.newSession(workspaceId);
            if (!id) {
              setNote('已取消资料目录选择，没有创建会话。可以再次点击「AI 对话」重试。');
              return;
            }
            setPaneOpen(true);
            rememberDraft({ sessionId: id, prompt: prompt || onboardingPrompt() });
            setNote('会话已就绪：草稿已填入右侧输入框，按回车发送（不自动发送）');
          } catch (err) {
            setNote(`没能调起会话（失败）：${err?.message ?? err}。可以再次点击重试。`);
          } finally {
            creatingRef.current = false;
            setConnecting(false);
          }
        }

        function onAgentClick() {
          if (!hasConversation) { void openAgent(); return; }
          setPaneOpen((open) => !open);
        }

        const paneVisible = paneOpen && (hasConversation || connecting);
        const asideStyle = narrow
          ? {
              display: paneVisible ? 'flex' : 'none',
              position: 'fixed',
              top: 44,
              right: 0,
              bottom: 0,
              width: `min(92vw, ${DRAWER_MAX}px)`,
              zIndex: 60,
              background: '#fffdf9',
              borderLeft: '1px solid #e5dccf'
            }
          : {
              display: paneVisible ? 'flex' : 'none',
              width: `${Math.round(width * 100)}%`,
              minWidth: 260,
              flexDirection: 'column',
              borderLeft: '1px solid #e5dccf',
              background: '#fffdf9'
            };

        return h('main', {
          ref: shellRef,
          style: { display: 'flex', flexDirection: 'column', height: '100%', width: '100%', background: '#faf7f2' }
        }, [
          h('header', {
            key: 'hdr',
            style: {
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '6px 12px', paddingLeft: 'calc(12px + var(--dsh-frame-leading-clearance, 64px))',
              borderBottom: '1px solid #e5dccf', background: '#fffdf9', gap: 8
            }
          }, [
            h('div', { key: 'l', style: { display: 'flex', alignItems: 'center', gap: 8 } }, [
              h('strong', { key: 't' }, '🌿 小清神宝 · DeliriumPal'),
              h('span', { key: 'v', style: { fontSize: 12, padding: '1px 7px', borderRadius: 99, background: '#e8f4f2', color: '#256b64' } }, version ? `v${version}` : '加载中')
            ]),
            h('div', { key: 'm', style: { fontSize: 12, color: '#6c6157', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
              note || (dataDir ? `资料目录：${dataDir}` : '点击「配置目录」选择本机资料路径')
            ),
            h('div', { key: 'r', style: { display: 'flex', alignItems: 'center', gap: 6 } }, [
              h('button', { key: 'dir', type: 'button', onClick: pickDirectory }, '配置目录'),
              h('button', {
                key: 'ai',
                type: 'button',
                disabled: !canOpenSession,
                title: canOpenSession ? '展开或新建 AI 整理会话' : NO_SESSION_CAPABILITY_NOTE,
                onClick: onAgentClick
              }, hasConversation ? (paneOpen ? '收起 AI' : 'AI 对话') : (connecting ? '连接中…' : 'AI 对话'))
            ])
          ]),
          h('div', {
            key: 'body',
            style: { display: 'flex', flex: 1, minHeight: 0, position: 'relative' }
          }, [
            h('div', { key: 'biz', style: { flex: 1, minWidth: 0, position: 'relative' } }, [
              phase === 'broken'
                ? h('div', { key: 'err', style: { padding: 20 } }, [
                    h('p', { key: 'p' }, `工作台连接失败：${detail}`),
                    h('button', { key: 'retry', type: 'button', onClick: () => setAttempt((a) => a + 1) }, '重试连接')
                  ])
                : h('iframe', {
                    key: 'frame',
                    ref: frameRef,
                    src: UI_ENTRY,
                    title: META.panelTitle,
                    sandbox: 'allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-popups-to-escape-sandbox',
                    style: { width: '100%', height: '100%', border: 0, display: 'block' },
                    onLoad: () => { setPhase('ready'); clearTimeout(timer.current); }
                  }),
              dragging ? h('div', { key: 'mask', style: { position: 'absolute', inset: 0, zIndex: 50, cursor: 'col-resize' } }) : null
            ]),
            !narrow && paneVisible ? h('div', {
              key: 'splitter',
              role: 'separator',
              tabIndex: 0,
              'aria-orientation': 'vertical',
              onPointerDown: (e) => {
                e.preventDefault();
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
                dragHostRef.current = shellRef.current;
                setDragging(true);
              },
              onKeyDown: (e) => {
                const delta = { ArrowLeft: AGENT_STEP, ArrowRight: -AGENT_STEP }[e.key];
                if (delta !== undefined) { e.preventDefault(); applyWidth(width + delta); }
              },
              style: { width: 1, cursor: 'col-resize', background: '#e5dccf', position: 'relative' }
            }) : null,
            h('aside', { key: 'aside', style: asideStyle }, conversation || null)
          ])
        ]);
      };
    }

    function apply(ctx) {
      const layout = __PANEL_LAYOUT__;
      if (ctx?.desktopWorkbenches?.register) {
        const Panel = createPanel(React, ctx);
        ctx.effect(() => ctx.desktopWorkbenches.register({
          id: CLIENT_NAME,
          title: META.title,
          panelTitle: META.panelTitle,
          icon: META.icon,
          description: META.description,
          repository: META.repository,
          audience: META.audience,
          requirements: META.requirements,
          initialization: 'empty',
          embedded: true,
          version: __VERSION__,
          author: META.author,
          layout: { businessSide: layout.businessSide, businessWidth: layout.businessWidth },
          customFrame: layout.customFrame
        }, Panel));
      }
    }


    return { apply, inject: INJECT }
  }
})
