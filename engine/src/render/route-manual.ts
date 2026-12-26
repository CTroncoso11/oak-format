import type { Box, Point, Size } from './geometry.js';
import type { RouteStyle, Side } from './route.js';

export const STUB = 18;
export const LABEL_GAP = 4;

export const NORMAL: Record<Side, Point> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };
export const horizontalSide = (s: Side): boolean => s === 'left' || s === 'right';
export const r1 = (v: number): number => Math.round(v * 10) / 10;

const step = (a: Point, b: Point): Point => ({ x: Math.sign(b.x - a.x), y: Math.sign(b.y - a.y) });
const reverses = (d: Point, e: Point): boolean => d.x * e.x + d.y * e.y < 0;

/**
 * Rounds the points, drops repeats and merges straight runs. With `keepTurnBacks`, a run that turns back keeps its far
 * point, so a via point is never merged away.
 */
export function clean(points: Point[], { keepTurnBacks = false }: { keepTurnBacks?: boolean } = {}): Point[] {
  const out: Point[] = [];
  for (const raw of points) {
    const p = { x: Math.round(raw.x), y: Math.round(raw.y) };
    const last = out[out.length - 1];
    if (last && last.x === p.x && last.y === p.y) continue;
    const prev = out[out.length - 2];
    const straight = last && prev && ((prev.x === last.x && last.x === p.x) || (prev.y === last.y && last.y === p.y));
    if (straight && !(keepTurnBacks && reverses(step(prev, last), step(last, p)))) out.pop();
    out.push(p);
  }
  return out;
}

interface Spot {
  at: Point;
  a: Point;
  b: Point;
}

function spotAlong(points: Point[], share: number): Spot {
  const total = points.slice(1).reduce((sum, b, i) => sum + Math.hypot(b.x - (points[i] as Point).x, b.y - (points[i] as Point).y), 0);
  let left = total * share;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Point;
    const b = points[i] as Point;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len >= left && len > 0) return { at: { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len }, a, b };
    left -= len;
  }
  const end = points[points.length - 1] as Point;
  return { at: end, a: (points[points.length - 2] ?? end) as Point, b: end };
}

export const pointAlong = (points: readonly Point[], share: number): Point => spotAlong([...points], share).at;

/** Closest point of segment a–b to `p`, its share `t` (0..1) along the segment, and the distance. */
export function closestOnSegment(a: Point, b: Point, p: Point): { at: Point; t: number; dist: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len));
  const at = { x: a.x + t * dx, y: a.y + t * dy };
  return { at, t, dist: Math.hypot(p.x - at.x, p.y - at.y) };
}

/** The sides of a line where a label goes, and what the line itself takes of each one along the label. */
interface LabelSides {
  /** At its left and its right, instead of over and under it. */
  vertical: boolean;
  before: number;
  after: number;
}

/** What a line takes at each side of `at` in a band as long as a label. */
function takenBeside(line: readonly Point[], at: Point, vertical: boolean, half: number): Omit<LabelSides, 'vertical'> {
  const [along, across] = vertical ? (['y', 'x'] as const) : (['x', 'y'] as const);
  const found = line.slice(1).flatMap((q, i) => {
    const p = line[i] as Point;
    const from = Math.max(at[along] - half, Math.min(p[along], q[along]));
    const to = Math.min(at[along] + half, Math.max(p[along], q[along]));
    if (from > to) return [];
    const span = q[along] - p[along];
    return (span === 0 ? [p[across], q[across]] : [from, to].map((v) => p[across] + ((q[across] - p[across]) * (v - p[along])) / span)).map((v) => v - at[across]);
  });
  return { before: Math.max(0, ...found.map((v) => -v)), after: Math.max(0, ...found) };
}

/**
 * The sides for a label of this size beside `at`, where the line runs from `a` to `b`. With `clearOf`, the route of the line, the label
 * keeps off all of it, at the sides where a slanted one takes less; without it, only off `at`.
 */
export function labelSides({ at, a, b }: Spot, size: Size, points: readonly Point[], clearOf?: RouteStyle): LabelSides {
  if (clearOf === undefined) return { vertical: Math.abs(b.x - a.x) < Math.abs(b.y - a.y), before: 0, after: 0 };
  const line = clearOf === 'curved' ? points : [a, b];
  const beside = takenBeside(line, at, true, size.height / 2);
  const over = takenBeside(line, at, false, size.width / 2);
  return beside.before + beside.after < over.before + over.after ? { vertical: true, ...beside } : { vertical: false, ...over };
}

/** Label beside the point at `share` of the line: above a horizontal run, right of a vertical one. `clearOf`: as in `labelSides`. */
export function labelBoxAt(points: Point[], share: number, size: Size, clearOf?: RouteStyle): Box {
  const spot = spotAlong(points, Math.min(1, Math.max(0, share)));
  const { at } = spot;
  const { vertical, before, after } = labelSides(spot, size, points, clearOf);
  const x = vertical ? at.x + LABEL_GAP + after : at.x - size.width / 2;
  const y = vertical ? at.y - size.height / 2 : at.y - size.height - LABEL_GAP - before;
  return { x: Math.round(x), y: Math.round(y), width: size.width, height: size.height };
}

const stub = (p: Point, side: Side): Point => ({ x: p.x + NORMAL[side].x * STUB, y: p.y + NORMAL[side].y * STUB });

function orthoThrough(start: Point, startSide: Side, via: Point[], end: Point, endSide: Side): Point[] {
  const entry = stub(end, endSide);
  const out: Point[] = [start, stub(start, startSide)];
  let dir = NORMAL[startSide];
  for (const b of [...via, entry]) {
    const a = out[out.length - 1] as Point;
    if (a.x !== b.x && a.y !== b.y) {
      const ahead = dir.x !== 0 ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
      const aside = dir.x !== 0 ? { x: a.x, y: b.y } : { x: b.x, y: a.y };
      const then = b === entry ? step(entry, end) : undefined;
      const bad = (c: Point): number => Number(reverses(dir, step(a, c))) + Number(then !== undefined && reverses(step(c, b), then));
      const corner = bad(aside) < bad(ahead) ? aside : ahead;
      out.push(corner);
      dir = step(corner, b);
    } else if (a.x !== b.x || a.y !== b.y) dir = step(a, b);
    out.push(b);
  }
  out.push(end);
  return clean(out, { keepTurnBacks: true });
}

const CURVE_SPAN_STEPS = 12;

/** Catmull-Rom through the knots, leaving and entering along the side normals, sampled into a dense polyline. */
function curveThrough(start: Point, startSide: Side, via: Point[], end: Point, endSide: Side): Point[] {
  const knots = [start, ...via, end];
  const dist = (p: Point, q: Point): number => Math.hypot(q.x - p.x, q.y - p.y);
  const tangents = knots.map((k, i): Point => {
    if (i === 0) {
      const d = dist(k, knots[1] as Point);
      return { x: NORMAL[startSide].x * d, y: NORMAL[startSide].y * d };
    }
    if (i === knots.length - 1) {
      const d = dist(knots[i - 1] as Point, k);
      return { x: -NORMAL[endSide].x * d, y: -NORMAL[endSide].y * d };
    }
    const prev = knots[i - 1] as Point;
    const next = knots[i + 1] as Point;
    return { x: (next.x - prev.x) / 2, y: (next.y - prev.y) / 2 };
  });
  const out: Point[] = [{ x: r1(start.x), y: r1(start.y) }];
  for (let i = 0; i < knots.length - 1; i++) {
    const p0 = knots[i] as Point;
    const p3 = knots[i + 1] as Point;
    const t0 = tangents[i] as Point;
    const t1 = tangents[i + 1] as Point;
    const c1 = { x: p0.x + t0.x / 3, y: p0.y + t0.y / 3 };
    const c2 = { x: p3.x - t1.x / 3, y: p3.y - t1.y / 3 };
    for (let s = 1; s <= CURVE_SPAN_STEPS; s++) {
      const u = s / CURVE_SPAN_STEPS;
      const v = 1 - u;
      const a = v * v * v;
      const b = 3 * v * v * u;
      const c = 3 * v * u * u;
      const d = u * u * u;
      out.push({ x: r1(a * p0.x + b * c1.x + c * c2.x + d * p3.x), y: r1(a * p0.y + b * c1.y + c * c2.y + d * p3.y) });
    }
  }
  return out;
}

/** Route through the user's via points: ortho links each point with at most one extra corner, no obstacle avoidance. */
export function manualPoints(route: RouteStyle, start: Point, startSide: Side, via: Point[], end: Point, endSide: Side): Point[] {
  if (route === 'straight') return clean([start, ...via, end], { keepTurnBacks: true });
  if (route === 'curved') return curveThrough(start, startSide, via, end, endSide);
  return orthoThrough(start, startSide, via, end, endSide);
}
