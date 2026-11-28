/**
 * 小清神宝（DeliriumPal）· 文档 markdown/CSV/文本 → 候选指标抽取（metricCode = metric_defs.code）
 * 职责边界：只抄写报告原文里的项目/数值/单位/日期，不做医疗结论或判读。
 */

const SUPERSCRIPT = { 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', 12: '¹²' };
const ENTITIES = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };

function decodeEntities(text) {
  return String(text).replace(/&(?:lt|gt|amp|quot|#39|nbsp);/g, (entity) => ENTITIES[entity] ?? entity);
}

export function htmlTablesToPipes(markdown) {
  const source = String(markdown ?? '');
  if (!/<table/i.test(source)) return source;
  return source.replace(/<table[\s\S]*?<\/table>/gi, (table) => {
    const rows = table.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    const lines = [];
    for (const row of rows) {
      const cells = row.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) || [];
      const out = [];
      for (const cell of cells) {
        const openTag = (cell.match(/^<t[dh][^>]*>/i) || [''])[0];
        const span = Number((openTag.match(/colspan\s*=\s*["']?(\d+)/i) || [])[1] || 1);
        const text = cell
          .replace(/^<t[dh][^>]*>/i, '')
          .replace(/<\/t[dh]>$/i, '')
          .replace(/<[^>]+>/g, '')
          .replace(/\|/g, '/')
          .replace(/\s+/g, ' ')
          .trim();
        out.push(decodeEntities(text), ...Array(Math.max(0, span - 1)).fill(''));
      }
      if (out.length) lines.push(`| ${out.join(' | ')} |`);
    }
    if (!lines.length) return '';
    const columns = lines[0].split('|').length - 2;
    const separator = `| ${Array.from({ length: columns }, () => '---').join(' | ')} |`;
    return `\n${lines[0]}\n${separator}\n${lines.slice(1).join('\n')}\n`;
  });
}

/** 谵妄/急性意识改变核心指标词表（更具体别名排前） */
export const METRIC_ALIASES = [
  [/(?:血氧饱和度|指脉氧|脉搏血氧|SpO2|SpO₂)/iu, 'spo2'],
  [/(?:指尖血糖|空腹血糖|床旁血糖|血糖|\bGlu\b|\bGlucose\b)/iu, 'glu'],
  [/(?:白蛋白校正血钙|校正血钙|校正钙|血钙|血清钙|\bCa\b|\bCalcium\b)/iu, 'ca'],
  [/(?:血钠|血清钠|Na\+|Na⁺|\bSodium\b)/iu, 'na'],
  [/(?:血氨|血清氨|\bAmmonia\b|\bNH3\b)/iu, 'ammonia'],
  [/(?:C-?反应蛋白|超敏C-?反应蛋白|\bhs-?CRP\b|\bCRP\b)/iu, 'crp'],
  [/(?:Nu-?DESC\s*评分|Nu-?DESC|护理谵妄筛查量表)/iu, 'nudesc_score'],
  [/(?:昼夜颠倒|幻觉定向障碍发作|谵妄发作次数|发作次数)/iu, 'delirium_episodes']
];

const COMPARATORS = {
  '>=': '>=', '<=': '<=', '≥': '>=', '≤': '<=', '＞=': '>=', '＜=': '<=',
  '>': '>', '<': '<', '＞': '>', '＜': '<'
};

function stripLatex(raw) {
  return String(raw ?? '')
    .replace(/\$|\\\(|\\\)|\\\[|\\\]/gu, '')
    .replace(/\\(?:text|mathrm|textrm|mathit)\s*\{([^{}]*)\}/gu, '$1')
    .replace(/\\mu(?![a-z])/gu, 'µ')
    .replace(/[{}]/gu, '');
}

export function normalizeUnit(raw) {
  const unit = stripLatex(raw).replace(/[（）()]/g, '').replace(/\s+/g, '').trim();
  if (!unit) return null;
  return unit
    .replace(/^10\s*[\^*×]?\s*(2|3|4|5|6|7|8|9|12)\s*\/\s*L$/u, (_, power) => `10${SUPERSCRIPT[power]}/L`)
    .replace(/^[uμµ]mol\/L$/iu, 'µmol/L')
    .replace(/^mmol\/l$/iu, 'mmol/L')
    .replace(/^mg\/l$/iu, 'mg/L');
}

export function parseResultCell(cell) {
  const text = String(cell ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  if (/^\d+(?:\.\d+)?\s*[-~～至]\s*\d+(?:\.\d+)?$/u.test(text)) return null;
  if (/^(?:阴性|阳性|未查|未做|见报告|无)$/u.test(text)) return null;
  const matched = text.match(/^(>=|<=|≥|≤|＞=|＜=|>|<|＞|＜)?\s*(\d+(?:\.\d+)?)\s*(.*)$/u);
  if (!matched) return null;
  const comparator = COMPARATORS[matched[1]] || '=';
  const number = Number(matched[2]);
  if (!Number.isFinite(number)) return null;
  const rest = matched[3].trim();
  return {
    comparator,
    valueNum: number,
    valueRaw: `${comparator === '=' ? '' : comparator}${matched[2]}`,
    unitFromCell: rest ? normalizeUnit(rest) : null
  };
}

function validDate(text) {
  if (!text) return null;
  const raw = String(text).replaceAll('/', '-').replaceAll('.', '-');
  const matched = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/u);
  if (!matched) return null;
  const [, year, month, day] = matched;
  const date = new Date(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  if (date.getUTCMonth() + 1 !== Number(month) || date.getUTCDate() !== Number(day)) return null;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function findReportDate(text, fallback) {
  const labeled = text.match(/(?:报告|检查|检验|检测|采样|采集|出具)\s*日\s*期[：:\s]*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/u);
  const labeledDate = validDate(labeled?.[1]);
  if (labeledDate) return labeledDate;
  const head = text.split('\n').slice(0, 40).join('\n');
  for (const hit of head.matchAll(/\b(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})\b/gu)) {
    const date = validDate(hit[1]);
    if (date) return date;
  }
  return validDate(String(fallback ?? '').slice(0, 10));
}

const isTableLine = (line) => /^\s*\|/.test(line);
const isSeparatorRow = (line) => /^\s*\|?[\s:|-]+\|[\s:|-]*$/u.test(line) && line.includes('-');
const splitRow = (line) => line.trim().replace(/^\|/u, '').replace(/\|$/u, '').split('|').map((cell) => cell.trim());

const HEADER_COLUMNS = {
  metric: /项目|指标|名称|试验|检测项目|检查项目/u,
  value: /结果|数值|测定值|检测值/u,
  unit: /单位/u,
  date: /日期|时间/u
};

function columnIndexes(header) {
  const indexes = { metric: -1, value: -1, unit: -1, date: -1 };
  header.forEach((cell, index) => {
    for (const [key, pattern] of Object.entries(HEADER_COLUMNS)) {
      if (indexes[key] === -1 && pattern.test(cell)) indexes[key] = index;
    }
  });
  return indexes;
}

function extractFromTables(lines, reportDate) {
  const found = [];
  let block = [];
  const flush = () => {
    if (block.length) {
      const header = splitRow(block[0].line);
      const indexes = columnIndexes(header);
      const dataRows = block.slice(isSeparatorRow(block[1]?.line ?? '') ? 2 : 1);
      for (const row of dataRows) {
        const cells = splitRow(row.line);
        const metricIndex = indexes.metric >= 0 ? indexes.metric : 0;
        const valueIndex = indexes.value >= 0 ? indexes.value : 1;
        if (cells.length < 2) continue;
        const metricText = cells[metricIndex] ?? '';
        const alias = METRIC_ALIASES.find(([pattern]) => pattern.test(metricText));
        if (!alias || !alias[1]) continue;
        const parsed = parseResultCell(cells[valueIndex]);
        if (!parsed) continue;
        const unitCell = indexes.unit >= 0 ? cells[indexes.unit] : null;
        const dateCell = indexes.date >= 0 ? cells[indexes.date] : null;
        const occurredAt = validDate(dateCell) || reportDate;
        if (!occurredAt) continue;
        found.push({
          sourceLocator: `table:${row.number}`,
          confidence: 0.92,
          payload: {
            metricCode: alias[1],
            valueNum: parsed.valueNum,
            valueRaw: parsed.valueRaw,
            comparator: parsed.comparator,
            unitRaw: normalizeUnit(unitCell) || parsed.unitFromCell,
            occurredAt,
            sourceLocator: `table:${row.number}`,
            sourceText: row.line.trim()
          }
        });
      }
    }
    block = [];
  };
  for (const { line, number } of lines) {
    if (isTableLine(line)) block.push({ line, number });
    else flush();
  }
  flush();
  return found;
}

function extractFromCsv(raw, reportDate) {
  const rows = raw.split(/\r?\n/u).filter((line) => line.trim());
  if (rows.length < 2 || !rows[0].includes(',')) return [];
  const cells = (line) => line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/u).map((cell) => cell.trim().replace(/^"|"$/gu, '').replaceAll('""', '"'));
  const header = cells(rows[0]);
  const pick = (patterns) => header.findIndex((cell) => patterns.some((pattern) => pattern.test(cell)));
  const dateColumn = pick([/date|日期|时间/u]);
  const metricColumn = pick([/metric|指标|项目|名称/u]);
  const valueColumn = pick([/value|result|数值|结果/u]);
  const unitColumn = pick([/unit|单位/u]);
  if (metricColumn < 0 || valueColumn < 0) return [];
  const found = [];
  rows.slice(1).forEach((line, index) => {
    const row = cells(line);
    const metricText = row[metricColumn] ?? '';
    const alias = METRIC_ALIASES.find(([pattern]) => pattern.test(metricText));
    if (!alias) return;
    const parsed = parseResultCell(row[valueColumn]);
    if (!parsed) return;
    const occurredAt = validDate((dateColumn >= 0 ? row[dateColumn] : '')?.slice(0, 10)) || reportDate;
    if (!occurredAt) return;
    found.push({
      sourceLocator: `row:${index + 2}`,
      confidence: 0.92,
      payload: {
        metricCode: alias[1],
        valueNum: parsed.valueNum,
        valueRaw: parsed.valueRaw,
        comparator: parsed.comparator,
        unitRaw: normalizeUnit(unitColumn >= 0 ? row[unitColumn] : null) || parsed.unitFromCell,
        occurredAt,
        sourceLocator: `row:${index + 2}`,
        sourceText: line.trim()
      }
    });
  });
  return found;
}

function extractFromLines(lines, reportDate) {
  const found = [];
  for (const { line, number } of lines) {
    if (!line.trim() || isTableLine(line)) continue;
    const hit = METRIC_ALIASES
      .map(([pattern, metricCode]) => ({ matched: pattern.exec(line), metricCode }))
      .find((entry) => entry.matched && entry.metricCode);
    if (!hit) continue;
    const tail = line.slice(hit.matched.index + hit.matched[0].length);
    const value = tail.match(/^(?:\s*[|:：=]\s*|\s+)(?:(?:\b[A-Za-z]{1,6}\b)\s*)?(>=|<=|≥|≤|＞|＜|>|<)?\s*(\d+(?:\.\d+)?)(?:\s*([A-Za-z×μµ%][A-Za-z0-9×^\/.*⁰¹²³⁴⁵⁶⁷⁸⁹]*|分|次\/日))?/u);
    if (!value) continue;
    const comparator = COMPARATORS[value[1]] || '=';
    found.push({
      sourceLocator: `line:${number}`,
      confidence: 0.9,
      payload: {
        metricCode: hit.metricCode,
        valueNum: Number(value[2]),
        valueRaw: `${comparator === '=' ? '' : comparator}${value[2]}`,
        comparator,
        unitRaw: normalizeUnit(value[3]),
        occurredAt: reportDate,
        sourceLocator: `line:${number}`,
        sourceText: line.trim()
      }
    });
  }
  return found;
}

function dedupe(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${item.payload.metricCode}|${item.payload.occurredAt}|${item.payload.valueRaw}|${item.payload.unitRaw ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function extractObservationCandidates(source, reportedAt) {
  const raw = String(source ?? '');
  if (!raw.trim()) return [];
  const reportDate = findReportDate(raw, reportedAt);
  if (!reportDate) return [];
  const fromCsv = extractFromCsv(raw, reportDate);
  if (fromCsv.length) return fromCsv;
  const converted = htmlTablesToPipes(raw);
  const lines = converted.split(/\r?\n/u).map((line, index) => ({ line, number: index + 1 }));
  return dedupe([...extractFromTables(lines, reportDate), ...extractFromLines(lines, reportDate)]);
}
