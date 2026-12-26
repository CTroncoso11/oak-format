import { text } from '../svg.js';
import { measure } from '../text.js';
import { CHART_TEXT, isPale, labelBox, seriesClass, seriesGroup, part, type LabelPlacer } from './chart-common.js';
import { box, clamp, fmtValue, rect, valueAt, type Frame } from './chart-frame.js';
import type { Box } from './geometry.js';

export const BAR_GAP = 3;

/** A bar or segment, selectable as `series.si.values.i`; `boxes` collects it for the series outline. */
export function point(si: number, i: number, cls: string, b: Box, boxes: Box[], rx?: number): string {
  boxes.push(b);
  return part(`series.${si}.values.${i}`, b, rect(cls, b.x, b.y, b.width, b.height, rx));
}

export function drawBars(f: Frame, yOf: (v: number) => number, xs: number[], band: number, placer: LabelPlacer): string {
  const { spec } = f;
  const n = spec.series.length;
  const group = band * (n > 1 ? 0.78 : 0.56);
  const barW = Math.max(1, Math.min(56, (group - (n - 1) * BAR_GAP) / n));
  const groupW = n * barW + (n - 1) * BAR_GAP;
  const y0 = yOf(clamp(f.domain, 0));
  let bars = '';
  let labels = '';
  spec.series.forEach((s, si) => {
    const cls = `ch-bar ${seriesClass(s, si)}`;
    let g = '';
    const boxes: Box[] = [];
    xs.forEach((cx, i) => {
      const v = valueAt(s, i);
      if (v === undefined) return;
      const x = cx - groupW / 2 + si * (barW + BAR_GAP);
      const y = yOf(clamp(f.domain, v));
      g += point(si, i, cls, box(x, Math.min(y, y0), barW, Math.abs(y0 - y)), boxes);
      /* A query fills the pairs without rows with zeros: too many to write. */
      if (!spec.showValues || (v === 0 && spec.data && n > 1)) return;
      const label = fmtValue(spec, f.fmt, v);
      const yb = v >= 0 ? y - 5 : y + 13;
      const lx = x + barW / 2;
      if (placer.tryPlace(labelBox(lx, yb, label, CHART_TEXT.val, 'middle'))) {
        labels += text(lx, yb, label, 'ch-val', 'middle');
        return;
      }
      const inside = v >= 0 ? y + 13 : y - 5;
      const fits = Math.abs(y0 - y) >= 18 && measure(label, CHART_TEXT.val) <= barW - 4;
      if (fits && placer.tryPlace(labelBox(lx, inside, label, CHART_TEXT.val, 'middle'))) {
        labels += text(lx, inside, label, isPale(s) ? 'ch-val ch-val-dark' : 'ch-val ch-val-in', 'middle');
      }
    });
    bars += seriesGroup(si, boxes, g);
  });
  return bars + labels;
}
