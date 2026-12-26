import type { GeometryParams } from '../../model/kinds.js';
import { r, type Box, type Point } from '../geometry.js';
import type { GeometryRecipe, Insets, PartDash, ShapePart, ShapeRole } from './types.js';

export const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
export const safe = (v: number): number => (Number.isFinite(v) ? v : 0);

export const MIN_SIZE = { w: 24, h: 24 } as const;
export const ELLIPSE_INSET = (1 - Math.SQRT1_2) / 2;

export interface Dims {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export function dims(box: Box): Dims {
  const x = safe(box.x);
  const y = safe(box.y);
  const w = Math.max(0, safe(box.width));
  const h = Math.max(0, safe(box.height));
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
}

export function numberParam(params: GeometryParams, key: string, fallback: number): number {
  const value = params[key];
  return typeof value === 'number' ? value : fallback;
}

/** The radius of the corners of a rectangle: the written one, or the `usual` one of its figure. */
export const cornerOf = (params: GeometryParams, usual: number, w: number, h: number): number => clamp(safe(numberParam(params, 'radius', usual)), 0, Math.min(w, h) / 2);

/** The roundest corners that leave inside the first and the last row of a figure with rows. */
export const ROWS_RADIUS = 24;

export const rowsCorner = (params: GeometryParams, usual: number, w: number, h: number): number => Math.min(cornerOf(params, usual, w, h), ROWS_RADIUS);

/** How far a round corner is from its side, at this distance from the other side. */
export const cornerInset = (rad: number, at: number): number => (at >= rad ? 0 : rad - Math.sqrt(rad ** 2 - (rad - Math.max(0, at)) ** 2));

const CORNER_AIR = 3;

/** What a mark leaves to the two sides of a corner this round to stay inside it: its `usual` room, or more. */
export const cornerRoom = (rad: number, usual: number): number => Math.max(usual, (1 - Math.SQRT1_2) * rad + CORNER_AIR);

/** The part of a rectangle of corners `rad` between two heights measured from its top. */
export function sliceD(x: number, y: number, w: number, h: number, rad: number, from: number, to: number): string {
  const inset = (at: number): number => cornerInset(rad, Math.min(at, h - at));
  const low = Math.min(to, h - rad);
  const high = Math.max(from, rad);
  const turn = (tx: number, ty: number): string => `A${r(rad)} ${r(rad)} 0 0 1 ${r(tx)} ${r(ty)}`;
  const up = [`M${r(x + inset(to))} ${r(y + to)}`, to > low && turn(x, y + low), low > high && `V${r(y + high)}`, from < rad && turn(x + inset(from), y + from)];
  const down = [`H${r(x + w - inset(from))}`, from < rad && turn(x + w, y + high), low > high && `V${r(y + low)}`, to > low && turn(x + w - inset(to), y + to)];
  return [...up, ...down, 'Z'].filter(Boolean).join('');
}

/** The band along the top of a table or of a composite, down to `at`: with its `usual` corners, or as round as `radius` says. */
export function headBandD({ x, y, width: w, height: h }: Box, at: number, usual: number, radius: number | undefined): string {
  if (radius !== undefined) return sliceD(x, y, w, h, rowsCorner({ radius }, usual, w, h), 0, at);
  return `M${r(x)} ${r(y + at)}V${r(y + usual)}Q${r(x)} ${r(y)} ${r(x + usual)} ${r(y)}H${r(x + w - usual)}Q${r(x + w)} ${r(y)} ${r(x + w)} ${r(y + usual)}V${r(y + at)}Z`;
}

export function circleInset(w: number, h: number): Insets {
  const side = Math.SQRT1_2 * Math.min(w, h);
  const ix = Math.max(0, (w - side) / 2);
  const iy = Math.max(0, (h - side) / 2);
  return [ix, iy, ix, iy];
}

/** Smallest value ≥ start whose measured amount reaches need, found by exponential search and bisection. */
export function minimalAxis(start: number, need: number, measure: (v: number) => number): { value: number; ok: boolean } {
  if (measure(start) >= need - 0.01) return { value: start, ok: true };
  let lo = start;
  let hi = Math.max(start * 2, start + Math.max(need, 8) * 2);
  let steps = 0;
  while (measure(hi) < need - 0.01 && steps < 20) {
    lo = hi;
    hi *= 2;
    steps++;
  }
  if (measure(hi) < need - 0.01) return { value: start, ok: false };
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (measure(mid) >= need - 0.01) hi = mid;
    else lo = mid;
  }
  return { value: hi, ok: true };
}

export function rectD(x: number, y: number, w: number, h: number, rx: number): string {
  const ww = Math.max(0, w);
  const hh = Math.max(0, h);
  const rad = clamp(safe(rx), 0, Math.min(ww, hh) / 2);
  if (rad <= 0) return `M${r(x)} ${r(y)}H${r(x + ww)}V${r(y + hh)}H${r(x)}Z`;
  return [
    `M${r(x + rad)} ${r(y)}`,
    `H${r(x + ww - rad)}`,
    `A${r(rad)} ${r(rad)} 0 0 1 ${r(x + ww)} ${r(y + rad)}`,
    `V${r(y + hh - rad)}`,
    `A${r(rad)} ${r(rad)} 0 0 1 ${r(x + ww - rad)} ${r(y + hh)}`,
    `H${r(x + rad)}`,
    `A${r(rad)} ${r(rad)} 0 0 1 ${r(x)} ${r(y + hh - rad)}`,
    `V${r(y + rad)}`,
    `A${r(rad)} ${r(rad)} 0 0 1 ${r(x + rad)} ${r(y)}`,
    'Z',
  ].join('');
}

export function ellipseD(cx: number, cy: number, rx: number, ry: number): string {
  const a = Math.max(0, safe(rx));
  const b = Math.max(0, safe(ry));
  return `M${r(cx - a)} ${r(cy)}A${r(a)} ${r(b)} 0 1 1 ${r(cx + a)} ${r(cy)}A${r(a)} ${r(b)} 0 1 1 ${r(cx - a)} ${r(cy)}Z`;
}

export function documentD(x: number, y: number, w: number, h: number, dy = 0.2 * h): string {
  return [
    `M${r(x)} ${r(y)}`,
    `H${r(x + w)}`,
    `V${r(y + h - dy / 2)}`,
    `Q${r(x + 0.75 * w)} ${r(y + h - 1.4 * dy)} ${r(x + 0.5 * w)} ${r(y + h - dy / 2)}`,
    `Q${r(x + 0.25 * w)} ${r(y + h + 0.4 * dy)} ${r(x)} ${r(y + h - dy / 2)}`,
    'Z',
  ].join('');
}

export function polygonD(points: readonly Point[]): string {
  if (points.length === 0) return '';
  const [first, ...rest] = points;
  if (!first) return '';
  return `M${r(first.x)} ${r(first.y)}${rest.map((p) => `L${r(p.x)} ${r(p.y)}`).join('')}Z`;
}

export function rectPart(x: number, y: number, w: number, h: number, rx: number, role: ShapeRole, dash?: PartDash): ShapePart {
  return { tag: 'rect', x, y, w, h, rx, role, ...(dash ? { dash } : {}) };
}

export function ellipsePart(cx: number, cy: number, rx: number, ry: number, role: ShapeRole, dash?: PartDash): ShapePart {
  return { tag: 'ellipse', cx, cy, rx, ry, role, ...(dash ? { dash } : {}) };
}

export function pathPart(d: string, role: ShapeRole, dash?: PartDash): ShapePart {
  return { tag: 'path', d, role, ...(dash ? { dash } : {}) };
}

export function glyphPart(
  x: number,
  y: number,
  size: number,
  text: string,
  opts: { bold?: boolean; role?: 'detail' | 'solid' } = {},
): ShapePart {
  return { tag: 'glyph', x, y, size, text, role: opts.role ?? 'detail', ...(opts.bold ? { bold: true } : {}) };
}

export function insetBox(b: Box, left: number, top: number, right: number, bottom: number): Box {
  const w = Math.max(0, safe(b.width));
  const h = Math.max(0, safe(b.height));
  const l = clamp(safe(left), 0, w);
  const t = clamp(safe(top), 0, h);
  const rr = clamp(safe(right), 0, w);
  const bb = clamp(safe(bottom), 0, h);
  return { x: b.x + l, y: b.y + t, width: Math.max(0, w - l - rr), height: Math.max(0, h - t - bb) };
}

export function placeholderRecipe(): GeometryRecipe {
  return {
    build({ box }) {
      const w = Math.max(0, safe(box.width));
      const h = Math.max(0, safe(box.height));
      const outline = rectD(box.x, box.y, w, h, 0);
      return {
        parts: [rectPart(box.x, box.y, w, h, 0, 'body')],
        body: 0,
        outline,
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  };
}
