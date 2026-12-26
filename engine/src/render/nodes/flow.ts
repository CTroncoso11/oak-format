import type { GeometryParams, ShapeGeometry } from '../../model/kinds.js';
import { flowLook, type FlowMetrics } from '../../size/flow.js';
import { showTag, tagWidth } from '../../size/tag.js';
import type { FlowNode } from '../../types.js';
import { bodyPaint, solidClass } from '../body-paint.js';
import type { Box } from '../geometry.js';
import type { NodeLook } from '../paint.js';
import { esc, statusTag, type IconPen } from '../pen.js';
import { drawGeometry, geometryMarkup, type ShapeRole } from '../shape-geometry.js';
import { drawFittedLabel } from '../text-fit.js';
import { TEXT_PAD } from '../text-style.js';

function shapeClass(n: FlowNode, base: 'act' | 'dec'): string {
  if (n.status === 'prop') return 'n-prop';
  if (n.status === 'risk') return 'n-risk';
  return base;
}

const SPECIAL_CLASS: Partial<Record<FlowNode['kind'], string>> = { start: 'start', end: 'end-outer', fork: 'bar' };

export const flowPaint = (n: FlowNode, geom: ShapeGeometry): NodeLook => bodyPaint(n, SPECIAL_CLASS[n.kind] ?? shapeClass(n, 'act'), geom);

function shapeMarkup(n: FlowNode, box: Box, geom: ShapeGeometry, params: GeometryParams): { markup: string; inner: Box } {
  const drawing = drawGeometry(geom, box, { params });
  const paint = flowPaint(n, geom);
  const { body } = paint;
  const status = n.status === 'prop' || n.status === 'risk' ? `n-${n.status}` : '';
  const base = geom === 'diamond' ? 'dec' : 'act';
  const cls = (role: ShapeRole): string => {
    if (role === 'body') {
      if (geom === 'annotation') return 'ann-hit oak-ann-hit';
      if (n.kind === 'end') return body('end-outer');
      if (n.kind === 'start') return body('start');
      return body(shapeClass(n, base));
    }
    if (role === 'detail') return body(['oak-detail', status].filter(Boolean).join(' '), 'stroke');
    if (role === 'solid') {
      if (n.kind === 'start') return body('start');
      if (n.kind === 'end') return 'end-inner';
      if (n.kind === 'fork') return body('bar');
      return solidClass(paint, drawing);
    }
    return 'oak-shade';
  };
  return { markup: geometryMarkup(drawing, cls), inner: drawing.inner };
}

export function drawFlowNode(n: FlowNode, m: FlowMetrics, b: Box, icons: IconPen, brand: boolean): string {
  const tl = flowLook(n);
  const { fit, blocks, geom, params } = m;
  const figure: Box = { x: b.x + fit.figure.x, y: b.y + fit.figure.y, width: fit.figure.width, height: fit.figure.height };
  const { markup, inner } = shapeMarkup(n, figure, geom, params);
  if (n.kind === 'fork') return markup;
  const title = fit.truncated && n.label ? `<title>${esc(n.label)}</title>` : '';
  if (n.kind === 'action') {
    let out = markup;
    if (n.icon) {
      const ix = inner.x + TEXT_PAD.x;
      const iy = fit.textBox.y + b.y + Math.max(0, (fit.textBox.height - 16) / 2);
      out += icons.draw(n.icon, ix, iy, 16, 'ic', brand);
    }
    out += drawFittedLabel(fit, blocks, { x: b.x, y: b.y }, tl);
    if (showTag(n.status)) {
      const tw = tagWidth(n.status);
      const left = inner.x + TEXT_PAD.x;
      const right = inner.x + inner.width - TEXT_PAD.x - tw;
      const tagX = tl.align === 'left' ? left : tl.align === 'right' ? right : (left + right) / 2;
      out += statusTag(n.status, tagX, inner.y + TEXT_PAD.y);
    }
    return title + out;
  }
  const layout = n.kind === 'annotation' ? { align: 'left' as const, valign: 'middle' as const } : undefined;
  return title + markup + drawFittedLabel(fit, blocks, { x: b.x, y: b.y }, tl, layout);
}
