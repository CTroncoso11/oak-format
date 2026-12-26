import { EDGE_MARKERS, type EdgeMarker } from '../model/kinds.js';
import { headOutline, idNumber } from './paint.js';

/** End glyph drawn pointing right (+x) with its tip at (w, h/2), i.e. where the line meets the box. */
export interface Glyph {
  w: number;
  h: number;
  body: string;
  refX?: number;
}

export type MarkerPaint = 'solid' | 'hollow' | 'line' | 'ring';

export type MarkerPart =
  | { tag: 'path'; d: string; paint?: MarkerPaint }
  | { tag: 'circle'; cx: number; cy: number; r: number; paint?: MarkerPaint }
  | { tag: 'ring'; cx: number; cy: number; r: number; paint?: MarkerPaint };

export interface MarkerSvg {
  paint: MarkerPaint;
  parts: readonly MarkerPart[];
}

export interface MarkerPlacement {
  x: number;
  y: number;
  direction?: 1 | -1;
  scale?: number;
}

type GlyphPoint = readonly [number, number];
interface GlyphSubpath {
  points: readonly GlyphPoint[];
  closed?: boolean;
}
type GlyphPrimitive =
  | { tag: 'path'; subpaths: readonly GlyphSubpath[]; paint?: MarkerPaint }
  | { tag: 'circle'; cx: number; cy: number; r: number; paint?: MarkerPaint }
  | { tag: 'ring'; cx: number; cy: number; r: number; paint?: MarkerPaint };

interface GlyphDefinition {
  w: number;
  h: number;
  refX?: number;
  paint: MarkerPaint;
  primitives: readonly GlyphPrimitive[];
}

const polygon = (...points: GlyphPoint[]): GlyphPrimitive => ({
  tag: 'path',
  subpaths: [{ points, closed: true }],
});

const strokes = (...subpaths: GlyphPoint[][]): GlyphPrimitive => ({
  tag: 'path',
  subpaths: subpaths.map((points) => ({ points })),
});

const dot = (cx: number, cy: number, r: number): GlyphPrimitive => ({ tag: 'circle', cx, cy, r });
const ring = (cx: number, cy: number, r: number): GlyphPrimitive => ({ tag: 'ring', cx, cy, r });

const TRIANGLE = polygon([0, 0.6], [14, 7], [0, 13.4]);
const DIAMOND = polygon([0, 5.5], [10, 0.6], [20, 5.5], [10, 10.4]);
const CIRCLE = dot(6, 6, 4.5);
const BAR = (x: number): GlyphPoint[][] => [[[x, 2], [x, 12]]];
const FOOT = (x: number, tip: number): GlyphPoint[][] => [
  [[x, 7], [tip, 1.5]],
  [[x, 7], [tip, 12.5]],
  [[x, 7], [tip, 7]],
];

const GLYPH_DEFS: Readonly<Record<Exclude<EdgeMarker, 'none'>, GlyphDefinition>> = {
  arrow: { w: 12, h: 12, paint: 'solid', primitives: [polygon([0, 0.5], [12, 6], [0, 11.5], [3, 6])] },
  open: { w: 11, h: 12, paint: 'line', primitives: [strokes([[1, 1], [11, 6], [1, 11]])] },
  triangle: { w: 14, h: 14, paint: 'hollow', primitives: [TRIANGLE] },
  'triangle-filled': { w: 14, h: 14, paint: 'solid', primitives: [TRIANGLE] },
  diamond: { w: 20, h: 11, paint: 'hollow', primitives: [DIAMOND] },
  'diamond-filled': { w: 20, h: 11, paint: 'solid', primitives: [DIAMOND] },
  circle: { w: 12, h: 12, refX: 6, paint: 'hollow', primitives: [CIRCLE] },
  'circle-filled': { w: 12, h: 12, refX: 6, paint: 'solid', primitives: [CIRCLE] },
  cross: { w: 12, h: 12, refX: 6, paint: 'line', primitives: [strokes([[2, 2], [10, 10]], [[10, 2], [2, 10]])] },
  slash: { w: 12, h: 12, refX: 6, paint: 'line', primitives: [strokes([[2, 10], [10, 2]])] },
  'cf-one': { w: 18, h: 14, refX: 18, paint: 'line', primitives: [strokes(...BAR(13), ...BAR(9))] },
  'cf-zero-one': { w: 18, h: 14, refX: 18, paint: 'line', primitives: [strokes(...BAR(13)), ring(5.5, 7, 3.4)] },
  'cf-many': { w: 18, h: 14, refX: 18, paint: 'line', primitives: [strokes(...FOOT(7, 18)), strokes(...BAR(4))] },
  'cf-zero-many': { w: 22, h: 14, refX: 22, paint: 'line', primitives: [strokes(...FOOT(11, 22)), ring(5.5, 7, 3.4)] },
};

const PAINT_CLASS: Readonly<Record<MarkerPaint, string>> = {
  solid: 'oak-mk-solid',
  hollow: 'oak-mk-hollow',
  line: 'oak-mk-line',
  ring: 'oak-mk-ring',
};

const fmt = (v: number): string => String(Math.round(v * 1000) / 1000);

function subpathData(subpath: GlyphSubpath, map: (point: GlyphPoint) => GlyphPoint): string {
  const [first, ...rest] = subpath.points.map(map);
  if (!first) return '';
  return `M${fmt(first[0])} ${fmt(first[1])}${rest.map((p) => `L${fmt(p[0])} ${fmt(p[1])}`).join('')}${subpath.closed ? 'Z' : ''}`;
}

const pathData = (subpaths: readonly GlyphSubpath[], map: (point: GlyphPoint) => GlyphPoint): string =>
  subpaths.map((subpath) => subpathData(subpath, map)).join('');

function primitivePart(
  primitive: GlyphPrimitive,
  defaultPaint: MarkerPaint,
  map: (point: GlyphPoint) => GlyphPoint,
  radiusScale: number,
): MarkerPart {
  const paint = primitive.paint ?? (primitive.tag === 'ring' ? 'ring' : defaultPaint);
  const paintField = paint === defaultPaint ? {} : { paint };
  if (primitive.tag === 'path') {
    return { tag: 'path', d: pathData(primitive.subpaths, map), ...paintField };
  }
  const [cx, cy] = map([primitive.cx, primitive.cy]);
  return { tag: primitive.tag, cx, cy, r: primitive.r * radiusScale, ...paintField };
}

function partMarkup(part: MarkerPart, defaultPaint: MarkerPaint): string {
  const cls = PAINT_CLASS[part.paint ?? defaultPaint];
  if (part.tag === 'path') return `<path class="${cls}" d="${part.d}"/>`;
  return `<circle class="${cls}" cx="${part.cx}" cy="${part.cy}" r="${part.r}"/>`;
}

const identity = (point: GlyphPoint): GlyphPoint => point;

function bodyOf(def: GlyphDefinition): string {
  return def.primitives.map((p) => partMarkup(primitivePart(p, def.paint, identity, 1), def.paint)).join('');
}

const GLYPHS = {} as Record<Exclude<EdgeMarker, 'none'>, Glyph>;
for (const marker of EDGE_MARKERS) {
  if (marker === 'none') continue;
  const def = GLYPH_DEFS[marker];
  GLYPHS[marker] = { w: def.w, h: def.h, body: bodyOf(def), ...(def.refX !== undefined ? { refX: def.refX } : {}) };
}

export function markerGlyph(marker: EdgeMarker): Glyph | undefined {
  return marker === 'none' ? undefined : GLYPHS[marker];
}

export function markerSvg(marker: EdgeMarker | undefined, at: MarkerPlacement): MarkerSvg | undefined {
  if (!marker || marker === 'none') return undefined;
  const def = GLYPH_DEFS[marker];
  const direction = at.direction ?? 1;
  const scale = at.scale ?? 1;
  const tx = (gx: number): number => at.x + direction * (gx - def.w) * scale;
  const ty = (gy: number): number => at.y + (gy - def.h / 2) * scale;
  const map = (point: GlyphPoint): GlyphPoint => [tx(point[0]), ty(point[1])];
  return {
    paint: def.paint,
    parts: def.primitives.map((p) => primitivePart(p, def.paint, map, scale)),
  };
}

export const markerId = (marker: EdgeMarker, prefix = 'oak-mk'): string => `${prefix}-${marker}`;

/** The part of an id that tells a head with its own size from one that is as big because its line is wide. */
export const sizeMark = (headSize: number): string => (headSize === 1 ? '' : `-h${idNumber(headSize)}`);

/** The width of the outline of the `oak-mk-…` classes, in er.css. */
export const MARKER_OUTLINE = 1.3;
const outlined = (body: string, headSize: number): string => (headSize === 1 ? body : body.replaceAll(' class="oak-mk-', ` style="stroke-width:${headOutline(MARKER_OUTLINE, headSize)}" class="oak-mk-`));

/** Named by what it draws: several drawings can share a page, and a repeated id shows the first one's marker in all of them. */
export const drawnMarkerId = (prefix: string, marker: EdgeMarker, color: string | undefined, scale: number, ahead: number, headSize = 1): string =>
  `${prefix}-${marker}-${(color ?? 'base').replace(/[^\w-]/g, '')}${scale === 1 ? '' : `-${idNumber(scale)}`}${ahead === 0 ? '' : `-u${idNumber(ahead)}`}${sizeMark(headSize)}`;

/** `scale`: how much bigger than its glyph it is drawn; `headSize`: the part of it that the connection asks for its ends. */
export function markerDef(id: string, glyph: Glyph, cls: string, style?: string, scale = 1, headSize = 1): string {
  const styleAttr = style ? ` style="${style}"` : '';
  return (
    `<marker id="${id}" class="${cls}"${styleAttr} viewBox="0 0 ${glyph.w} ${glyph.h}" refX="${glyph.refX ?? glyph.w}" refY="${glyph.h / 2}" ` +
    `markerWidth="${fmt(glyph.w * scale)}" markerHeight="${fmt(glyph.h * scale)}" markerUnits="userSpaceOnUse" orient="auto-start-reverse" overflow="visible">${outlined(glyph.body, headSize)}</marker>`
  );
}

export function markerDefs(markers: Iterable<EdgeMarker>, cls: string, prefix = 'oak-mk', style?: string, scale = 1, headSize = 1): string {
  const seen = new Set<EdgeMarker>();
  let out = '';
  for (const marker of markers) {
    if (seen.has(marker)) continue;
    seen.add(marker);
    const glyph = markerGlyph(marker);
    if (!glyph) continue;
    out += markerDef(markerId(marker, prefix), glyph, cls, style, scale, headSize);
  }
  return out ? `<defs>${out}</defs>` : '';
}
