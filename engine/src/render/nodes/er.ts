import type { ColumnKey } from '../../model/kinds.js';
import { BADGE_W, NOTE_H, PAD, PHYS, TITLE, erLook, rowHeight, type EntityMetrics } from '../../size/er.js';
import { showTag, tagWidth } from '../../size/tag.js';
import type { ErEntity, Status } from '../../types.js';
import { measure } from '../../text.js';
import { bodyPaint, solidClass } from '../body-paint.js';
import { r, type Box } from '../geometry.js';
import { headBandD, sliceD } from '../geometry/paths.js';
import { nodeLook, type NodeLook } from '../paint.js';
import { esc, statusTag, text } from '../pen.js';
import { drawGeometry, geometryMarkup, type ShapeRole } from '../shape-geometry.js';
import { drawFittedLabel } from '../text-fit.js';
import { SHAPE_TEXT, headFill, textLook } from '../text-style.js';

export type Tone = 'base' | 'prop' | 'risk';

export const KEY_LABEL: Record<ColumnKey, string> = { pk: 'PK', fk: 'FK', uk: 'UK' };

export const tone = (s: Status | undefined): Tone => (s === 'prop' || s === 'risk' ? s : 'base');

/** The fill of a table covers its head, which has its own text; the one of a figure of Chen, its whole body. */
export function entityPaint(e: ErEntity, m: EntityMetrics): NodeLook {
  if (!m.chen) return nodeLook(e, { ink: false, usual: headFill(e.status) });
  return e.fillTo === undefined ? nodeLook(e, { ink: false }) : bodyPaint(e, tone(e.status) === 'base' ? 'n' : `n-${e.status}`, m.chen.geom);
}

const TABLE_CORNER = 6;

function drawTable(e: ErEntity, m: EntityMetrics, b: Box): string {
  const { x, y } = b;
  const w = b.width;
  const h = b.height;
  const t = tone(e.status);
  const rx = r(m.corner ?? TABLE_CORNER);
  const paint = entityPaint(e, m);
  const tl = erLook(e);
  let out = `<rect class="er-card er-card-${t}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" data-body/>`;
  out += `<path class="${paint.body(`er-head er-head-${t}`, 'fill')}" d="${headBandD(b, m.head, TABLE_CORNER, m.corner)}"/>`;
  const titleW = measure(m.title, tl.measure(TITLE));
  const physW = m.phys ? 8 + measure(m.phys, tl.measure(PHYS)) : 0;
  const tagRoom = showTag(e.status) ? tagWidth(e.status) + 12 : 0;
  const left = x + PAD;
  const right = x + w - PAD - tagRoom;
  const markW = m.mark ? measure(m.mark, tl.measure(PHYS)) : 0;
  const block = tl.at(left, right - titleW - physW - (m.mark ? markW + 12 : 0), 'left').x;
  const line = TITLE.size * tl.k;
  const base = tl.top(y + 4, y + m.head - 4, line, 'middle') + line * 0.86;
  out += text(block, base, m.title, 'er-title', 'start', false, tl.attr(TITLE.size));
  if (m.phys) out += text(block + titleW + 8, base - 0.5, m.phys, `er-phys er-phys-${t}`, 'start', false, tl.attr(PHYS.size));
  if (m.mark) out += text(right - markW, base - 0.5, m.mark, `er-phys er-phys-${t} er-mark`, 'start', false, tl.attr(PHYS.size));
  if (showTag(e.status)) out += statusTag(e.status, x + w - PAD - tagWidth(e.status), y + 8.5);

  let cy = y + m.head + 4;
  const nameX = x + PAD + (m.keyed ? BADGE_W + 7 : 0);
  e.columns.forEach((c, i) => {
    const rh = rowHeight(c);
    if (i % 2 === 1) {
      const zebra = `class="er-zebra er-zebra-${t}"`;
      out += m.corner === undefined ? `<rect ${zebra} x="${x + 1}" y="${r(cy)}" width="${w - 2}" height="${rh}"/>` : `<path ${zebra} d="${sliceD(x + 1, y, w - 2, h, rx, cy - y, cy - y + rh)}"/>`;
    }
    const base = cy + 13;
    if (c.key) {
      out += `<rect class="er-key er-key-${c.key}" x="${x + PAD}" y="${r(cy + 3.5)}" width="${BADGE_W}" height="12" rx="2.5"/>`;
      out += text(x + PAD + BADGE_W / 2, base - 0.6, KEY_LABEL[c.key], `er-key-t er-key-t-${c.key}`, 'middle');
    }
    const muted = c.nullable && c.key !== 'pk';
    out += text(nameX, base, c.name, c.key === 'pk' ? 'er-col er-col-pk' : muted ? 'er-col er-col-null' : 'er-col');
    if (c.type || c.nullable) {
      const nullMark = c.nullable ? '<tspan class="er-null">?</tspan>' : '';
      out += `<text x="${r(x + m.typeX)}" y="${r(base)}" class="er-type">${esc(c.type ?? '')}${nullMark}</text>`;
    }
    if (c.note) out += text(nameX, base + NOTE_H, c.note, 'er-note');
    cy += rh;
  });
  out += `<rect class="${paint.body(`er-frame er-frame-${t}`, 'stroke')}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"${m.mark ? ' stroke-dasharray="6 4"' : ''}/>`;
  return out;
}

function drawChen(e: ErEntity, m: EntityMetrics, b: Box): string {
  const chen = m.chen;
  if (!chen) return '';
  const { fit, blocks, geom, params } = chen;
  const figure: Box = { x: b.x + fit.figure.x, y: b.y + fit.figure.y, width: fit.figure.width, height: fit.figure.height };
  const drawing = drawGeometry(geom, figure, { params });
  const paint = entityPaint(e, m);
  const statusCls = e.status === 'prop' ? 'n-prop' : e.status === 'risk' ? 'n-risk' : '';
  const base = statusCls || 'n';
  const cls = (role: ShapeRole): string => {
    if (role === 'body') return paint.body(base);
    if (role === 'detail') return paint.body(['oak-detail', statusCls].filter(Boolean).join(' '), 'stroke');
    if (role === 'solid') return solidClass(paint, drawing);
    return 'oak-shade';
  };
  const tl = textLook(e, SHAPE_TEXT.size);
  let out = geometryMarkup(drawing, cls);
  out += drawFittedLabel(fit, blocks, { x: b.x, y: b.y }, tl);
  if (showTag(e.status)) out += statusTag(e.status, b.x + b.width - 6 - tagWidth(e.status), b.y + 5);
  return out;
}

export const drawEntity = (e: ErEntity, m: EntityMetrics, b: Box): string => (m.chen ? drawChen(e, m, b) : drawTable(e, m, b));
