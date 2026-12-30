import type { Box, Point } from '../render/geometry.js';

/*
 * The measures of the linter. All of it is pure: no DOM, no rounding, and lengths in the unit of what it is given.
 * A `Region` is a set of rings with the even-odd rule, so a hole is one more ring.
 */

export type Ring = readonly Point[];
export type Region = readonly Ring[];
export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** The numeric tolerance of a coordinate of this size. It is not the visual one, which each rule says. */
export const epsilonOf = (magnitude: number): number => Math.max(1e-7, 32 * Number.EPSILON * Math.max(1, Math.abs(magnitude)));
export const EPS = 1e-7;

export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
export const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;
export const norm = (a: Point): number => Math.hypot(a.x, a.y);
export const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
export const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const unit = (a: Point): Point => {
  const length = norm(a);
  return length === 0 ? { x: 0, y: 0 } : { x: a.x / length, y: a.y / length };
};

export const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
export const apply = (m: Matrix, p: Point): Point => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });
export const determinant = (m: Matrix): number => m[0] * m[3] - m[1] * m[2];
/** The two singular values of the linear part, the big one first. */
export function stretch(m: Matrix): [number, number] {
  const [a, b, c, d] = m;
  const s = (a * a + b * b + c * c + d * d) / 2;
  const root = Math.sqrt(Math.max(0, s * s - determinant(m) ** 2));
  return [Math.sqrt(s + root), Math.sqrt(Math.max(0, s - root))];
}

const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
export const numbersIn = (text: string): number[] => (text.match(NUMBER) ?? []).map(Number);

/** The matrix of a `transform` attribute. */
export function matrixOf(transform: string | undefined): Matrix {
  let out = IDENTITY;
  for (const [, name = '', written = ''] of (transform ?? '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const [a = 0, b, c, d = 0, e = 0, f = 0] = numbersIn(written);
    if (name === 'translate') out = times(out, [1, 0, 0, 1, a, b ?? 0]);
    else if (name === 'scale') out = times(out, [a, 0, 0, b ?? a, 0, 0]);
    else if (name === 'matrix') out = times(out, [a, b ?? 0, c ?? 0, d, e, f]);
    else if (name === 'skewX') out = times(out, [1, 0, Math.tan((a * Math.PI) / 180), 1, 0, 0]);
    else if (name === 'skewY') out = times(out, [1, Math.tan((a * Math.PI) / 180), 0, 1, 0, 0]);
    else if (name === 'rotate') {
      const [cos, sin] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
      const [x, y] = [b ?? 0, c ?? 0];
      out = times(out, [cos, sin, -sin, cos, x - x * cos + y * sin, y - x * sin - y * cos]);
    }
  }
  return out;
}

/* ---------- Boxes ---------- */

export const right = (b: Box): number => b.x + b.width;
export const bottom = (b: Box): number => b.y + b.height;
export const middle = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
export const ringOfBox = (b: Box): Ring => [
  { x: b.x, y: b.y },
  { x: right(b), y: b.y },
  { x: right(b), y: bottom(b) },
  { x: b.x, y: bottom(b) },
];
export const regionOfBox = (b: Box): Region => [ringOfBox(b)];

/** The box of the points; missing when there are none. A plain loop: a big drawing has more points than a call takes arguments. */
export function boxOf(points: Iterable<Point>): Box | undefined {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return x0 > x1 ? undefined : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
export const boxOfRegion = (region: Region): Box | undefined => boxOf(region.flat());
export function unionOf(boxes: Iterable<Box>): Box | undefined {
  const corners: Point[] = [];
  for (const b of boxes) corners.push({ x: b.x, y: b.y }, { x: right(b), y: bottom(b) });
  return boxOf(corners);
}
export const touching = (a: Box, b: Box, room = 0): boolean => a.x <= right(b) + room && right(a) >= b.x - room && a.y <= bottom(b) + room && bottom(a) >= b.y - room;
export const grownBox = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, width: b.width + 2 * by, height: b.height + 2 * by });
export const boxGap = (a: Box, b: Box): number => Math.hypot(Math.max(0, a.x - right(b), b.x - right(a)), Math.max(0, a.y - bottom(b), b.y - bottom(a)));
export const contains = (outer: Box, inner: Box, room = 0): boolean => inner.x >= outer.x - room && inner.y >= outer.y - room && right(inner) <= right(outer) + room && bottom(inner) <= bottom(outer) + room;

/* ---------- Segments ---------- */

export interface Foot {
  distance: number;
  at: Point;
  t: number;
}

export function pointSegment(p: Point, a: Point, b: Point): Foot {
  const v = sub(b, a);
  const length = dot(v, v);
  if (length <= EPS * EPS) return { distance: apart(p, a), at: a, t: 0 };
  const t = Math.min(1, Math.max(0, dot(sub(p, a), v) / length));
  const at = mix(a, b, t);
  return { distance: apart(p, at), at, t };
}

export type Meeting =
  | { kind: 'apart' }
  | { kind: 'parallel' }
  | { kind: 'cross' | 'touch'; at: Point; t: number; u: number }
  | { kind: 'along'; from: Point; to: Point; length: number; sameWay: boolean; t: [number, number] };

/** How two segments meet: a cross needs a point inside both. */
export function segments(a: Point, b: Point, c: Point, d: Point): Meeting {
  const [r, s, q] = [sub(b, a), sub(d, c), sub(c, a)];
  const [lr, ls] = [norm(r), norm(s)];
  const eps = epsilonOf(Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(c.x), Math.abs(c.y), lr, ls));
  if (lr <= eps || ls <= eps) {
    const foot = lr <= eps ? pointSegment(a, c, d) : pointSegment(c, a, b);
    if (foot.distance > eps) return { kind: 'apart' };
    return lr <= eps ? { kind: 'touch', at: foot.at, t: 0, u: foot.t } : { kind: 'touch', at: foot.at, t: foot.t, u: 0 };
  }
  const turn = cross(r, s);
  if (Math.abs(turn) > 1e-12 * lr * ls && Math.abs(turn) / Math.max(lr, ls) > eps) {
    const [t, u] = [cross(q, s) / turn, cross(q, r) / turn];
    const [et, eu] = [eps / lr, eps / ls];
    if (t < -et || t > 1 + et || u < -eu || u > 1 + eu) return { kind: 'apart' };
    const inside = t > et && t < 1 - et && u > eu && u < 1 - eu;
    return { kind: inside ? 'cross' : 'touch', at: mix(a, b, t), t: Math.min(1, Math.max(0, t)), u: Math.min(1, Math.max(0, u)) };
  }
  if (Math.abs(cross(q, r)) / lr > eps) return { kind: 'parallel' };
  const [i, j] = [dot(sub(c, a), r) / (lr * lr), dot(sub(d, a), r) / (lr * lr)];
  const [from, to] = [Math.max(0, Math.min(i, j)), Math.min(1, Math.max(i, j))];
  if (to < from - eps / lr) return { kind: 'apart' };
  if ((to - from) * lr <= eps) {
    const at = mix(a, b, from);
    return { kind: 'touch', at, t: from, u: pointSegment(at, c, d).t };
  }
  return { kind: 'along', from: mix(a, b, from), to: mix(a, b, to), length: (to - from) * lr, sameWay: dot(r, s) > 0, t: [from, to] };
}

export function segmentGap(a: Point, b: Point, c: Point, d: Point): { distance: number; at: Point; other: Point } {
  const met = segments(a, b, c, d);
  if (met.kind === 'cross' || met.kind === 'touch') return { distance: 0, at: met.at, other: met.at };
  if (met.kind === 'along') return { distance: 0, at: met.from, other: met.from };
  const feet = [
    { p: a, foot: pointSegment(a, c, d), mine: true },
    { p: b, foot: pointSegment(b, c, d), mine: true },
    { p: c, foot: pointSegment(c, a, b), mine: false },
    { p: d, foot: pointSegment(d, a, b), mine: false },
  ];
  const best = feet.reduce((x, y) => (y.foot.distance < x.foot.distance ? y : x));
  return best.mine ? { distance: best.foot.distance, at: best.p, other: best.foot.at } : { distance: best.foot.distance, at: best.foot.at, other: best.p };
}

/** The part of a segment inside a box, as its two shares and its length. */
export function clipToBox(a: Point, b: Point, box: Box): { from: number; to: number; length: number } | undefined {
  let [lo, hi] = [0, 1];
  for (const [from, delta, min, max] of [
    [a.x, b.x - a.x, box.x, right(box)],
    [a.y, b.y - a.y, box.y, bottom(box)],
  ] as const) {
    if (Math.abs(delta) <= EPS) {
      if (from < min || from > max) return undefined;
      continue;
    }
    const [u, v] = [(min - from) / delta, (max - from) / delta];
    lo = Math.max(lo, Math.min(u, v));
    hi = Math.min(hi, Math.max(u, v));
    if (lo > hi) return undefined;
  }
  return { from: lo, to: hi, length: (hi - lo) * apart(a, b) };
}

/* ---------- Regions ---------- */

export const sidesOf = (ring: Ring): [Point, Point][] => ring.map((p, i) => [p, ring[(i + 1) % ring.length] ?? p]);
export const signedArea = (ring: Ring): number => sidesOf(ring).reduce((sum, [p, q]) => sum + cross(p, q), 0) / 2;

export function insideRegion(p: Point, region: Region): boolean {
  let inside = false;
  for (const ring of region) {
    for (const [a, b] of sidesOf(ring)) if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Sutherland–Hodgman: the part of a ring inside a convex one. */
export function convexIntersection(subject: Ring, clip: Ring): Ring {
  const turned = signedArea(clip) < 0 ? [...clip].reverse() : clip;
  let out: Point[] = [...subject];
  for (const [u, v] of sidesOf(turned)) {
    const entering = out;
    out = [];
    for (const [p, q] of sidesOf(entering)) {
      const [dp, dq] = [cross(sub(v, u), sub(p, u)), cross(sub(v, u), sub(q, u))];
      if (dp >= 0 !== dq >= 0) out.push(mix(p, q, dp / (dp - dq)));
      if (dq >= 0) out.push(q);
    }
  }
  return out.filter((p, i) => apart(p, out[(i + 1) % out.length] ?? p) > EPS || out.length === 1);
}

interface Side {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  owner: 0 | 1;
}

const uprights = (region: Region, owner: 0 | 1): Side[] =>
  region.flatMap(sidesOf).flatMap(([a, b]): Side[] => (a.y === b.y ? [] : a.y < b.y ? [{ x0: a.x, y0: a.y, x1: b.x, y1: b.y, owner }] : [{ x0: b.x, y0: b.y, x1: a.x, y1: a.y, owner }]));

const xAt = (s: Side, y: number): number => s.x0 + ((s.x1 - s.x0) * (y - s.y0)) / (s.y1 - s.y0);

export interface Shared {
  area: number;
  box?: Box;
}

/**
 * The area where `keep` holds for being in the first region and in the second one, for any two regions: concave, with holes or crossed.
 * It cuts both in bands between all their corners and crossings, where the sides are straight and never cross.
 */
function areaWhere(a: Region, b: Region, keep: (inA: boolean, inB: boolean) => boolean): Shared {
  const sides = [...uprights(a, 0), ...uprights(b, 1)];
  const ys = new Set<number>();
  for (const s of sides) ys.add(s.y0).add(s.y1);
  for (let i = 0; i < sides.length; i++) {
    const s = sides[i] as Side;
    for (let j = i + 1; j < sides.length; j++) {
      const o = sides[j] as Side;
      if (s.y1 <= o.y0 || o.y1 <= s.y0) continue;
      const [ks, ko] = [(s.x1 - s.x0) / (s.y1 - s.y0), (o.x1 - o.x0) / (o.y1 - o.y0)];
      if (Math.abs(ks - ko) < 1e-12) continue;
      const y = (o.x0 - ko * o.y0 - s.x0 + ks * s.y0) / (ks - ko);
      if (y > Math.max(s.y0, o.y0) && y < Math.min(s.y1, o.y1)) ys.add(y);
    }
  }
  const levels = [...ys].sort((p, q) => p - q);
  let area = 0;
  const corners: Point[] = [];
  for (let i = 1; i < levels.length; i++) {
    const [top, base] = [levels[i - 1] as number, levels[i] as number];
    if (base - top <= 1e-12) continue;
    const mid = (top + base) / 2;
    const cut = sides.filter((s) => s.y0 <= top && s.y1 >= base).map((s) => ({ s, x: xAt(s, mid) })).sort((p, q) => p.x - q.x);
    const inside: [boolean, boolean] = [false, false];
    cut.forEach(({ s }, k) => {
      inside[s.owner] = !inside[s.owner];
      const next = cut[k + 1];
      if (!next || !keep(...inside)) return;
      const [l0, l1, r0, r1] = [xAt(s, top), xAt(s, base), xAt(next.s, top), xAt(next.s, base)];
      const part = (((r0 - l0) + (r1 - l1)) / 2) * (base - top);
      if (part <= 1e-12) return;
      area += part;
      corners.push({ x: Math.min(l0, l1), y: top }, { x: Math.max(r0, r1), y: base });
    });
  }
  const box = boxOf(corners);
  return box ? { area, box } : { area };
}

export const regionArea = (region: Region): number => areaWhere(region, [], (inside) => inside).area;
export const sharedArea = (a: Region, b: Region): Shared => areaWhere(a, b, (p, q) => p && q);
/** What the first region has outside the second one. */
export const areaOutside = (a: Region, b: Region): Shared => areaWhere(a, b, (p, q) => p && !q);

/** The middle of the area of a ring. */
export function centroid(region: Region): Point | undefined {
  let [sum, x, y] = [0, 0, 0];
  for (const ring of region) {
    for (const [p, q] of sidesOf(ring)) {
      const c = cross(p, q);
      sum += c;
      x += (p.x + q.x) * c;
      y += (p.y + q.y) * c;
    }
  }
  return Math.abs(sum) < EPS ? undefined : { x: x / (3 * sum), y: y / (3 * sum) };
}

/** The shares of a segment that go inside a region. A run along its border is not inside. */
export function insideShares(a: Point, b: Point, region: Region): [number, number][] {
  const box = boxOfRegion(region);
  if (!box || !clipToBox(a, b, box)) return [];
  const cuts = [0, 1];
  for (const [p, q] of region.flatMap(sidesOf)) {
    const met = segments(a, b, p, q);
    if (met.kind === 'cross' || met.kind === 'touch') cuts.push(met.t);
    else if (met.kind === 'along') cuts.push(...met.t);
  }
  cuts.sort((p, q) => p - q);
  const out: [number, number][] = [];
  for (let i = 1; i < cuts.length; i++) {
    const [from, to] = [cuts[i - 1] as number, cuts[i] as number];
    if (to - from <= 1e-12) continue;
    const mid = mix(a, b, (from + to) / 2);
    if (!insideRegion(mid, region) || borderGap(mid, region) <= EPS) continue;
    const last = out.at(-1);
    if (last && from - last[1] <= 1e-12) last[1] = to;
    else out.push([from, to]);
  }
  return out;
}

export const borderGap = (p: Point, region: Region): number => region.flatMap(sidesOf).reduce((least, [a, b]) => Math.min(least, pointSegment(p, a, b).distance), Infinity);

export interface Gap {
  distance: number;
  at: Point;
  other: Point;
}

export function segmentRegionGap(a: Point, b: Point, region: Region): Gap {
  if (insideRegion(a, region)) return { distance: 0, at: a, other: a };
  let best: Gap = { distance: Infinity, at: a, other: a };
  for (const [p, q] of region.flatMap(sidesOf)) {
    const gap = segmentGap(a, b, p, q);
    if (gap.distance < best.distance) best = gap;
    if (best.distance === 0) break;
  }
  return best;
}

/** The room between the box of a run and another box, on the axis where they are farther; less than zero when they share some. */
const runGap = (a: Point, b: Point, box: Box): number => Math.max(box.x - Math.max(a.x, b.x), Math.min(a.x, b.x) - right(box), box.y - Math.max(a.y, b.y), Math.min(a.y, b.y) - bottom(box));

/** Whether some run of a line may be this near a box: the box of a line with corners has much that the line never touches. */
export const comesNear = (line: readonly Point[], box: Box, room: number): boolean => line.some((b, i) => i > 0 && runGap(line[i - 1] as Point, b, box) <= room + 1e-6);

/** What is farther than `most` does not count, and gives an infinite distance or one that is more than it. */
export function lineRegionGap(line: readonly Point[], region: Region, most = Infinity): Gap {
  let best: Gap = { distance: Infinity, at: { x: 0, y: 0 }, other: { x: 0, y: 0 } };
  const box = boxOf(region.flat());
  for (let i = 1; i < line.length && best.distance > 0; i++) {
    const [a, b] = [line[i - 1] as Point, line[i] as Point];
    // A run whose box is farther than the best one cannot be nearer.
    if (box && runGap(a, b, box) > Math.min(best.distance, most)) continue;
    const gap = segmentRegionGap(a, b, region);
    if (gap.distance < best.distance) best = gap;
  }
  return best;
}

export function regionGap(a: Region, b: Region): Gap {
  const first = b[0]?.[0];
  if (first && insideRegion(first, a)) return { distance: 0, at: first, other: first };
  let best: Gap = { distance: Infinity, at: { x: 0, y: 0 }, other: { x: 0, y: 0 } };
  for (const [p, q] of a.flatMap(sidesOf)) {
    const gap = segmentRegionGap(p, q, b);
    if (gap.distance < best.distance) best = gap;
    if (best.distance === 0) break;
  }
  return best;
}

/** The shortest way for the first one to leave the second one, along the normals of the sides of both; missing when they are apart. For shapes that are not convex it takes their hulls. */
export function wayOut(a: Region, b: Region): Point | undefined {
  const [p, q] = [hull(a.flat()), hull(b.flat())];
  let best: Point | undefined;
  for (const [u, v] of [...sidesOf(p), ...sidesOf(q)]) {
    const n = unit({ x: v.y - u.y, y: u.x - v.x });
    if (n.x === 0 && n.y === 0) continue;
    const [pa, pb] = [p.map((c) => dot(c, n)), q.map((c) => dot(c, n))];
    const [minA, maxA, minB, maxB] = [Math.min(...pa), Math.max(...pa), Math.min(...pb), Math.max(...pb)];
    if (maxA < minB || maxB < minA) return undefined;
    const move = maxA - minB < maxB - minA ? minB - maxA : maxB - minA;
    if (!best || Math.abs(move) < norm(best) - EPS) best = { x: n.x * move + 0, y: n.y * move + 0 };
  }
  return best;
}

export function hull(points: readonly Point[]): Ring {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Point[]): Point[] => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(sub(out.at(-1) as Point, out.at(-2) as Point), sub(p, out.at(-1) as Point)) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return sorted.length < 3 ? sorted : [...half(sorted), ...half(sorted.reverse())];
}

/* ---------- Lines ---------- */

export const lengthOf = (line: readonly Point[]): number => line.slice(1).reduce((sum, p, i) => sum + apart(line[i] as Point, p), 0);

/** The point at this length of a line. */
export function pointAt(line: readonly Point[], length: number): Point {
  let left = length;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1] as Point, line[i] as Point];
    const run = apart(a, b);
    if (run >= left && run > 0) return mix(a, b, Math.max(0, left / run));
    left -= run;
  }
  return line.at(-1) ?? { x: 0, y: 0 };
}

/** Without the points that repeat the one before, or that a straight run goes over. A run that turns back keeps its point. */
export function simplified(line: readonly Point[], eps = 1e-3): Point[] {
  const out: Point[] = [];
  for (const p of line) {
    const last = out.at(-1);
    if (last && apart(last, p) <= eps) continue;
    const prev = out.at(-2);
    if (last && prev && Math.abs(cross(unit(sub(last, prev)), unit(sub(p, last)))) <= 1e-4 && dot(sub(last, prev), sub(p, last)) > 0) out.pop();
    out.push(p);
  }
  return out;
}

/** The ink of a line: one rectangle for each run, and the box of a dot for the caps. Each part is convex. */
export const strokeParts = (line: readonly Point[], width: number): Region[] =>
  line.slice(1).flatMap((b, i) => {
    const a = line[i] as Point;
    const n = unit({ x: a.y - b.y, y: b.x - a.x });
    if (n.x === 0 && n.y === 0) return [];
    const [x, y] = [(n.x * width) / 2, (n.y * width) / 2];
    return [[[{ x: a.x + x, y: a.y + y }, { x: b.x + x, y: b.y + y }, { x: b.x - x, y: b.y - y }, { x: a.x - x, y: a.y - y }]]];
  });

/* ---------- Paths ---------- */

export interface Subpath {
  points: Point[];
  closed: boolean;
}

/** How far a drawn curve goes from the straight parts that stand for it, in units of the drawing. */
export const CURVE_ERROR = 0.05;
const DEPTH = 20;

function flatten(points: readonly Point[], out: Point[], error: number, depth = 0): void {
  const [first, last] = [points[0] as Point, points.at(-1) as Point];
  const off = Math.max(...points.slice(1, -1).map((p) => pointSegment(p, first, last).distance));
  if (off <= error || depth >= DEPTH) {
    out.push(last);
    return;
  }
  const [left, back]: [Point[], Point[]] = [[], []];
  let row = [...points];
  while (row.length > 0) {
    left.push(row[0] as Point);
    back.push(row.at(-1) as Point);
    row = row.slice(1).map((p, i) => mix(row[i] as Point, p, 0.5));
  }
  flatten(left, out, error, depth + 1);
  flatten(back.reverse(), out, error, depth + 1);
}

/** The points of an elliptic arc of SVG, by its centre. */
function arc(from: Point, [rx0 = 0, ry0 = 0, turn = 0, large = 0, sweep = 0]: readonly number[], to: Point, out: Point[], error: number): void {
  let [rx, ry] = [Math.abs(rx0), Math.abs(ry0)];
  if (rx === 0 || ry === 0 || apart(from, to) === 0) {
    out.push(to);
    return;
  }
  const phi = (turn * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const half = { x: (from.x - to.x) / 2, y: (from.y - to.y) / 2 };
  const p = { x: cos * half.x + sin * half.y, y: -sin * half.x + cos * half.y };
  const over = (p.x / rx) ** 2 + (p.y / ry) ** 2;
  if (over > 1) [rx, ry] = [rx * Math.sqrt(over), ry * Math.sqrt(over)];
  const k = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * p.y * p.y - ry * ry * p.x * p.x) / (rx * rx * p.y * p.y + ry * ry * p.x * p.x))) * (large === sweep ? -1 : 1);
  const c = { x: (k * rx * p.y) / ry, y: (-k * ry * p.x) / rx };
  const centre = { x: cos * c.x - sin * c.y + (from.x + to.x) / 2, y: sin * c.x + cos * c.y + (from.y + to.y) / 2 };
  const start = Math.atan2((p.y - c.y) / ry, (p.x - c.x) / rx);
  let span = Math.atan2((-p.y - c.y) / ry, (-p.x - c.x) / rx) - start;
  if (sweep && span < 0) span += 2 * Math.PI;
  if (!sweep && span > 0) span -= 2 * Math.PI;
  const step = 2 * Math.acos(Math.max(0, 1 - error / Math.max(rx, ry)));
  const parts = Math.max(2, Math.min(256, Math.ceil(Math.abs(span) / Math.max(step, 1e-3))));
  for (let i = 1; i < parts; i++) {
    const at = start + (span * i) / parts;
    out.push({ x: centre.x + rx * Math.cos(at) * cos - ry * Math.sin(at) * sin, y: centre.y + rx * Math.cos(at) * sin + ry * Math.sin(at) * cos });
  }
  out.push(to);
}

const COMMAND = /([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi;
const TAKES: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** The numbers of an arc can be written with its two flags stuck to what goes after them (`0 01-20`). */
const arcNumbers = (text: string): number[] =>
  [...text.matchAll(/([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([01])[\s,]*([01])[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi)].flatMap((m) => m.slice(1).map(Number));

export interface PathShape {
  subpaths: Subpath[];
  /** The corners of the path without its round parts: each `Q` between two straight runs counts as its control point. */
  corners: Point[][];
  /** What a round corner takes of the runs beside it, by its place in `corners`. */
  cuts: Map<string, { before: number; after: number }>;
  /** A path with an operand that is not a number, or with a curve other than a round corner. */
  broken: boolean;
  curved: boolean;
}

/** Reads the `d` of a path. Two `M` in a row never have a line between them. */
export function readPath(d: string, error = CURVE_ERROR): PathShape {
  const out: PathShape = { subpaths: [], corners: [], cuts: new Map(), broken: /nan|infinity|undefined/i.test(d) || (d.trim() !== '' && !/^\s*m/i.test(d)), curved: false };
  let at: Point = { x: 0, y: 0 };
  let start = at;
  let control: Point | undefined;
  let last = '';
  const open = (): Subpath => {
    let current = out.subpaths.at(-1);
    if (!current || current.closed) {
      current = { points: [at], closed: false };
      out.subpaths.push(current);
      out.corners.push([at]);
    }
    return current;
  };
  if (out.broken) return out;
  for (const [, letter = '', written = ''] of d.matchAll(COMMAND)) {
    const name = letter.toUpperCase();
    const own = letter !== name;
    const values = name === 'A' ? arcNumbers(written) : numbersIn(written);
    const takes = TAKES[name] ?? 0;
    if (takes > 0 && (values.length === 0 || values.length % takes !== 0 || values.some((v) => !Number.isFinite(v)))) out.broken = true;
    if (name === 'Z') {
      const current = out.subpaths.at(-1);
      if (current) current.closed = true;
      at = start;
      last = name;
      continue;
    }
    for (let i = 0; i + takes <= values.length; i += takes) {
      const v = values.slice(i, i + takes);
      const spot = (k: number): Point => ({ x: (v[k] ?? 0) + (own ? at.x : 0), y: (v[k + 1] ?? 0) + (own ? at.y : 0) });
      if (name === 'M' && i === 0) {
        at = spot(0);
        start = at;
        out.subpaths.push({ points: [at], closed: false });
        out.corners.push([at]);
        last = name;
        continue;
      }
      const { points } = open();
      const corners = out.corners.at(-1) as Point[];
      let to: Point;
      if (name === 'H') to = { x: (v[0] ?? 0) + (own ? at.x : 0), y: at.y };
      else if (name === 'V') to = { x: at.x, y: (v[0] ?? 0) + (own ? at.y : 0) };
      else to = spot(takes - 2);
      if (name === 'C' || name === 'S') {
        const c1 = name === 'C' ? spot(0) : /[CS]/.test(last) && control ? { x: 2 * at.x - control.x, y: 2 * at.y - control.y } : at;
        control = name === 'C' ? spot(2) : spot(0);
        flatten([at, c1, control, to], points, error);
        corners.push(...points.slice(points.lastIndexOf(at) + 1));
        out.curved = true;
      } else if (name === 'Q' || name === 'T') {
        control = name === 'Q' ? spot(0) : /[QT]/.test(last) && control ? { x: 2 * at.x - control.x, y: 2 * at.y - control.y } : at;
        flatten([at, control, to], points, error);
        // The corner goes in place of the point where its curve starts, and what it takes of each run stays noted.
        const cut = { before: apart(at, control), after: apart(control, to) };
        if (corners.length > 1 && apart(corners.at(-1) as Point, at) <= EPS) corners.pop();
        corners.push(control);
        out.cuts.set(`${out.corners.length - 1}:${corners.length - 1}`, cut);
        corners.push(to);
      } else if (name === 'A') {
        const from = points.length;
        arc(at, v, to, points, error);
        corners.push(...points.slice(from));
        out.curved = true;
      } else {
        points.push(to);
        corners.push(to);
      }
      if (!/[CSQT]/.test(name)) control = undefined;
      at = to;
      last = name;
    }
  }
  return out;
}

export const moveRegion = (m: Matrix, region: Region): Region => region.map((ring) => ring.map((p) => apply(m, p)));
export const shifted = (region: Region, by: Point): Region => region.map((ring) => ring.map((p) => ({ x: p.x + by.x, y: p.y + by.y })));

export function ringOfEllipse(cx: number, cy: number, rx: number, ry: number, error = CURVE_ERROR): Ring {
  const parts = Math.max(12, Math.min(256, Math.ceil(Math.PI / Math.acos(Math.max(0, 1 - error / Math.max(rx, ry, error))))));
  return Array.from({ length: parts }, (_, i) => ({ x: cx + rx * Math.cos((2 * Math.PI * i) / parts), y: cy + ry * Math.sin((2 * Math.PI * i) / parts) }));
}

export function ringOfRect(x: number, y: number, width: number, height: number, rx = 0, ry = rx): Ring {
  const [a, b] = [Math.min(rx, width / 2), Math.min(ry, height / 2)];
  if (a <= 0 || b <= 0) return ringOfBox({ x, y, width, height });
  return readPath(`M${x + a} ${y}H${x + width - a}A${a} ${b} 0 0 1 ${x + width} ${y + b}V${y + height - b}A${a} ${b} 0 0 1 ${x + width - a} ${y + height}H${x + a}A${a} ${b} 0 0 1 ${x} ${y + height - b}V${y + b}A${a} ${b} 0 0 1 ${x + a} ${y}Z`).subpaths[0]?.points ?? [];
}
