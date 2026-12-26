import { fallbackEntry } from '../model/catalog.js';
import { C4_GEOMETRIES } from '../model/kinds.js';
import { attributeOf, elementsIn, hasClass, readMarkup, type MarkupElement } from '../motion/markup.js';
import type { Box } from '../render/geometry.js';
import { cornerOf, rowsCorner } from '../render/geometry/paths.js';
import { drawGeometry } from '../render/shape-geometry.js';
import { drawTableShape } from '../render/table-shape.js';
import { FRAMES, drawnIn, rectOf } from './parts.js';

/* How round the corners of a box can be. */

/** A radius bigger than any figure, so what is drawn with it is the limit. */
const RADIUS = Number.MAX_VALUE;
/** Only a figure with rows has one of these. */
const ROW_MARKS: readonly string[] = [...FRAMES, 'sm-sep'];

/** How high the rows of a drawn table are: a line goes between each two. */
function rowHeights(group: MarkupElement, { y, height }: Box): number[] {
  const lines = [...drawnIn(group)].filter((el) => hasClass(el, 'sh-grid') && attributeOf(el, 'y1') === attributeOf(el, 'y2')).map((el) => Number(attributeOf(el, 'y1')));
  return [...lines, y + height].map((bottom, i) => bottom - (lines[i - 1] ?? y));
}

function tableCorner(group: MarkupElement, kind: string, box: Box): number {
  const heights = rowHeights(group, box);
  const header = [...drawnIn(group)].some((el) => hasClass(el, 'sh-band'));
  const drawn = readMarkup(drawTableShape({ kind, header, rows: heights.map(() => ['']), rowHeights: heights, radius: RADIUS }, box));
  const outline = [...elementsIn(drawn)].find((el) => hasClass(el, 'sh-body'));
  return Number((outline && attributeOf(outline, 'rx')) ?? 0);
}

/** The roundest corner that the still drawing gives to a figure with this outline. */
export function roundestCorner(group: MarkupElement, outline: MarkupElement): number {
  const box = rectOf(outline);
  const kind = attributeOf(group, 'data-kind');
  if (kind === 'table' || kind === 'list') return tableCorner(group, kind, box);
  const geometry = kind === undefined ? C4_GEOMETRIES.find((name) => hasClass(outline, name)) : fallbackEntry('free', kind).geometry;
  const body = geometry && drawGeometry(geometry, box, { rx: RADIUS }).parts.find(({ role }) => role === 'body');
  if (body?.tag === 'rect') return body.rx;
  const limit = [...drawnIn(group)].some((el) => ROW_MARKS.some((name) => hasClass(el, name))) ? rowsCorner : cornerOf;
  return limit({ radius: RADIUS }, 0, box.width, box.height);
}
