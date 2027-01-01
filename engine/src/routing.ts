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
/** And for a search of many ends, which is made for each line of a drawing: with fewer, more lines get their turn. */
const MOST_OF_MANY = 45;

const inside = (b: Box, a: Point, c: Point): boolean => Math.min(a.x, c.x) < right(b) - 1e-6 && Math.max(a.x, c.x) > b.x + 1e-6 && Math.min(a.y, c.y) < bottom(b) - 1e-6 && Math.max(a.y, c.y) > b.y + 1e-6;

/** The least rank first; of two the same, the one that came first. Its room is kept from one search to the next. */
class Heap {
  private ranks = new Float64Array(4096);
  private ties = new Int32Array(4096);
  private values = new Int32Array(4096);
  private made = 0;
  size = 0;
  rank = 0;
  clear(): void {
    this.size = this.made = 0;
  }
  push(rank: number, value: number): void {
    if (this.size === this.ranks.length) this.grow();
    const { ranks, ties, values } = this;
    let i = this.size++;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if ((ranks[up] as number) <= rank) break;
      ranks[i] = ranks[up] as number;
      ties[i] = ties[up] as number;
      values[i] = values[up] as number;
      i = up;
    }
    ranks[i] = rank;
    ties[i] = this.made++;
    values[i] = value;
  }
  private grow(): void {
    const wider = <T extends Float64Array | Int32Array>(from: T, to: T): T => (to.set(from), to);
    this.ranks = wider(this.ranks, new Float64Array(2 * this.size));
    this.ties = wider(this.ties, new Int32Array(2 * this.size));
    this.values = wider(this.values, new Int32Array(2 * this.size));
  }
  /** Only for one that is not empty: gives the value, and leaves its rank in `rank`. */
  pop(): number {
    const { ranks, ties, values } = this;
    this.rank = ranks[0] as number;
    const top = values[0] as number;
    const size = --this.size;
    const [rank, tie, value] = [ranks[size] as number, ties[size] as number, values[size] as number];
    let i = 0;
    for (;;) {
      let next = 2 * i + 1;
      if (next >= size) break;
      let own = ranks[next] as number;
      if (next + 1 < size) {
        const other = ranks[next + 1] as number;
        if (other < own || (other === own && (ties[next + 1] as number) < (ties[next] as number))) {
          next++;
          own = other;
        }
      }
      if (own > rank || (own === rank && (ties[next] as number) > tie)) break;
      ranks[i] = own;
      ties[i] = ties[next] as number;
      values[i] = values[next] as number;
      i = next;
    }
    ranks[i] = rank;
    ties[i] = tie;
    values[i] = value;
    return top;
  }
}

/** Kept from one search to the next: each one starts again with them. */
const heap = new Heap();
let bestRoom = new Float64Array(0);
let backRoom = new Int32Array(0);

/** The sorted places without repeats; those nearest to the straight way stay when they are too many. The places of the ends stay exact, or the line would arrive slanted. */
function lanes(values: number[], must: readonly number[], low: number, high: number, most: number): number[] {
  const key = (v: number): number => Math.round(v * 100);
  const kept = new Map<number, number>();
  for (const v of must) if (!kept.has(key(v))) kept.set(key(v), v);
  const free = new Map<number, number>();
  for (const v of values) if (!kept.has(key(v))) free.set(key(v), key(v) / 100);
  const off = (v: number): number => Math.max(0, low - v, v - high);
  const rest = [...free.values()].sort((a, b) => off(a) - off(b) || a - b);
  return [...kept.values(), ...rest.slice(0, Math.max(0, most - kept.size))].sort((a, b) => a - b);
}

/** How near a border a line seems to be a part of it. */
const ON_BORDER = 4;

/** How long a run goes along a border. */
function besideOf(p: Point, q: Point, [c, d]: readonly [Point, Point], room = ON_BORDER): number {
  const isLevel = Math.abs(c.y - d.y) < 1e-6;
  if (isLevel ? Math.abs(p.y - q.y) > 1e-6 || Math.abs(p.y - c.y) >= room : Math.abs(p.x - q.x) > 1e-6 || Math.abs(p.x - c.x) >= room) return 0;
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

/** A line that goes along the border of a zone nearer than this is seen as part of it. */
export const FRAME_ROOM = 8;

/** Places where a line can go and should not, as the ones beside a box, and what each unit there costs. */
export interface Tight {
  boxes: readonly Box[];
  cost: number;
}

interface Scene {
  walls: readonly Box[];
  others: readonly (readonly Point[])[];
  near: readonly Box[];
  rails: readonly (readonly [Point, Point])[];
  crossing: number;
  /** What each unit beside or over another line costs; without it, only what is over it, at `COST.shared`. */
  shared?: number | undefined;
  tight?: Tight | undefined;
}

interface Grid {
  X: readonly number[];
  Y: readonly number[];
  laneOf: (isRow: boolean, n: number) => Lane;
}

/** The lines that matter: the places it must go through, the borders of the walls, and lanes beside the other lines and the rails. */
function gridOf(must: readonly Point[], [midX, midY]: readonly [number, number], { gap, most = MOST, ...scene }: Scene & { gap: number; most?: number }): Grid {
  const [xs, ys]: [number[], number[]] = [[], []];
  for (const o of scene.walls) {
    xs.push(o.x, right(o));
    ys.push(o.y, bottom(o));
  }
  const beside = (p: Point, q: Point): void => {
    if (Math.abs(p.x - q.x) < 1e-6) xs.push(p.x - gap, p.x + gap);
    else if (Math.abs(p.y - q.y) < 1e-6) ys.push(p.y - gap, p.y + gap);
  };
  for (const line of scene.others) for (let i = 1; i < line.length; i++) beside(line[i - 1] as Point, line[i] as Point);
  for (const [p, q] of scene.rails) beside(p, q);
  xs.push(midX);
  ys.push(midY);
  const span = (key: Axis): [number, number] => [Math.min(...must.map((p) => p[key])), Math.max(...must.map((p) => p[key]))];
  const X = lanes(xs, must.map((p) => p.x), ...span('x'), most);
  const Y = lanes(ys, must.map((p) => p.y), ...span('y'), most);
  /** What crosses each lane of the grid, once: the lanes are few and each one is walked many times. */
  const rows: (Lane | undefined)[] = Array.from({ length: Y.length });
  const columns: (Lane | undefined)[] = Array.from({ length: X.length });
  return { X, Y, laneOf: (isRow, n) => ((isRow ? rows : columns)[n] ??= laneAt(isRow, (isRow ? Y[n] : X[n]) as number, isRow ? X : Y, scene)) };
}

function roomFor(total: number): { best: Float64Array; back: Int32Array } {
  if (bestRoom.length < total) {
    bestRoom = new Float64Array(total);
    backRoom = new Int32Array(total);
  }
  return { best: bestRoom.fill(Infinity, 0, total), back: backRoom };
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
  const must = [a, ...stops];
  const { X, Y, laneOf } = gridOf(must, [(a.x + b.x) / 2, (a.y + b.y) / 2], { walls: [...obstacles, ...own], others, near, rails, gap, crossing: COST.crossing });
  const [w, h] = [X.length, Y.length];
  const at = (i: number, j: number): Point => ({ x: X[i] as number, y: Y[j] as number });
  const place = (p: Point): [number, number] => [X.findIndex((v) => Math.abs(v - p.x) < 0.0101), Y.findIndex((v) => Math.abs(v - p.y) < 0.0101)];
  const cells = w * h;
  const total = cells * stops.length * 4;
  const { best, back } = roomFor(total);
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
  heap.clear();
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
    const value = heap.pop();
    const { rank } = heap;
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

/** The least turns from each place around the goal (left, level or right of it; above, level or below) and each way, to arrive going `last`. */
function turnsTo(last: number): Uint8Array {
  const [half, side] = [4, 9];
  const turns = new Uint8Array(side * side * 4).fill(255);
  const key = (x: number, y: number, way: number): number => ((y + half) * side + x + half) * 4 + way;
  let now: [number, number, number][] = [[0, 0, last]];
  turns[key(0, 0, last)] = 0;
  // Backwards from the goal: a run costs nothing, a turn costs one.
  for (let n = 0; now.length > 0; n++) {
    const later: [number, number, number][] = [];
    for (let k = 0; k < now.length; k++) {
      const [x, y, way] = now[k] as [number, number, number];
      if (turns[key(x, y, way)] !== n) continue;
      const d = WAYS[way] as Point;
      const [px, py] = [x - d.x, y - d.y];
      const isIn = Math.abs(px) <= half && Math.abs(py) <= half;
      for (let before = 0; before < 4; before++) {
        if (before === (way + 2) % 4) continue;
        const cost = before === way ? 0 : 1;
        const places: [number, number][] = [...(isIn ? [[px, py] as [number, number]] : []), ...(x === 0 && y === 0 ? [[0, 0] as [number, number]] : [])];
        for (const [qx, qy] of places) {
          const at = key(qx, qy, before);
          if ((turns[at] as number) <= n + cost) continue;
          turns[at] = n + cost;
          (cost === 0 ? now : later).push([qx, qy, before]);
        }
      }
    }
    now = later;
  }
  const table = new Uint8Array(36);
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (let way = 0; way < 4; way++) table[((y + 1) * 3 + x + 1) * 4 + way] = turns[key(2 * x, 2 * y, way)] as number;
  return table;
}
const TURNS = [0, 1, 2, 3].map(turnsTo);

export interface ManyEnd extends RouteEnd {
  /** What it costs to use this end. */
  extra: number;
}
export interface ManyTask extends Omit<RouteTask, 'from' | 'to' | 'via'> {
  froms: readonly ManyEnd[];
  tos: readonly ManyEnd[];
  /** What each unit beside or over another line costs. */
  shared?: number;
  /** What a crossing costs; `COST.crossing` when it is not set. */
  crossing?: number;
  /** What a turn costs; `COST.bend` when it is not set. */
  bend?: number;
  tight?: Tight;
  /** How many ways are wanted, each one to another end. */
  most: number;
}

/** A way, with the places of its ends in the lists, and what it costs with its stubs and extras. */
export interface ManyRoute {
  points: Point[];
  from: number;
  to: number;
  cost: number;
}

/** The cheapest ways from any of some ends to any of others, in one search. */
export function findRoutes({ froms, tos, obstacles, others: drawn, gap, near = [], rails = [], own = [], work, under = Infinity, crossing = COST.crossing, most, shared, tight, limit = LIMIT, bend = COST.bend }: ManyTask): ManyRoute[] {
  const others = drawn.map((line) => simplified(line));
  const out = ({ point, normal, stub }: RouteEnd): Point => ({ x: point.x + normal.x * stub, y: point.y + normal.y * stub });
  const open = (ends: readonly ManyEnd[]): { end: ManyEnd; at: Point; n: number }[] => ends.map((end, n) => ({ end, at: out(end), n })).filter(({ end, at }) => !obstacles.some((o) => inside(o, end.point, at)));
  const [starts, goals] = [open(froms), open(tos)];
  if (starts.length === 0 || goals.length === 0) return [];
  const must = [...starts, ...goals].map(({ at }) => at);
  const middle = (key: Axis): number => (Math.min(...must.map((p) => p[key])) + Math.max(...must.map((p) => p[key]))) / 2;
  const { X, Y, laneOf } = gridOf(must, [middle('x'), middle('y')], { walls: [...obstacles, ...own], others, near, rails, gap, crossing, shared, tight, most: MOST_OF_MANY });
  const [w, h] = [X.length, Y.length];
  const total = w * h * 4;
  const { best, back } = roomFor(total);
  /** The least that is left from each corner to any end. */
  const guesses = new Float64Array(total).fill(-1);
  const wayOf = (n: Point): number => WAYS.findIndex((d) => d.x === Math.round(n.x) && d.y === Math.round(n.y));
  /** The corner of a place, or -1 when it is in none, as one that is not a finite number. */
  const place = (p: Point): number => {
    const i = X.findIndex((v) => Math.abs(v - p.x) < 0.0101);
    const j = Y.findIndex((v) => Math.abs(v - p.y) < 0.0101);
    return i < 0 || j < 0 ? -1 : j * w + i;
  };
  const isPlaced = ({ end, at }: { end: ManyEnd; at: Point }): boolean => place(at) >= 0 && wayOf(end.normal) >= 0;
  const ends = goals.filter(isPlaced).map(({ end, at, n }) => {
    const last = (wayOf(end.normal) + 2) % 4;
    return { n, last, x: at.x, y: at.y, cell: place(at), extra: end.extra + end.stub, turns: TURNS[last] as Uint8Array };
  });
  const guess = (key: number): number => {
    const known = guesses[key] as number;
    if (known >= 0) return known;
    const way = key & 3;
    const cell = key >> 2;
    const [x, y] = [X[cell % w] as number, Y[(cell / w) | 0] as number];
    let least = Infinity;
    for (const g of ends) {
      const dx = x - g.x;
      const dy = y - g.y;
      const sx = dx > 0.02 ? 2 : dx < -0.02 ? 0 : 1;
      const sy = dy > 0.02 ? 2 : dy < -0.02 ? 0 : 1;
      least = Math.min(least, Math.abs(dx) + Math.abs(dy) + bend * (g.turns[(sy * 3 + sx) * 4 + way] as number) + g.extra);
    }
    return (guesses[key] = least);
  };
  heap.clear();
  const reach = (key: number, cost: number, before: number): void => {
    if (cost >= (best[key] as number) - 1e-9) return;
    const rank = cost + guess(key);
    // Also out when it is not a number.
    if (!(rank < under)) return;
    best[key] = cost;
    back[key] = before;
    heap.push(rank, key);
  };
  for (const { end, at, n } of starts.filter(isPlaced)) reach(place(at) * 4 + wayOf(end.normal), end.extra + end.stub, -1 - n);
  const found: ManyRoute[] = [];
  const done = new Set<number>();
  let looked = 0;
  while (heap.size > 0) {
    const value = heap.pop();
    const { rank } = heap;
    if (value >= total) {
      const g = ends[value - total] as (typeof ends)[number];
      if (done.has(g.n)) continue;
      done.add(g.n);
      const points: Point[] = [(tos[g.n] as ManyEnd).point];
      let k = g.cell * 4 + g.last;
      while (k >= 0) {
        const c = k >> 2;
        points.push({ x: X[c % w] as number, y: Y[(c / w) | 0] as number });
        k = back[k] as number;
      }
      const from = -1 - k;
      points.push((froms[from] as ManyEnd).point);
      found.push({ points: simplified(points.reverse()), from, to: g.n, cost: rank });
      if (found.length >= most || done.size === ends.length) return found;
      continue;
    }
    const spent = best[value] as number;
    if (rank > spent + guess(value) + 1e-6) continue;
    const way = value & 3;
    const cell = value >> 2;
    const i = cell % w;
    const j = (cell / w) | 0;
    if (work) work.corners++;
    if (++looked > limit) return found;
    for (let e = 0; e < ends.length; e++) {
      const g = ends[e] as (typeof ends)[number];
      if (g.cell !== cell) continue;
      if (way === g.last) heap.push(spent + g.extra, total + e);
      else if (way !== (g.last + 2) % 4) reach(cell * 4 + g.last, spent + bend, value);
    }
    for (let next = 0; next < 4; next++) {
      if (next === (way + 2) % 4) continue;
      const isRow = next % 2 === 0;
      const by = next < 2 ? 1 : -1;
      const ni = isRow ? i + by : i;
      const nj = isRow ? j : j + by;
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const step = laneOf(isRow, isRow ? j : i)[Math.min(isRow ? i : j, isRow ? ni : nj)] as number;
      if (step !== Infinity) reach((nj * w + ni) * 4 + next, spent + (next === way ? 0 : bend) + step, value);
    }
  }
  return found;
}

/** The price of each step of a lane, from one corner of the grid to the next one; `Infinity` through a wall. */
type Lane = Float64Array;

/** What a lane costs: `along` are the places of the grid on it. */
function laneAt(isRow: boolean, at: number, along: readonly number[], { walls, others, near, rails, crossing, shared, tight }: Scene): Lane {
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
  const over = (boxes: readonly Box[], price: (length: number) => number): void => {
    for (const b of boxes) {
      const [lo, hi, start, end] = isRow ? [b.y, bottom(b), b.x, right(b)] : [b.x, right(b), b.y, bottom(b)];
      if (at > lo + 1e-6 && at < hi - 1e-6) add(start, end, price);
    }
  };
  over(walls, () => Infinity);
  over(near, () => COST.near);
  if (tight) over(tight.boxes, (length) => tight.cost * length);
  const p = isRow ? { x: along[0] as number, y: at } : { x: at, y: along[0] as number };
  const q = isRow ? { x: along.at(-1) as number, y: at } : { x: at, y: along.at(-1) as number };
  for (const line of others) {
    for (let i = 1; i < line.length; i++) {
      const [c, d] = [line[i - 1] as Point, line[i] as Point];
      const [c0, d0, c1, d1] = isRow ? [c.y, d.y, c.x, d.x] : [c.x, d.x, c.y, d.y];
      if (shared !== undefined && Math.abs(c0 - d0) < 1e-6) {
        // Two lines this near are seen as one.
        if (Math.abs(c0 - at) < 4) add(Math.min(c1, d1), Math.max(c1, d1), (length) => shared * length);
        continue;
      }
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
          lane[n] = (lane[n] as number) + crossing;
          break;
        }
      }
    }
  }
  for (const rail of rails) {
    if (besideOf(p, q, rail, FRAME_ROOM) <= 0) continue;
    const [lo, hi] = isRow ? [rail[0].x, rail[1].x] : [rail[0].y, rail[1].y];
    add(Math.min(lo, hi), Math.max(lo, hi), (length) => COST.shared * length);
  }
  return lane;
}
