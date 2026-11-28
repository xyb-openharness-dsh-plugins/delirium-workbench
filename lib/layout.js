/**
 * 面板参数唯一来源（customFrame: true）。
 * 宿主硬约束：businessWidth ∈ [0.25, 0.7]；与 AGENT_PANE.default 互补为 1。
 */
export const PANEL = Object.freeze({
  customFrame: true,
  businessSide: 'left',
  businessWidth: 0.65,
  businessWidthMin: 0.55,
  businessWidthMax: 0.7
});

export const AGENT_PANE = Object.freeze({
  default: 0.35,
  min: 0.25,
  max: 0.45,
  step: 0.02,
  hideable: true,
  resizable: true
});

export function assertPanelConfig(panel = PANEL) {
  const problems = [];
  if (!['left', 'right'].includes(panel.businessSide)) {
    problems.push(`businessSide 必须是 left|right，当前 ${panel.businessSide}`);
  }
  if (!(panel.businessWidth >= 0.25 && panel.businessWidth <= 0.7)) {
    problems.push(`businessWidth 必须在 0.25–0.7，当前 ${panel.businessWidth}`);
  }
  if (Math.abs((panel.businessWidth + AGENT_PANE.default) - 1) > 1e-9) {
    problems.push(`businessWidth(${panel.businessWidth}) 与 AGENT_PANE.default(${AGENT_PANE.default}) 必须互补为 1`);
  }
  if (problems.length) throw new Error('面板配置不合法：' + problems.join('；'));
  return true;
}

export const AGENT_SIZES = Object.freeze({ narrow: '24%', std: '32%', wide: '44%' });
export const BREAKPOINTS = Object.freeze({ wide: 1180, mid: 900, narrow: 600 });
