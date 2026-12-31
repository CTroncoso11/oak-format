import type { Box, Point } from '../../render/geometry.js';
import { regionOfBox, ringOfEllipse, sharedArea, type Region } from '../../geometry.js';

/*
 * When two things that move touch, with formulas and not with frames: between two of their points both go straight at an even pace,
 * so a touch that is shorter than a frame is also found.
 */

/** A shape around its own place: a box, or a disc. */
export type Shape = { box: Box } | { disc: number };

export interface Key extends Point {
  t: number;
}

/** Something with a place at each instant of its life; what stays still has the same one at both ends. */
export interface Mover {
  shapes: readonly Shape[];
  /** At least two, in the order of time. */
  keys: readonly Key[];
}

export type Span = readonly [from: number, to: number];

const EPS = 1e-9;

/** From when to when a value that starts in `p` and goes at `v` is at most `half` from 0. */
function slab(p: number, v: number, half: number): Span | undefined {
  if (Math.abs(v) <= EPS) return Math.abs(p) > half ? undefined : [-Infinity, Infinity];
  const [a, b] = [(-half - p) / v, (half - p) / v];
  return a < b ? [a, b] : [b, a];
}

const both = (a: Span | undefined, b: Span | undefined): Span | undefined => {
  if (!a || !b) return undefined;
  const span: Span = [Math.max(a[0], b[0]), Math.min(a[1], b[1])];
  return span[0] > span[1] ? undefined : span;
};

const boxHit = (p: Point, v: Point, halfX: number, halfY: number): Span | undefined => both(slab(p.x, v.x, halfX), slab(p.y, v.y, halfY));

function discHit(p: Point, v: Point, radius: number): Span | undefined {
  const a = v.x * v.x + v.y * v.y;
  const c = p.x * p.x + p.y * p.y - radius * radius;
  if (a <= EPS * EPS) return c <= 0 ? [-Infinity, Infinity] : undefined;
  const b = p.x * v.x + p.y * v.y;
  const inside = b * b - a * c;
  if (inside < 0) return undefined;
  const root = Math.sqrt(inside);
  return [(-b - root) / a, (-b + root) / a];
}

const middleOf = (shape: Shape): Point => ('disc' in shape ? { x: 0, y: 0 } : { x: shape.box.x + shape.box.width / 2, y: shape.box.y + shape.box.height / 2 });

/** While they touch, from 0 to `lasts`: `p` is the place of the first one seen from the second one, and `v` its speed. */
export function touch(a: Shape, b: Shape, p: Point, v: Point, lasts: number): Span | undefined {
  const [ma, mb] = [middleOf(a), middleOf(b)];
  const from = { x: p.x + ma.x - mb.x, y: p.y + ma.y - mb.y };
  const all: Span = [0, lasts];
  if ('disc' in a && 'disc' in b) return both(discHit(from, v, a.disc + b.disc), all);
  if ('box' in a && 'box' in b) return both(boxHit(from, v, (a.box.width + b.box.width) / 2, (a.box.height + b.box.height) / 2), all);
  const radius = 'disc' in a ? a.disc : 'disc' in b ? b.disc : 0;
  const { width, height } = 'box' in a ? a.box : 'box' in b ? b.box : { width: 0, height: 0 };
  const [x, y] = [width / 2, height / 2];
  // A box grown by a disc has round corners: two bands and four discs. It is convex, so the line is inside only once.
  const spans = [boxHit(from, v, x + radius, y), boxHit(from, v, x, y + radius), ...[-x, x].flatMap((cx) => [-y, y].map((cy) => discHit({ x: from.x - cx, y: from.y - cy }, v, radius)))].filter((s) => s !== undefined);
  return spans.length === 0 ? undefined : both([Math.min(...spans.map((s) => s[0])), Math.max(...spans.map((s) => s[1]))], all);
}

export const startOf = ({ keys }: Mover): number => keys[0]?.t ?? 0;
export const endOf = ({ keys }: Mover): number => keys.at(-1)?.t ?? 0;

/** Where it is at an instant of its life. */
export function placeAt({ keys }: Mover, t: number): Point {
  let [low, high] = [0, keys.length - 1];
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if ((keys[mid]?.t ?? 0) <= t) low = mid;
    else high = mid;
  }
  const [a, b] = [keys[low], keys[high]];
  if (!a || !b) return { x: 0, y: 0 };
  const share = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
  return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
}

/** The spans put together where they touch. */
export function joined(spans: readonly Span[], gap = 1e-6): Span[] {
  const out: [number, number][] = [];
  for (const [from, to] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && from <= last[1] + gap) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}

/** What is left of the spans without these other ones. */
export function without(spans: readonly Span[], gone: readonly Span[]): Span[] {
  return joined(gone).reduce<Span[]>((left, [a, b]) => left.flatMap(([from, to]): Span[] => (b <= from || a >= to ? [[from, to]] : [...(a > from ? [[from, a] as Span] : []), ...(b < to ? [[b, to] as Span] : [])])), joined(spans));
}

export const lengthOfSpans = (spans: readonly Span[]): number => spans.reduce((sum, [from, to]) => sum + to - from, 0);

/** The instants where one of the two turns, while both are there. */
function turnsOf(a: Mover, b: Mover): number[] {
  const [from, to] = [Math.max(startOf(a), startOf(b)), Math.min(endOf(a), endOf(b))];
  if (from > to) return [];
  return [...new Set([from, ...[...a.keys, ...b.keys].map((k) => k.t).filter((t) => t > from && t < to), to])].sort((x, y) => x - y);
}

/** How much work there is left for a drawing with a lot that moves. */
export class Budget {
  constructor(private left: number) {}
  get isOver(): boolean {
    return this.left <= 0;
  }
  take(by: number): void {
    this.left -= by;
  }
}

/** While any shape of one touches any shape of the other one. */
export function touches(a: Mover, b: Mover, budget?: Budget): Span[] {
  const turns = turnsOf(a, b);
  const spans: Span[] = [];
  budget?.take(turns.length * a.shapes.length * b.shapes.length);
  for (let i = 1; i < turns.length; i++) {
    const [t0, t1] = [turns[i - 1] ?? 0, turns[i] ?? 0];
    const [a0, a1, b0, b1] = [placeAt(a, t0), placeAt(a, t1), placeAt(b, t0), placeAt(b, t1)];
    const lasts = t1 - t0;
    const v = { x: (a1.x - a0.x - b1.x + b0.x) / lasts, y: (a1.y - a0.y - b1.y + b0.y) / lasts };
    for (const one of a.shapes) {
      for (const other of b.shapes) {
        const hit = touch(one, other, { x: a0.x - b0.x, y: a0.y - b0.y }, v, lasts);
        if (hit) spans.push([t0 + hit[0], t0 + hit[1]]);
      }
    }
  }
  return joined(spans);
}

export const regionAt = (shape: Shape, { x, y }: Point): Region => ('disc' in shape ? [ringOfEllipse(x, y, shape.disc, shape.disc)] : regionOfBox({ x: shape.box.x + x, y: shape.box.y + y, width: shape.box.width, height: shape.box.height }));

const STEPS = 12;
const NARROWINGS = 24;

export interface Worst {
  t: number;
  area: number;
}

/** The instant of a touch when they share the most. `body` is what is really there, when it is not its box. */
export function worstOf(a: Mover, b: Mover, [from, to]: Span, body?: Region): Worst {
  const areaAt = (t: number): number => {
    const [pa, pb] = [placeAt(a, t), placeAt(b, t)];
    return a.shapes.reduce((sum, one) => sum + (body ? sharedArea(regionAt(one, pa), body).area : b.shapes.reduce((own, other) => own + sharedArea(regionAt(one, pa), regionAt(other, pb)).area, 0)), 0);
  };
  const times = [from, to, ...Array.from({ length: STEPS - 1 }, (_, i) => from + ((to - from) * (i + 1)) / STEPS)];
  return times.map((t) => ({ t, area: areaAt(t) })).reduce((best, one) => (one.area > best.area + 1e-9 || (Math.abs(one.area - best.area) <= 1e-9 && one.t < best.t) ? one : best));
}

const boxAt = (shape: Shape, { x, y }: Point): Box => ('disc' in shape ? { x: x - shape.disc, y: y - shape.disc, width: 2 * shape.disc, height: 2 * shape.disc } : { ...shape.box, x: shape.box.x + x, y: shape.box.y + y });

/** While one shape of the second one hides more than `most` of the first shape of the first one. */
export function coveredSpans(a: Mover, b: Mover, most: number): Span[] {
  const [figure] = a.shapes;
  if (!figure) return [];
  const turns = turnsOf(a, b);
  const spans: Span[] = [];
  for (const other of b.shapes) {
    const shareAt = (t: number): number => {
      const [p, q] = [boxAt(figure, placeAt(a, t)), boxAt(other, placeAt(b, t))];
      const wide = Math.min(p.x + p.width, q.x + q.width) - Math.max(p.x, q.x);
      const high = Math.min(p.y + p.height, q.y + q.height) - Math.max(p.y, q.y);
      return wide <= 0 || high <= 0 ? 0 : (wide * high) / (p.width * p.height);
    };
    for (const [from, to] of touches({ shapes: [figure], keys: a.keys }, { shapes: [other], keys: b.keys })) {
      const parts = [from, ...turns.filter((t) => t > from && t < to), to];
      for (let i = 1; i < parts.length; i++) {
        const [t0, t1] = [parts[i - 1] ?? 0, parts[i] ?? 0];
        // In a straight run the share goes up, stays and goes down, so what is over the limit is one span around its top.
        let [low, high] = [t0, t1];
        for (let k = 0; k < 2 * NARROWINGS; k++) {
          const [x, y] = [low + (high - low) / 3, high - (high - low) / 3];
          if (shareAt(x) < shareAt(y)) low = x;
          else high = y;
        }
        const top = [t0, t1, (low + high) / 2].reduce((best, t) => (shareAt(t) > shareAt(best) ? t : best));
        if (shareAt(top) <= most + 1e-9) continue;
        const edge = (out: number): number => {
          if (shareAt(out) > most) return out;
          let [inside, outside] = [top, out];
          for (let k = 0; k < NARROWINGS; k++) {
            const mid = (inside + outside) / 2;
            if (shareAt(mid) > most) inside = mid;
            else outside = mid;
          }
          return inside;
        };
        spans.push([edge(t0), edge(t1)]);
      }
    }
  }
  return joined(spans, 1e-3);
}
