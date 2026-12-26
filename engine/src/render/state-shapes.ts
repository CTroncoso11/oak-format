import type { StateNode } from '../types.js';
import { r, text } from '../svg.js';
import type { Box } from './geometry.js';
import { NOTE_TEXT, measureNote, type NoteMetrics } from './sequence-shapes.js';
import { headBandD, rowsCorner } from './geometry/paths.js';
import { drawGeometry, geometryMarkup } from './shape-geometry.js';
import { drawLabelLines } from './shape-label.js';
import { textLook } from './text-style.js';
import { COMPOSITE_TITLE, COMP_LINE, SMALL, compartments, compositePadTop, stateLook } from '../size/state.js';

import { compartmentText, shapeClass, statePaint } from './nodes/state.js';
import { cornersField } from '../size/fit.js';

const NOTE_MAX = 170;
const RX = 12;

export function drawComposite(s: StateNode, b: Box): string {
  const band = compositePadTop(s) - 8;
  const { x, y, width: w, height: h } = b;
  const cls = shapeClass(s, 'sm-comp');
  const { body } = statePaint(s);
  const rx = r(rowsCorner(cornersField(s), RX, w, h));
  /** Its line goes under the outline: it must be the same one. */
  const under = s.line === undefined && s.weight === undefined && s.dash === undefined ? body(cls, 'fill') : body(cls);
  let out = `<rect class="${under}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="${rx}"/>`;
  out += `<path class="sm-band" d="${headBandD(b, band, RX, s.radius)}"/>`;
  out += `<path class="sm-sep" d="M${r(x)} ${r(y + band)}H${r(x + w)}"/>`;
  out += `<rect class="${body(`${cls} sm-outline`, 'stroke')}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" rx="${rx}"/>`;
  const tl = stateLook(s);
  const at = tl.at(x + 14, x + w - 14, 'left');
  out += text(at.x, y + 19, s.label ?? s.id, 't-zone sm-comp-t', at.anchor, false, tl.attr(COMPOSITE_TITLE.size));
  let ly = y + 33;
  for (const c of compartments(s)) {
    c.lines.forEach((l, i) => {
      out += compartmentText(at.x, ly, l, i === 0 ? c.kw : undefined, at.anchor, tl.attr(SMALL.size));
      ly += COMP_LINE * tl.k;
    });
  }
  return out;
}

export function noteMetrics(content: string): NoteMetrics {
  return measureNote(content, NOTE_MAX);
}

export function drawNote(content: string, b: Box): string {
  const lines = noteMetrics(content).lines;
  const drawing = drawGeometry('note', b);
  const markup = geometryMarkup(drawing, (role) => (role === 'body' ? 'note-box' : 'sq-fold'));
  return markup + drawLabelLines(lines, drawing.inner, textLook({}, NOTE_TEXT.size), NOTE_TEXT.size, 't-note', { align: 'left', lineH: 13 });
}
