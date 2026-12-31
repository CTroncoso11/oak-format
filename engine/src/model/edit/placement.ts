import { rotatedBounds } from '../../geometry-rotation.js';
import type { Box, Point } from '../model.js';

export interface Segment {
  a: Point;
  b: Point;
}

export interface Size {
  w: number;
  h: number;
}

export type Side = 'right' | 'bottom' | 'left' | 'top';

export interface Obstacles {
  boxes: readonly Box[];
  segments?: readonly Segment[];
}

const GRID = 8;
const STEP = 16;
const MARGIN = 16;
const GAP = 56;
const MAX_RINGS = 60;
const MAX_FAR = 40;

export const snap = (v: number): number => Math.round(v / GRID) * GRID;

export const overlaps = (a: Box, b: Box, margin = 0): boolean =>
  a.x < b.x + b.w + margin && b.x < a.x + a.w + margin && a.y < b.y + b.h + margin && b.y < a.y + a.h + margin;

const inside = (p: Point, b: Box): boolean => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

/** Liang–Barsky clip: true when any part of the segment lies inside the box. */
export function segmentHitsBox(s: Segment, b: Box): boolean {
  if (inside(s.a, b) || inside(s.b, b)) return true;
  const dx = s.b.x - s.a.x;
  const dy = s.b.y - s.a.y;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, s.a.x - b.x],
    [dx, b.x + b.w - s.a.x],
    [-dy, s.a.y - b.y],
    [dy, b.y + b.h - s.a.y],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  return true;
}

/** The upright box that one turned `degrees` around its centre takes on the page. */
export function turnedRoom(b: Box, degrees: number): Box {
  const { x, y, width, height } = rotatedBounds({ x: b.x, y: b.y, width: b.w, height: b.h }, degrees);
  return { x, y, w: width, h: height };
}

const grown = (b: Box, m: number): Box => ({ x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m });

export function isFree(b: Box, obstacles: Obstacles, margin = MARGIN): boolean {
  if (obstacles.boxes.some((o) => overlaps(b, o, margin))) return false;
  const area = grown(b, margin / 2);
  return !(obstacles.segments ?? []).some((s) => segmentHitsBox(s, area));
}

/** Top-left corner of the free box closest to `want` (rings of 16 units around it, snapped to the grid). */
export function freeSpot(want: Box, obstacles: Obstacles): Point {
  const x0 = snap(want.x);
  const y0 = snap(want.y);
  for (let r = 0; r <= MAX_RINGS; r++) {
    const ring: Point[] = [];
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) ring.push({ x: x0 + i * STEP, y: y0 + j * STEP });
    }
    ring.sort((a, b) => Math.hypot(a.x - x0, a.y - y0) - Math.hypot(b.x - x0, b.y - y0));
    const hit = ring.find((p) => isFree({ ...p, w: want.w, h: want.h }, obstacles));
    if (hit) return hit;
  }
  return { x: x0, y: y0 };
}

const horizontal = (side: Side): boolean => side === 'right' || side === 'left';

/** Top-left of a box of `size` placed `gap` away from `anchor` on `side`, centred on the anchor's other axis. */
export function sideOrigin(anchor: Box, size: Size, side: Side, gap = GAP): Point {
  const cx = anchor.x + anchor.w / 2 - size.w / 2;
  const cy = anchor.y + anchor.h / 2 - size.h / 2;
  switch (side) {
    case 'right':
      return { x: anchor.x + anchor.w + gap, y: cy };
    case 'left':
      return { x: anchor.x - gap - size.w, y: cy };
    case 'bottom':
      return { x: cx, y: anchor.y + anchor.h + gap };
    case 'top':
      return { x: cx, y: anchor.y - gap - size.h };
  }
}

/**
 * First free spot on one side of `anchor`: it moves away from the anchor in steps and, at each distance, slides along
 * the side (alternating both ways) up to the anchor's size.
 */
export function besideSpot(anchor: Box, size: Size, side: Side, obstacles: Obstacles, gap = GAP): { at: Point; cost: number } | undefined {
  const across = horizontal(side) ? Math.max(anchor.h, size.h) : Math.max(anchor.w, size.w);
  const slides = Math.ceil(across / STEP);
  for (let far = 0; far <= MAX_FAR; far++) {
    const base = sideOrigin(anchor, size, side, gap + far * STEP);
    for (let k = 0; k <= slides; k++) {
      for (const sign of k === 0 ? [1] : [1, -1]) {
        const off = sign * k * STEP;
        const p = horizontal(side) ? { x: snap(base.x), y: snap(base.y + off) } : { x: snap(base.x + off), y: snap(base.y) };
        if (isFree({ ...p, w: size.w, h: size.h }, obstacles)) return { at: p, cost: far * STEP + k * STEP };
      }
    }
  }
  return undefined;
}

export const middle = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/**
 * A centre beside `anchor` that the grid moved less than one step off the anchor's middle (across `side`) goes back onto
 * it, so the arrow leaves from the middle of the side; a spot slid along the side to stay free keeps its place.
 */
export function onAxis(anchor: Box, centre: Point, side: Side): Point {
  const mid = middle(anchor);
  if (horizontal(side)) return Math.abs(centre.y - mid.y) < STEP ? { x: centre.x, y: mid.y } : centre;
  return Math.abs(centre.x - mid.x) < STEP ? { x: mid.x, y: centre.y } : centre;
}

/**
 * Move that lands `made` (a node created on `side` of another one, at its real size) on `spot`, the box shown before it
 * existed: centred on the spot across the side, with the edge that faces its source on the spot's.
 */
export function landOn(spot: Box, made: Box, side: Side): Point {
  const want = middle(spot);
  const has = middle(made);
  switch (side) {
    case 'right':
      return { x: spot.x - made.x, y: want.y - has.y };
    case 'left':
      return { x: spot.x + spot.w - (made.x + made.w), y: want.y - has.y };
    case 'bottom':
      return { x: want.x - has.x, y: spot.y - made.y };
    case 'top':
      return { x: want.x - has.x, y: spot.y + spot.h - (made.y + made.h) };
  }
}

/** The cheapest free spot beside `anchor` over `sides` (earlier sides win ties); falls back to a ring search. */
export function nearSpot(anchor: Box, size: Size, sides: readonly Side[], obstacles: Obstacles): Point {
  let best: { at: Point; cost: number } | undefined;
  for (const side of sides) {
    const hit = besideSpot(anchor, size, side, obstacles);
    if (hit && (!best || hit.cost < best.cost)) best = hit;
  }
  return best?.at ?? freeSpot({ ...sideOrigin(anchor, size, sides[0] ?? 'right'), ...size }, obstacles);
}

export function unionBox(boxes: readonly Box[]): Box | undefined {
  if (boxes.length === 0) return undefined;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

/** Sides tried for a new node next to another one, in the diagram's reading direction first. */
export const sidesFor = (direction: unknown): Side[] => (direction === 'down' ? ['bottom', 'right', 'left', 'top'] : ['right', 'bottom', 'left', 'top']);
