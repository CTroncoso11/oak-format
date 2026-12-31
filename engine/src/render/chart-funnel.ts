import { r, text } from '../svg.js';
import { measure } from '../text.js';
import { chartTexts } from '../i18n/chart.js';
import { maxOf } from './extremes.js';
import { CHART_TEXT, baseline, colorClass, ellipsize, formatNumber, part, saidOf, valueFormatter, withUnit } from './chart-common.js';
import { WIDTH, box, padOf, type ChartBox, type Drawing, type HeldSpec } from './chart-frame.js';
import { drawLang } from './lang.js';

const ROW = 62;
const GAP = 6;

const percent = (part_: number, whole: number): string => `${formatNumber(whole > 0 ? Math.round((part_ / whole) * 100) : 0, 0)} %`;

/** One stage per category with its number, its share of the first one and what is lost on the way. */
export function drawFunnel(spec: HeldSpec, size?: ChartBox): Drawing {
  const texts = chartTexts(drawLang());
  const values = spec.categories.map((_, i) => Math.max(0, spec.series[0]?.values[i] ?? 0));
  const n = Math.max(1, values.length);
  const pad = padOf(size);
  const width = size ? size.width : WIDTH;
  const height = size ? size.height : pad * 2 + n * ROW;
  const row = (height - pad * 2) / n;
  const tall = Math.max(4, row - Math.min(GAP, row / 6));
  const shares = values.map((v) => texts.ofFirst(percent(v, values[0] ?? 0)));
  const widest = maxOf([...spec.categories.map((c) => measure(c, CHART_TEXT.name)), ...shares.map((s) => measure(s, CHART_TEXT.tick))], 60);
  const labelW = Math.min(size ? width * 0.3 : 180, widest + 8);
  const sideW = size ? Math.min(width * 0.32, 130) : 200;
  const room = Math.max(20, width - pad * 2 - labelW - sideW);
  const cx = pad + labelW + room / 2;
  const largest = maxOf([...values, ...(spec.hold?.y ?? [])], 0);
  const wide = (v: number): number => (largest > 0 ? Math.max(2, (v / largest) * room) : 2);
  const fmt = valueFormatter(spec.series, spec);
  const said = values.map(saidOf(spec));
  const twoLines = row >= 30;

  let body = '';
  values.forEach((v, i) => {
    const y = pad + row * i;
    const mid = y + tall / 2;
    const top = wide(v);
    const next = values[i + 1];
    const low = next === undefined ? top : top + (wide(next) - top) * 0.82;
    const shape = `M${r(cx - top / 2)} ${r(y)}H${r(cx + top / 2)}L${r(cx + low / 2)} ${r(y + tall)}H${r(cx - low / 2)}Z`;
    const name = ellipsize(spec.categories[i] ?? '', labelW - 4, CHART_TEXT.name);
    const share = shares[i] ?? '';
    let label = text(pad, baseline(twoLines ? mid - 7 : mid, CHART_TEXT.name), name, 'ch-name', 'start');
    if (twoLines) label += text(pad, baseline(mid + 8, CHART_TEXT.tick), ellipsize(share, labelW - 4, CHART_TEXT.tick), 'ch-tick', 'start');
    body += part(`categories.${i}`, box(pad, y, labelW, tall), label);
    body += part(`series.0.values.${i}`, box(cx - top / 2, y, top, tall), `<path class="ch-funnel ${colorClass(0)}" d="${shape}"/>`);
    if (!spec.showValues) return;
    const number = withUnit(fmt(v), spec.unit);
    const inside = measure(number, CHART_TEXT.val) <= Math.min(top, low) - 8 && tall >= 13;
    const yb = baseline(mid, CHART_TEXT.val);
    body += inside ? text(cx, yb, number, 'ch-val ch-val-in', 'middle') : text(cx + Math.max(top, low) / 2 + 5, yb, number, 'ch-val', 'start');
    const before = said[i - 1];
    if (before === undefined) return;
    const diff = before - (said[i] ?? 0);
    const amount = formatNumber(Math.abs(diff), Number.isInteger(diff) ? 0 : 1);
    const loss = (diff >= 0 ? texts.lost : texts.gained)(amount, percent(Math.abs(diff), before));
    const short = `${diff >= 0 ? '−' : '+'}${amount} (${percent(Math.abs(diff), before)})`;
    const fits = measure(loss, CHART_TEXT.tick) <= sideW - 4;
    body += text(width - pad, baseline(y - (row - tall) / 2 + (twoLines ? 6 : tall / 2), CHART_TEXT.tick), fits ? loss : short, 'ch-tick', 'end');
  });
  return { width, height, body };
}
