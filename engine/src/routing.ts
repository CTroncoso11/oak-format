import type { Box, Point, Axis } from './box.js';
import { bottom, right, segments, simplified } from './geometry.js';

/*
 * A* over the few lines that matter: the ends, the borders of the obstacles and lanes beside the other lines. The state holds the way it
 * comes from, so a turn has its price. The best way is the best one of this grid, not of the whole plane.
 */

export interface RouteEnd {
  point: Point;
  /** Out of the box. */
  normal: Point;
  /** How far the line goes straight before it can turn. */
  stub: number;
}

export interface RouteTask {
  from: RouteEnd;
  to: RouteEnd;
  /** Already grown by what the line must keep off them. */
  obstacles: readonly Box[];
  /** Its own two boxes, with some room: only the first and the last run go into them. */
  own?: readonly Box[];
  /** Adds here the corners it looks at, for who has a limit for many routes. */
  work?: { corners: number };
  /** The lines already drawn. */
  others: readonly (readonly Point[])[];
  /** Places it must go through, in order. */
  via?: readonly Point[];
  /** The room beside another line. */
  gap: number;
  /** Where it costs more to go: beside the boxes. */
  near?: readonly Box[];
  /** Borders that it can cross and not follow. */
  rails?: readonly (readonly [Point, Point])[];
  limit?: number;
  /** Only ways that cost less than this, with their stubs, are worth having: when there are none, the answer is `costly`. */
  under?: number;
}

export type RouteAnswer = { status: 'found'; points: Point[]; cost: number; bends: number; crossings: number } | { status: 'exhausted' | 'none' | 'costly' };

export const COST = { bend: 20, crossing: 80, shared: 3, near: 10 } as const;
const LIMIT = 40_000;
/** The most lines of the grid in each way. */
const MOST = 90;

const inside = (b: Box, a: Point, c: Point): boolean => Math.min(a.x, c.x) < right(b) - 1e-6 && Math.max(a.x, c.x) > b.x + 1e-6 && Math.min(a.y, c.y) < bottom(b) - 1e-6 && Math.max(a.y, c.y) > b.y + 1e-6;

/** The least rank first; of two the same, the one that came first. */
class Heap {
  private readonly ranks: number[] = [];
  private readonly ties: number[] = [];
  private readonly values: number[] = [];
  private made = 0;
  get size(): number {
    return this.ranks.length;
  }
  push(rank: number, value: number): void {
    const tie = this.made++;
    let i = this.ranks.length;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if ((this.ranks[up] as number) <= rank) break;
      this.move(up, i);
      i = up;
    }
    this.put(i, rank, tie, value);
  }
  private put(i: number, rank: number, tie: number, value: number): void {
    this.ranks[i] = rank;
    this.ties[i] = tie;
    this.values[i] = value;
  }
  private move(from: number, to: number): void {
    this.put(to, this.ranks[from] as number, this.ties[from] as number, this.values[from] as number);
  }
  private isBefore(i: number, rank: number, tie: number): boolean {
    const own = this.ranks[i] as number;
    return own < rank || (own === rank && (this.ties[i] as number) < tie);
  }
  /** Only for one that is not empty. */
  pop(): { rank: number; value: number } {
    const top = { rank: this.ranks[0] as number, value: this.values[0] as number };
    const [rank, tie, value] = [this.ranks.pop() as number, this.ties.pop() as number, this.values.pop() as number];
    const size = this.ranks.length;
    if (size === 0) return top;
    let i = 0;
    for (;;) {
      let next = 2 * i + 1;
      if (next >= size) break;
      if (next + 1 < size && this.isBefore(next + 1, this.ranks[next] as number, this.ties[next] as number)) next++;
      if (!this.isBefore(next, rank, tie)) break;
      this.move(next, i);
      i = next;
    }
    this.put(i, rank, tie, value);
    return top;
  }
}

/** The sorted places without repeats; those nearest to the straight way stay when they are too many. The places of the ends stay exact, or the line would arrive slanted. */
function lanes(values: number[], must: readonly number[], low: number, high: number): number[] {
  const key = (v: number): number => Math.round(v * 100);
  const kept = new Map<number, number>();
  for (const v of must) if (!kept.has(key(v))) kept.set(key(v), v);
  const free = new Map<number, number>();
  for (const v of values) if (!kept.has(key(v))) free.set(key(v), key(v) / 100);
  const off = (v: number): number => Math.max(0, low - v, v - high);
  const rest = [...free.values()].sort((a, b) => off(a) - off(b) || a - b);
  return [...kept.values(), ...rest.slice(0, Math.max(0, MOST - kept.size))].sort((a, b) => a - b);
}

/** How near a border a line seems to be a part of it. */
const ON_BORDER = 4;

/** How long a run goes along a border. */
function besideOf(p: Point, q: Point, [c, d]: readonly [Point, Point]): number {
  const isLevel = Math.abs(c.y - d.y) < 1e-6;
  if (isLevel ? Math.abs(p.y - q.y) > 1e-6 || Math.abs(p.y - c.y) >= ON_BORDER : Math.abs(p.x - q.x) > 1e-6 || Math.abs(p.x - c.x) >= ON_BORDER) return 0;
  const [a, b, lo, hi] = isLevel ? [p.x, q.x, c.x, d.x] : [p.y, q.y, c.y, d.y];
  return Math.max(0, Math.min(Math.max(a, b), Math.max(lo, hi)) - Math.max(Math.min(a, b), Math.min(lo, hi)));
}

/** What a line pays for the others: its crossings and what it shares with them. */
export function meetingsOf(line: readonly Point[], others: readonly (readonly Point[])[]): { crossings: number; shared: number } {
  let [crossings, shared] = [0, 0];
  for (const other of others) {
    for (let i = 1; i < line.length; i++) {
      for (let j = 1; j < other.length; j++) {
        const met = segments(line[i - 1] as Point, line[i] as Point, other[j - 1] as Point, other[j] as Point);
        if (met.kind === 'cross') crossings++;
        else if (met.kind === 'along') shared += met.length;
      }
    }
  }
  return { crossings, shared };
}

const WAYS: readonly Point[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];

export function findRoute({ from, to, obstacles, others: drawn, via = [], gap, near = [], rails = [], own = [], limit = LIMIT, work, under = Infinity }: RouteTask): RouteAnswer {
  // A corner in the middle of a straight run would hide a crossing.
  const others = drawn.map((line) => simplified(line));
  const out = ({ point, normal, stub }: RouteEnd): Point => ({ x: point.x + normal.x * stub, y: point.y + normal.y * stub });
  const [a, b] = [out(from), out(to)];
  // A stub that goes into another box has no way out.
  if (obstacles.some((o) => inside(o, from.point, a) || inside(o, to.point, b))) return { status: 'none' };
  const stops = [...via, b];
  const [xs, ys]: [number[], number[]] = [[], []];
  for (const o of [...obstacles, ...own]) {
    xs.push(o.x, right(o));
    ys.push(o.y, bottom(o));
  }
  for (const line of others) {
    for (let i = 1; i < line.length; i++) {
      const [p, q] = [line[i - 1] as Point, line[i] as Point];
      if (Math.abs(p.x - q.x) < 1e-6) xs.push(p.x - gap, p.x + gap);
      else if (Math.abs(p.y - q.y) < 1e-6) ys.push(p.y - gap, p.y + gap);
    }
  }
  for (const [p, q] of rails) {
    if (Math.abs(p.x - q.x) < 1e-6) xs.push(p.x - gap, p.x + gap);
    else ys.push(p.y - gap, p.y + gap);
  }
  const must = [a, ...stops];
  xs.push((a.x + b.x) / 2);
  ys.push((a.y + b.y) / 2);
  const span = (key: Axis): [number, number] => [Math.min(...must.map((p) => p[key])), Math.max(...must.map((p) => p[key]))];
  const X = lanes(xs, must.map((p) => p.x), ...span('x'));
  const Y = lanes(ys, must.map((p) => p.y), ...span('y'));
  const [w, h] = [X.length, Y.length];
  const at = (i: number, j: number): Point => ({ x: X[i] as number, y: Y[j] as number });
  const place = (p: Point): [number, number] => [X.findIndex((v) => Math.abs(v - p.x) < 0.0101), Y.findIndex((v) => Math.abs(v - p.y) < 0.0101)];
  /** What crosses each lane of the grid, once: the lanes are few and each one is walked many times. */
  const rows: (Lane | undefined)[] = Array.from({ length: h });
  const columns: (Lane | undefined)[] = Array.from({ length: w });
  const walls = [...obstacles, ...own];
  const laneOf = (isRow: boolean, n: number): Lane => {
    const list = isRow ? rows : columns;
    return (list[n] ??= laneAt(isRow, (isRow ? Y[n] : X[n]) as number, isRow ? X : Y, { walls, others, near, rails }));
  };
  const cells = w * h;
  const total = cells * stops.length * 4;
  const best = new Float64Array(total).fill(Infinity);
  const back = new Int32Array(total).fill(-1);
  const code = (i: number, j: number, way: number, stop: number): number => ((stop * h + j) * w + i) * 4 + way;
  const rest = stops.map((_, k) => stops.slice(k + 1).reduce((sum, p, n) => sum + Math.abs(p.x - (stops[k + n] as Point).x) + Math.abs(p.y - (stops[k + n] as Point).y), 0));
  const guess = (i: number, j: number, stop: number): number => {
    const goal = stops[stop] as Point;
    return Math.abs((X[i] as number) - goal.x) + Math.abs((Y[j] as number) - goal.y) + (rest[stop] as number);
  };
  const [si, sj] = place(a);
  const goals = stops.map(place);
  const wayOf = (n: Point): number => WAYS.findIndex((d) => d.x === Math.round(n.x) && d.y === Math.round(n.y));
  const first = wayOf(from.normal);
  const last = (wayOf(to.normal) + 2) % 4;
  if (si < 0 || sj < 0 || first < 0 || wayOf(to.normal) < 0 || goals.some(([i, j]) => i < 0 || j < 0)) return { status: 'none' };
  const heap = new Heap();
  const most = under - from.stub - to.stub;
  let isCostly = false;
  const reach = (key: number, cost: number, rank: number, before: number): void => {
    if (cost >= (best[key] as number) - 1e-9) return;
    // The rank is never more than the whole way costs.
    if (rank >= most) {
      isCostly = true;
      return;
    }
    best[key] = cost;
    back[key] = before;
    heap.push(rank, key);
  };
  reach(code(si, sj, first, 0), 0, guess(si, sj, 0), -1);
  let looked = 0;
  while (heap.size > 0) {
    const { rank, value } = heap.pop();
    const way = value % 4;
    const cell = (value - way) / 4;
    const i = cell % w;
    const j = Math.floor(cell / w) % h;
    const stop = Math.floor(cell / cells);
    const spent = best[value] as number;
    if (rank > spent + guess(i, j, stop) + 1e-6) continue;
    const goal = goals[stop] as [number, number];
    const isThere = i === goal[0] && j === goal[1];
    if (isThere && way === last && stop === stops.length - 1) {
      const points: Point[] = [to.point];
      for (let k = value; k >= 0; k = back[k] as number) {
        const c = Math.floor(k / 4);
        points.push(at(c % w, Math.floor(c / w) % h));
      }
      points.push(from.point);
      const line = simplified(points.reverse());
      return { status: 'found', points: line, cost: spent, bends: line.length - 2, crossings: meetingsOf(line, others).crossings };
    }
    if (work) work.corners++;
    if (++looked > limit) return { status: 'exhausted' };
    for (let next = 0; next < 4; next++) {
      if (next === (way + 2) % 4) continue;
      const isRow = next % 2 === 0;
      const by = next < 2 ? 1 : -1;
      const [ni, nj] = isRow ? [i + by, j] : [i, j + by];
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const step = laneOf(isRow, isRow ? j : i)[Math.min(isRow ? i : j, isRow ? ni : nj)] as number;
      if (step === Infinity) continue;
      const cost = spent + (next === way ? 0 : COST.bend) + step;
      const after = stop < stops.length - 1 && ni === goal[0] && nj === goal[1] ? stop + 1 : stop;
      reach(code(ni, nj, next, after), cost, cost + guess(ni, nj, after), value);
    }
    // The end asks for a way in: turning in its own place costs a bend too.
    if (isThere && way !== last && way !== (last + 2) % 4) reach(code(i, j, last, stop), spent + COST.bend, spent + COST.bend, value);
  }
  return { status: isCostly ? 'costly' : 'none' };
}

/** The price of each step of a lane, from one corner of the grid to the next one; `Infinity` through a wall. */
type Lane = Float64Array;

/** What a lane costs: `along` are the places of the grid on it. */
function laneAt(isRow: boolean, at: number, along: readonly number[], { walls, others, near, rails }: { walls: readonly Box[]; others: readonly (readonly Point[])[]; near: readonly Box[]; rails: readonly (readonly [Point, Point])[] }): Lane {
  const lane = new Float64Array(Math.max(0, along.length - 1));
  for (let n = 0; n < lane.length; n++) lane[n] = (along[n + 1] as number) - (along[n] as number);
  /** Adds to each step that has a part between these two places. */
  const add = (from: number, to: number, price: (length: number) => number): void => {
    for (let n = 0; n < lane.length; n++) {
      const [lo, hi] = [along[n] as number, along[n + 1] as number];
      if (hi <= from + 1e-6) continue;
      if (lo >= to - 1e-6) break;
      lane[n] = (lane[n] as number) + price(Math.min(hi, to) - Math.max(lo, from));
    }
  };
  const over = (boxes: readonly Box[], price: number): void => {
    for (const b of boxes) {
      const [lo, hi, start, end] = isRow ? [b.y, bottom(b), b.x, right(b)] : [b.x, right(b), b.y, bottom(b)];
      if (at > lo + 1e-6 && at < hi - 1e-6) add(start, end, () => price);
    }
  };
  over(walls, Infinity);
  over(near, COST.near);
  const p = isRow ? { x: along[0] as number, y: at } : { x: at, y: along[0] as number };
  const q = isRow ? { x: along.at(-1) as number, y: at } : { x: at, y: along.at(-1) as number };
  for (const line of others) {
    for (let i = 1; i < line.length; i++) {
      const [c, d] = [line[i - 1] as Point, line[i] as Point];
      const [c0, d0, c1, d1] = isRow ? [c.y, d.y, c.x, d.x] : [c.x, d.x, c.y, d.y];
      if (Math.min(c0, d0) > at + 1e-6 || Math.max(c0, d0) < at - 1e-6) continue;
      if (Math.abs(c0 - at) < 1e-6 && Math.abs(d0 - at) < 1e-6) {
        add(Math.min(c1, d1), Math.max(c1, d1), (length) => COST.shared * length + COST.crossing / 4);
        continue;
      }
      const u = (at - c0) / (d0 - c0);
      // The very end of a run is a corner of its line or its end: it crosses nothing there.
      if (u <= 1e-6 || u >= 1 - 1e-6) continue;
      const place = c1 + (d1 - c1) * u;
      // On a corner of the grid the crossing belongs to the step that starts there, so it is paid once.
      for (let n = 0; n < lane.length; n++) {
        if (place >= (along[n] as number) - 1e-6 && place < (along[n + 1] as number) - 1e-6) {
          lane[n] = (lane[n] as number) + COST.crossing;
          break;
        }
      }
    }
  }
  for (const rail of rails) {
    if (besideOf(p, q, rail) <= 0) continue;
    const [lo, hi] = isRow ? [rail[0].x, rail[1].x] : [rail[0].y, rail[1].y];
    add(Math.min(lo, hi), Math.max(lo, hi), (length) => COST.shared * length);
  }
  return lane;
}
