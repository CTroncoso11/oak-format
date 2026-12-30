import type { EdgeMarker, EdgeWeight } from '../specs/style.js';
import type { Point } from './geometry.js';
import { markerGlyph, type Glyph } from './markers.js';
import { WEIGHT_WIDTH, headScale, isWide, kindHeadPx, weightPx } from './paint.js';

/* A line wider than the tip of its head would hide it, and a wide border would hide the head: the line stops before. */

export interface LineEnd {
  /** What the whole end moves away from its box, to clear the border. */
  back: number;
  /** What the line stops short of the tip of its head. */
  under: number;
}

export type HeadName = EdgeMarker | 'kind-solid' | 'kind-open';

/** How far from the tip a head is as wide as the line and its round end, in widths of the line. */
const UNDER: Partial<Record<HeadName, number>> = {
  'kind-solid': 1.35,
  'kind-open': 1.1,
  arrow: 1.2,
  open: 1.1,
  triangle: 1.2,
  'triangle-filled': 1.2,
  diamond: 1.2,
  'diamond-filled': 1.2,
  'cf-one': 0.5,
  'cf-zero-one': 0.5,
  'cf-many': 0.5,
  'cf-zero-many': 0.5,
};

/** The most of a head that its line leaves free: a head smaller than its line would be apart from it. */
const HEAD_SHARE = 0.7;

export function headLength(head: HeadName, weight: EdgeWeight | undefined, width: number, headSize: number): number {
  if (head === 'kind-solid' || head === 'kind-open') return kindHeadPx(head === 'kind-solid' ? 'solid' : 'open', width, headSize);
  return (markerGlyph(head)?.w ?? 0) * headScale(weight, headSize);
}

/** What a line stops short of the tip of its head. With a `headSize` a thin line stops too, so the tip stays sharp. */
export function underHead(head: HeadName | undefined, weight: EdgeWeight | undefined, headSize?: number): number {
  const widths = (head && UNDER[head]) ?? 0;
  if (head === undefined || widths === 0) return 0;
  if (headSize === undefined) return isWide(weight) ? widths * weight : 0;
  if (!isWide(weight) && widths < 1) return 0;
  const width = weightPx(weight ?? 'normal', WEIGHT_WIDTH);
  return Math.min(widths * width, HEAD_SHARE * headLength(head, weight, width, headSize));
}

export interface Shortened {
  points: Point[];
  /** What the line really stops short of each tip: the head is drawn that far ahead. */
  start: number;
  end: number;
}

/** The ends that are drawn around the tip of the line, and what each one goes past it. */
const AROUND_TIP: Partial<Record<HeadName, number>> = { circle: 5.2, 'circle-filled': 4.5, cross: 4.5, slash: 4.5 };
/** What a line gives up so that the box at its end does not cover half of its mark. */
export const wholeEnd = (head: HeadName | undefined, scale: number): number => ((head && AROUND_TIP[head]) ?? 0) * scale;

const toward = (from: Point, to: Point, by: number, length: number): Point => ({ x: from.x + ((to.x - from.x) * by) / length, y: from.y + ((to.y - from.y) * by) / length });

/** The line without its ends. It keeps part of its first and last stretch, which give the heads their direction. */
export function shortenLine(points: Point[], start: LineEnd, end: LineEnd): Shortened {
  if (points.length < 2 || start.back + start.under + end.back + end.under === 0) return { points, start: 0, end: 0 };
  const most = points.length === 2 ? 0.45 : 0.8;
  const out = [...points];
  const cut = (at: number, next: number, { back, under }: LineEnd): number => {
    const from = points[at];
    const to = points[next];
    const length = from && to ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
    if (!from || !to || length === 0) return 0;
    const by = Math.min(back + under, length * most);
    out[at] = toward(from, to, by, length);
    return Math.round(Math.max(0, by - back) * 10) / 10;
  };
  const last = points.length - 1;
  return { start: cut(0, 1, start), end: cut(last, last - 1, end), points: out };
}

/** The glyph drawn `px` ahead of the end of its line, or behind when it is negative. */
export const aheadGlyph = (glyph: Glyph, px: number, scale: number): Glyph => (px === 0 ? glyph : { ...glyph, refX: (glyph.refX ?? glyph.w) - px / scale });
