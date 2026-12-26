import { COMP_LINE, NAME, NAME_LINE, SMALL, TAG_ROW, stateLook, type Activity, type StateMetrics } from '../../size/state.js';
import { tagWidth } from '../../size/tag.js';
import type { ShapeGeometry } from '../../model/kinds.js';
import type { StateNode } from '../../types.js';
import { bodyPaint, solidClass } from '../body-paint.js';
import { r, type Box } from '../geometry.js';
import { cornerInset } from '../geometry/paths.js';
import type { NodeLook } from '../paint.js';
import { esc, statusTag, text, type Anchor } from '../pen.js';
import { drawGeometry, geometryMarkup } from '../shape-geometry.js';
import { drawLabelLines } from '../shape-label.js';
import { drawFittedLabel } from '../text-fit.js';
import { SHAPE_TEXT, lineHeight, textLook } from '../text-style.js';

export function shapeClass(s: StateNode, base: string): string {
  if (s.status === 'prop') return `${base} n-prop`;
  if (s.status === 'risk') return `${base} n-risk`;
  return base;
}

const statusClass = (s: StateNode): string => (s.status === 'prop' || s.status === 'risk' ? `n-${s.status}` : '');

const SPECIAL_CLASS: Partial<Record<StateNode['kind'], string>> = { start: 'start', end: 'end-outer', fork: 'bar', join: 'bar', junction: 'oak-solid', terminate: 'oak-solid' };

export function statePaint(s: StateNode, geom?: ShapeGeometry): NodeLook {
  if (s.states.length > 0) return bodyPaint(s, shapeClass(s, 'sm-comp'));
  return bodyPaint(s, SPECIAL_CLASS[s.kind] ?? shapeClass(s, s.kind === 'history' ? 'sm-hist' : 'sm-state'), geom);
}

export function compartmentText(x: number, y: number, line: string, kw: Activity | undefined, anchor: Anchor, attrs: string): string {
  if (!kw || !line.startsWith(`${kw} /`)) return text(x, y, line, 't-sm sm-act', anchor, false, attrs);
  const a = anchor === 'start' ? '' : ` text-anchor="${anchor}"`;
  return `<text x="${r(x)}" y="${r(y)}" class="t-sm sm-act"${a}${attrs}><tspan class="sm-kw">${kw}</tspan>${esc(line.slice(kw.length))}</text>`;
}

function drawChoice(s: StateNode, m: StateMetrics, b: Box): string {
  const drawing = drawGeometry('diamond', b);
  const paint = statePaint(s);
  const markup = geometryMarkup(drawing, () => paint.body(['dec', statusClass(s)].filter(Boolean).join(' ')));
  const tl = textLook(s, SHAPE_TEXT.size);
  return markup + drawLabelLines(m.name, drawing.inner, tl, SHAPE_TEXT.size, 't-lbl', { lineH: lineHeight(SHAPE_TEXT.size * tl.k) });
}

export function drawState(s: StateNode, m: StateMetrics, b: Box): string {
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const paint = statePaint(s, m.geom);
  const tl = stateLook(s);
  const k = tl.k;
  switch (s.kind) {
    case 'choice':
      return drawChoice(s, m, b);
    case 'start':
      return geometryMarkup(drawGeometry('circle-solid', b), () => paint.body('start'));
    case 'end':
      return geometryMarkup(drawGeometry('circle-end', b), (role) => (role === 'body' ? paint.body('end-outer') : 'end-inner'));
    case 'history':
      return (
        `<ellipse class="${paint.body(shapeClass(s, 'sm-hist'))}" cx="${r(cx)}" cy="${r(cy)}" rx="${r(b.width / 2)}" ry="${r(b.height / 2)}" data-body/>` +
        text(cx, cy + 4.5, 'H', 'sm-hist-t', 'middle')
      );
    case 'fork':
    case 'join':
      return geometryMarkup(drawGeometry('bar', b), () => paint.body('bar'));
    case 'state': {
      const lines = m.compartments.flatMap((c) => c.lines.map((l, i) => ({ l, kw: i === 0 ? c.kw : undefined })));
      const rx = m.corner ?? 10;
      let out = geometryMarkup(drawGeometry('rounded', b, { rx }), () => paint.body(shapeClass(s, 'sm-state')));
      const head = m.name.length * NAME_LINE * k + (m.tag ? TAG_ROW : 0);
      const body = lines.length > 0 ? 10 + lines.length * COMP_LINE * k : 0;
      let y = tl.top(b.y + 10, b.y + b.height - 10, head + body, 'middle') + 11.5 * k;
      const name = tl.at(b.x + 12, b.x + b.width - 12, 'center');
      for (const l of m.name) {
        out += text(name.x, y, l, 'sm-name', name.anchor, false, tl.attr(NAME.size));
        y += NAME_LINE * k;
      }
      if (m.tag) {
        const tw = tagWidth(m.tag);
        const tagX = tl.align === 'left' ? b.x + 12 : tl.align === 'right' ? b.x + b.width - 12 - tw : cx - tw / 2;
        out += statusTag(m.tag, tagX, y - 9);
        y += TAG_ROW;
      }
      if (lines.length > 0) {
        const sep = y - 8;
        const inset = m.corner === undefined ? 0 : cornerInset(m.corner, sep - b.y);
        out += `<path class="sm-sep" d="M${r(b.x + inset)} ${r(sep)}H${r(b.x + b.width - inset)}"/>`;
        y = sep + 14;
        const comp = tl.at(b.x + 12, b.x + b.width - 12, 'left');
        for (const { l, kw } of lines) {
          out += compartmentText(comp.x, y, l, kw, comp.anchor, tl.attr(SMALL.size));
          y += COMP_LINE * k;
        }
      }
      return out;
    }
    default: {
      const fit = m.fit;
      const geom = m.geom;
      if (!fit || !geom) return '';
      const params = m.params ?? {};
      const figure: Box = { x: b.x + fit.figure.x, y: b.y + fit.figure.y, width: fit.figure.width, height: fit.figure.height };
      const drawing = drawGeometry(geom, figure, { params });
      const markup = geometryMarkup(drawing, (role) => {
        if (role === 'body') return paint.body(shapeClass(s, 'sm-state'));
        if (role === 'detail') return paint.body(['oak-detail', statusClass(s)].filter(Boolean).join(' '), 'stroke');
        if (role === 'solid') return solidClass(paint, drawing);
        return 'oak-shade';
      });
      const tl = textLook(s, SHAPE_TEXT.size);
      return markup + drawFittedLabel(fit, m.blocks ?? [], { x: b.x, y: b.y }, tl);
    }
  }
}
