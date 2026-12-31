import type { ChartMatrix, ChartSpec } from '../types.js';
import { r, text } from '../svg.js';
import { measure } from '../text.js';
import { maxOf, minOf } from './extremes.js';
import { CHART_TEXT, baseline, drawCategories, ellipsize, formatNumber, decimalsOf, part, saidOf, withUnit } from './chart-common.js';
import { WIDTH, box, categoriesFor, padOf, rect, type ChartBox, type Drawing, type HeldSpec } from './chart-frame.js';

/** One hue, from light to dark: the opacity of each level. */
export const LEVELS = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1];
/** The middle of the scale that a narrow legend names. */
const MIDDLE = 3;
/** The text that reads on each level: the one before the last is a middle tone in both themes, and the print one is dark sooner. */
export const VALUE_CLASS = ['ch-val-dark', 'ch-val-dark', 'ch-val-dark', 'ch-val-dark', 'ch-val-dark ch-on-gray', 'ch-on-heat ch-on-gray', 'ch-val-in'];
const ROW = 34;
const SCALE_H = 28;

export const heatMatrix = (spec: ChartSpec): ChartMatrix =>
  spec.matrix ?? {
    x: spec.categories,
    y: spec.series.map((s) => s.name),
    values: spec.series.map((s) => spec.categories.map((_, i) => s.values[i] ?? null)),
  };

export function heatLevel(v: number, min: number, max: number): number {
  const share = max > min ? (v - min) / (max - min) : 1;
  return Math.min(LEVELS.length - 1, Math.max(0, Math.floor(share * LEVELS.length)));
}

const cell = (level: number, x: number, y: number, w: number, h: number): string =>
  rect('ch-heat', x, y, w, h).replace('/>', ` fill-opacity="${LEVELS[level] ?? 1}"/>`);

export function drawHeatmap(spec: HeldSpec, size?: ChartBox): Drawing {
  const m = heatMatrix(spec);
  const pad = padOf(size);
  const cols = Math.max(1, m.x.length);
  const rows = Math.max(1, m.y.length);
  const known = m.values.flat().filter((v): v is number => v !== null);
  const reach = [...known, ...(spec.hold?.y ?? [])];
  const max = spec.data?.max ?? spec.yMax ?? maxOf(reach, 0);
  const min = spec.yMin ?? minOf(reach, 0);
  const said = saidOf(spec);
  const decimals = Math.min(2, maxOf(known.map((v) => decimalsOf(said(v))), 0));
  const fmt = (v: number): string => formatNumber(said(v), Math.min(decimals, decimalsOf(said(v))));
  const names = m.y.map((n) => ellipsize(n, size ? size.width * 0.25 : 180, CHART_TEXT.cat));
  const left = pad + maxOf(names.map((n) => measure(n, CHART_TEXT.cat)), 0) + 8;
  const width = size ? size.width : Math.max(WIDTH, left + cols * 22 + pad);
  const wide = (width - left - pad) / cols;
  const cats = categoriesFor(m.x, wide, size);
  const scale = spec.legend ? SCALE_H : 0;
  const height = size ? size.height : pad * 2 + rows * ROW + cats.height + scale;
  const top = pad + (spec.unit ? 14 : 0);
  const tall = Math.max(2, (height - top - pad - cats.height - scale) / rows);
  const gap = Math.min(1.5, wide / 8, tall / 8);

  let body = spec.unit ? text(pad, pad + 9, spec.unit, 'ch-unit', 'start') : '';
  const every = Math.max(1, Math.ceil(12 / tall));
  m.y.forEach((_, row) => {
    const y = top + tall * row;
    if (row % every === 0) body += text(left - 8, baseline(y + tall / 2, CHART_TEXT.cat), names[row] ?? '', 'ch-cat', 'end');
    m.x.forEach((_x, col) => {
      const v = m.values[row]?.[col] ?? null;
      const x = left + wide * col;
      const area = box(x + gap / 2, y + gap / 2, wide - gap, tall - gap);
      const level = v === null ? 0 : heatLevel(v, min, max);
      let inner = v === null ? rect('ch-heat-none', area.x, area.y, area.width, area.height) : cell(level, area.x, area.y, area.width, area.height);
      if (v !== null && spec.showValues) {
        const label = fmt(v);
        if (measure(label, CHART_TEXT.val) <= area.width - 3 && area.height >= 11) {
          inner += text(x + wide / 2, baseline(y + tall / 2, CHART_TEXT.val), label, `ch-val ${VALUE_CLASS[level] ?? 'ch-val-in'}`, 'middle');
        }
      }
      body += spec.matrix ? inner : part(`series.${row}.values.${col}`, area, inner);
    });
  });
  const bottom = top + tall * rows;
  body += drawCategories(cats, m.x.map((_, i) => left + wide * (i + 0.5)), bottom);

  if (spec.legend) {
    const step = Math.min(44, (width - left - pad) / LEVELS.length);
    const y = bottom + cats.height + 2;
    LEVELS.forEach((_, level) => {
      body += cell(level, left + step * level, y, step - 1, 8);
    });
    const mark = (i: number): string => {
      const value = min + ((max - min) * i) / LEVELS.length;
      return formatNumber(value, Math.min(1, decimalsOf(Math.round(value * 10) / 10)));
    };
    const marks = step >= measure(mark(LEVELS.length), CHART_TEXT.tick) + 4 ? LEVELS.map((_, i) => i) : [0, MIDDLE];
    for (const i of [...marks, LEVELS.length]) {
      const label = mark(i);
      body += text(r(left + step * i), y + 19, i === LEVELS.length ? withUnit(label, spec.unit) : label, 'ch-tick', 'middle');
    }
  }
  return { width, height, body };
}
