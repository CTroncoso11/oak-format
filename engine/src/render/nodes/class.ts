import { LINE, NAME, PAD, STEREO, classLook, type BoxKind, type ClassMetrics, type Member, type Visibility } from '../../size/class.js';
import { showTag, tagWidth } from '../../size/tag.js';
import type { ClassItem } from '../../types.js';
import { bodyPaint, solidClass } from '../body-paint.js';
import { r, type Box } from '../geometry.js';
import { cornerInset, sliceD } from '../geometry/paths.js';
import { nodeLook, type NodeLook } from '../paint.js';
import { esc, statusTag } from '../pen.js';
import { drawGeometry, geometryMarkup, type ShapeRole } from '../shape-geometry.js';
import { drawLabelLines } from '../shape-label.js';
import { drawFittedLabel } from '../text-fit.js';
import { SHAPE_TEXT, headFill, lineHeight, textLook } from '../text-style.js';

export const VIS_CLASS: Record<Visibility, string> = { '+': 'pub', '-': 'priv', '#': 'prot', '~': 'pkg' };
export function boxClass(c: ClassItem, kind: BoxKind): string {
  if (c.status === 'prop' || c.status === 'risk') return c.status;
  return kind;
}

/** The fill of a class covers its head, which has its own text; the one of a figure with a label, its whole body. */
export function classPaint(c: ClassItem, m: ClassMetrics): NodeLook {
  if (!m.label) return nodeLook(c, { ink: false, usual: headFill(c.status) });
  return c.fillTo === undefined ? nodeLook(c, { ink: false }) : bodyPaint(c, c.status === 'prop' || c.status === 'risk' ? `n-${c.status}` : 'n', m.label.geom);
}

function drawMembers(list: Member[], x: number, top: number, indent: number): string {
  return list
    .map((m, i) => {
      const y = top + 5 + 11 + i * LINE;
      const vis = m.vis ? `<text x="${r(x)}" y="${r(y)}" class="cls-vis cls-vis-${VIS_CLASS[m.vis]}">${esc(m.vis)}</text>` : '';
      const cls = `cls-mem${m.isStatic ? ' cls-static' : ''}${m.isAbstract ? ' cls-abstract' : ''}`;
      const rest = m.rest ? `<tspan class="cls-mem-type">${esc(m.rest)}</tspan>` : '';
      return `${vis}<text x="${r(x + indent)}" y="${r(y)}" class="${cls}" xml:space="preserve">${esc(m.name)}${rest}</text>`;
    })
    .join('');
}

function drawLabelClass(c: ClassItem, m: ClassMetrics, b: Box): string {
  const label = m.label;
  if (!label) return '';
  const { fit, blocks, geom, params } = label;
  const figure: Box = { x: b.x + fit.figure.x, y: b.y + fit.figure.y, width: fit.figure.width, height: fit.figure.height };
  const drawing = drawGeometry(geom, figure, { params });
  const paint = classPaint(c, m);
  const statusCls = c.status === 'prop' ? 'n-prop' : c.status === 'risk' ? 'n-risk' : '';
  const base = statusCls || 'n';
  const cls = (role: ShapeRole): string => {
    if (role === 'body') return paint.body(base);
    if (role === 'detail') return paint.body(['oak-detail', statusCls].filter(Boolean).join(' '), 'stroke');
    if (role === 'solid') return solidClass(paint, drawing);
    return 'oak-shade';
  };
  let out = geometryMarkup(drawing, cls);
  const tl = textLook(c, SHAPE_TEXT.size);
  out += drawFittedLabel(fit, blocks, { x: b.x, y: b.y }, tl);
  if (showTag(c.status)) out += statusTag(c.status, b.x + b.width - 6 - tagWidth(c.status), b.y + 5);
  return out;
}

function drawClassBox(c: ClassItem, m: ClassMetrics, b: Box): string {
  const { x, y } = b;
  const w = b.width;
  const h = b.height;
  const lk = boxClass(c, m.kind);
  const tl = classLook(c);
  const k = tl.k;
  const paint = classPaint(c, m);
  const rx = m.corner ?? 0;
  const headCls = paint.body(`cls-head cls-head-${lk}`, 'fill');
  // A template that says where the title goes has a whole box for its parts.
  if (c.drawnParts?.title) {
    const box = `x="${x}" y="${y}" width="${w}" height="${h}" rx="${r(rx)}"`;
    return `<rect class="cls-card cls-card-${lk}" ${box} data-body/><rect class="${headCls}" ${box}/><rect class="${paint.body(`cls-frame cls-frame-${lk}`, 'stroke')}" ${box}/>`;
  }
  let out = `<rect class="cls-card cls-card-${lk}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r(rx)}" data-body/>`;
  out += rx === 0 ? `<rect class="${headCls}" x="${x}" y="${y}" width="${w}" height="${m.head}"/>` : `<path class="${headCls}" d="${sliceD(x, y, w, h, rx, 0, m.head)}"/>`;
  const stereoH = m.stereoLines.length * lineHeight(STEREO.size * k);
  const titleH = m.titleLines.length * lineHeight(NAME.size * k);
  let ty = tl.top(y + 8, y + m.head - 7, stereoH + titleH, 'top');
  if (m.stereoLines.length > 0) {
    out += drawLabelLines(m.stereoLines, { x: x + PAD, y: ty, width: w - PAD * 2, height: stereoH }, tl, STEREO.size, `cls-stereo cls-stereo-${lk}`, {
      lineH: lineHeight(STEREO.size * k),
      valign: 'top',
    });
    ty += stereoH;
  }
  const italic = m.kind === 'abstract' ? ' cls-italic' : '';
  const underline = m.object ? ' cls-static' : '';
  out += drawLabelLines(m.titleLines, { x: x + PAD, y: ty, width: w - PAD * 2, height: titleH }, tl, NAME.size, `cls-name cls-name-${lk}${italic}${underline}`, {
    lineH: lineHeight(NAME.size * k),
    valign: 'top',
  });
  if (showTag(c.status)) out += statusTag(c.status, x + w - 8 - tagWidth(c.status), y + 6);
  const sep = (at: number): string => {
    const inset = r(cornerInset(rx, y + h - at));
    return `<path class="cls-sep cls-sep-${lk}" d="M${x + inset} ${at}H${x + w - inset}"/>`;
  };
  let cy = y + m.head;
  out += sep(cy);
  out += drawMembers(m.attrs, x + PAD, cy, m.indent);
  cy += m.attrH;
  if (!m.object) {
    out += sep(cy);
    out += drawMembers(m.meths, x + PAD, cy, m.indent);
  }
  out += `<rect class="${paint.body(`cls-frame cls-frame-${lk}`, 'stroke')}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r(rx)}"/>`;
  return out;
}

export function drawClass(c: ClassItem, m: ClassMetrics, b: Box): string {
  return m.label ? drawLabelClass(c, m, b) : drawClassBox(c, m, b);
}
