import type { Trace } from '../model/data/types.js';
import { spansOf, type TraceSpan } from '../model/data/trace.js';
import { r, svgDoc, text } from '../svg.js';
import { measure, type TextStyle } from '../text.js';
import { baseline, ellipsize } from './chart-common.js';
import { shortNumber } from './heat-paint.js';

export interface TraceTexts {
  total: string;
  limit: string;
  over: string;
  within: string;
  missing: string;
}

const PAD = 12;
const GAP = 8;
const ROW_H = 22;
const TOTAL_H = 24;
const CAPTION_H = 16;
const MISSING_H = 15;
const HEADER_H = 24;
const TRACE_GAP = 14;
const MIN_WIDTH = 320;
const MS_W = 54;
const MARK = 9;
const BAR_H = 10;
const CRIT_H = 14;
const TOTAL_BAR_H = 12;
const LABEL_STYLE: TextStyle = { size: 11.5 };
const TITLE_STYLE: TextStyle = { size: 13, weight: 600 };
const LIMIT_STYLE: TextStyle = { size: 9, weight: 700 };
const TOTAL_STYLE: TextStyle = { size: 11.5, weight: 600 };
const SMALL_STYLE: TextStyle = { size: 9.5 };

const msText = (value: number): string => `${shortNumber(value)} ms`;

const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value));

function barRect(x: number, y: number, w: number, h: number, cls: string, opacity?: number): string {
  const fade = opacity === undefined ? '' : ` fill-opacity="${opacity}"`;
  return `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(Math.max(0, w))}" height="${r(h)}" rx="2"${fade}/>`;
}

function callLabel(titles: (id: string) => string, from: string, to: string): string {
  const a = titles(from);
  const b = titles(to);
  return `${a || from} → ${b || to}`;
}

function geometry(width: number, msW: number): { nameW: number; trackX: number; trackW: number; msX: number } {
  const nameW = Math.min(220, Math.max(96, width * 0.34));
  const trackX = PAD + nameW + GAP;
  const msX = width - PAD;
  const trackW = Math.max(40, width - PAD * 2 - nameW - msW - GAP * 2);
  return { nameW, trackX, trackW, msX };
}

interface BarScale {
  trackX: number;
  trackW: number;
  domain: number;
}

const xAt = (scale: BarScale, value: number): number => scale.trackX + (clamp(value, 0, scale.domain) / scale.domain) * scale.trackW;

function barOf(scale: BarScale, startMs: number, ms: number): { x: number; w: number } {
  const right = scale.trackX + scale.trackW;
  const x = clamp(xAt(scale, startMs), scale.trackX, right - 1);
  const end = Math.max(x + 1, xAt(scale, startMs + ms));
  return { x, w: Math.min(Math.max(1, end - x), right - x) };
}

function drawCall(span: TraceSpan, y: number, g: ReturnType<typeof geometry>, scale: BarScale, label: string): string {
  const maxIndent = Math.max(0, g.nameW - 50);
  const indent = Math.min(span.depth * 12, maxIndent);
  const yc = y + ROW_H / 2;
  const markX = PAD + indent + 4;
  const nameX = PAD + indent + MARK;
  const available = Math.max(18, g.nameW - indent - MARK - 2);
  const name = ellipsize(label, available, LABEL_STYLE);
  const yb = baseline(yc, LABEL_STYLE);
  let out = '';
  if (span.decides) {
    out += `<path class="g-ms" d="M${r(markX)} ${r(yc - 3.5)}L${r(markX + 3.5)} ${r(yc)}L${r(markX)} ${r(yc + 3.5)}L${r(markX - 3.5)} ${r(yc)}Z"/>`;
  }
  out += text(nameX, yb, name, 't-lbl');
  out += text(g.msX, yb, msText(span.ms), span.decides ? 't-sm t-ink' : 't-sm', 'end');

  const b = barOf(scale, span.startMs, span.ms);
  if (span.decides) {
    const h = CRIT_H;
    const by = yc - h / 2;
    out += barRect(b.x - 2, by - 2, b.w + 4, h + 4, 'g-crit');
    out += barRect(b.x, by, b.w, h, 'ch-bar ch-c0');
  } else {
    const h = BAR_H;
    out += barRect(b.x, yc - h / 2, b.w, h, 'ch-bar ch-c0', 0.45);
  }
  return `<g data-depth="${span.depth}"${span.decides ? ' data-decides="true"' : ''}>${out}</g>`;
}

function drawTrace(trace: Trace, top: number, width: number, titles: (id: string) => string, latency: (from: string, to: string) => number | undefined, texts: TraceTexts): { svg: string; height: number } {
  const { spans, totalMs, over, missing } = spansOf(trace, latency);
  const msW = Math.max(MS_W, ...[totalMs, ...spans.map((span) => span.ms)].map((ms) => measure(msText(ms), TOTAL_STYLE)));
  const g = geometry(width, msW);
  const limitMs = trace.limitMs !== undefined && Number.isFinite(trace.limitMs) ? trace.limitMs : undefined;
  const domain = Math.max(totalMs, limitMs ?? 0);
  const scale: BarScale = { trackX: g.trackX, trackW: g.trackW, domain: domain > 0 ? domain : 1 };
  let body = '';
  const titleY = top + 14;
  const limitLabel = limitMs === undefined ? '' : `${texts.limit}: ${msText(limitMs)}`;
  const limitTextW = limitLabel ? measure(limitLabel, LIMIT_STYLE) + 8 : 0;
  const titleRoom = Math.max(30, width - PAD * 2 - limitTextW);
  body += text(PAD, titleY, ellipsize(trace.title, titleRoom, TITLE_STYLE), 't-title');
  if (limitLabel) body += text(width - PAD, titleY, limitLabel, 't-today', 'end');

  const rowsTop = top + HEADER_H + 2;
  const rowsBottom = rowsTop + spans.length * ROW_H;
  const totalTop = rowsBottom;
  const totalYc = totalTop + TOTAL_H / 2;
  const captionBaseline = totalTop + TOTAL_H + 11;
  const missingBaseline = captionBaseline + MISSING_H;
  const bottom = totalTop + TOTAL_H + CAPTION_H + (missing.length > 0 ? MISSING_H : 0);

  spans.forEach((span, i) => {
    body += drawCall(span, rowsTop + i * ROW_H, g, scale, callLabel(titles, span.from, span.to));
  });

  body += `<path class="ch-grid" d="M${r(PAD)} ${r(totalTop)}H${r(width - PAD)}"/>`;
  const totalClass = over ? 'ch-bar ch-risk' : 'ch-bar ch-c0';
  const totalBar = barOf(scale, 0, totalMs);
  body += text(PAD, baseline(totalYc, LABEL_STYLE), ellipsize(texts.total, g.nameW, TOTAL_STYLE), 't-lbl', 'start', true);
  body += text(g.msX, baseline(totalYc, LABEL_STYLE), msText(totalMs), 't-lbl', 'end', true);
  body += barRect(totalBar.x, totalYc - TOTAL_BAR_H / 2, totalBar.w, TOTAL_BAR_H, totalClass);

  if (limitMs !== undefined) {
    const lx = xAt(scale, limitMs);
    body += `<path class="g-today" d="M${r(lx)} ${r(rowsTop - 2)}V${r(totalTop + TOTAL_H)}"/>`;
  }

  const verdict = limitMs === undefined ? '' : ` · ${over ? texts.over : texts.within}`;
  const caption = ellipsize(`${texts.total}: ${msText(totalMs)}${verdict}`, width - PAD * 2, SMALL_STYLE);
  body += text(PAD, captionBaseline, caption, 't-sm');

  if (missing.length > 0) {
    const pairs = missing.map((m) => callLabel(titles, m.from, m.to)).join(', ');
    const line = ellipsize(`${texts.missing}: ${pairs}`, width - PAD * 2, SMALL_STYLE);
    body += text(PAD, missingBaseline, line, 't-sm');
  }
  return { svg: body, height: bottom - top };
}

export function drawTraces(
  traces: readonly Trace[],
  titles: (id: string) => string,
  latency: (from: string, to: string) => number | undefined,
  width: number,
  texts: TraceTexts,
): { svg: string; height: number } {
  const w = Number.isFinite(width) ? Math.max(MIN_WIDTH, width) : MIN_WIDTH;
  let y = PAD;
  let body = '';
  traces.forEach((trace, i) => {
    if (i > 0) y += TRACE_GAP;
    const drawn = drawTrace(trace, y, w, titles, latency, texts);
    body += drawn.svg;
    y += drawn.height;
  });
  const height = Math.round(y + PAD);
  return { svg: svgDoc(w, height, body, { kind: 'trace' }), height };
}
