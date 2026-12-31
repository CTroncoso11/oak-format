import { rotatedCorners, rotatePoint } from '../geometry-rotation.js';
import { fanOf, FIGURE_END } from './figure-ends.js';
import { center, grown, overlaps, type Box, type Point, type Size, type Axis } from './geometry.js';
import { BoxGrid, spanOf } from './grid.js';
import { footprint, footprints, innerReach, landEnds, landing, straightLanding, targetOf, turnIn, type Turn, type Turns } from './turn.js';
import { clean, horizontalSide, LABEL_GAP, labelBoxAt, labelSides, manualPoints, NORMAL, pointAlong, STUB } from './route-manual.js';
import { tenths } from '../round.js';

/** Same values as `EdgeRoute` in the spec; kept local so the browser can import the router alone. */
export type RouteStyle = 'ortho' | 'curved' | 'straight';

/** Same values as `EdgeSide` in the spec. */
export type Side = 'left' | 'right' | 'top' | 'bottom';

export interface LayoutEdgeIn {
  id: string;
  from: string;
  to: string;
  label?: Size;
  /** The label keeps off the line also where it slants or bends: a wide one would cover it. */
  clear?: true;
  /** Pixels that each side of a wide line takes beyond one of the usual width: the labels of the others keep off them. */
  side?: number;
  /** Pixels that a box leaves for the heads of its loop, when the usual ones are few. */
  loop?: number;
  /** Missing means `ortho`. */
  route?: RouteStyle;
  /** Points the line passes through (manual routing). */
  via?: Point[];
  /** Side of the `from` node. */
  exit?: Side;
  /** Side of the `to` node. */
  enter?: Side;
  /** Where on that side the line ends, from 0 to 1, when it has its own place there. */
  exitAt?: number;
  enterAt?: number;
  /** Label position as a share (0..1) of the line length. */
  labelAt?: number;
}

export interface LaidEdge {
  id: string;
  points: Point[];
  label?: Box;
}

/** Everything the router needs, serialisable so the editor can re-route live while dragging. */
export interface RouteContext {
  edges: LayoutEdgeIn[];
  /** The unrotated box of each element. */
  leaves: Record<string, Box>;
  obstacles: { box: Box; members: string[] }[];
  centered: string[];
  /** The leaves that are turned; missing when none is. */
  turns?: Turns;
  /** What the last look at the lines keeps in mind, for who lays them again. */
  tidy?: TidyRoom;
}

export interface TidyRoom {
  /** The boxes that hold others: a line crosses their borders and does not run along them. */
  frames?: Box[];
  /** The texts of those boxes. */
  titles?: Box[];
  /** Lines whose ends have a place of their own, such as the row of an endpoint. */
  fixed?: string[];
  /** The outlines of the pieces that are not boxes, for the ends that do not touch them. */
  outlines?: Turns;
}

export interface Obstacle {
  box: Box;
  members: Set<string>;
}

export const CLEARANCE = 10;
const SELF_CLEARANCE = 3;
const BEND_COST = 28;
const HIT_COST = 10_000;
const NEAR_COST = 400;
const HARD_MARGIN = 2;
const ALIGN = 14;

export const OPPOSITE: Record<Side, Side> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

/** The side of `s` that faces `t`; the editor uses it too, so its previews match the router. */
export function facing(s: Box, t: Box): Side {
  const gapX = t.x >= s.x + s.width ? t.x - (s.x + s.width) : s.x >= t.x + t.width ? s.x - (t.x + t.width) : -1;
  const gapY = t.y >= s.y + s.height ? t.y - (s.y + s.height) : s.y >= t.y + t.height ? s.y - (t.y + t.height) : -1;
  const sc = center(s);
  const tc = center(t);
  if (gapX < 0 && gapY < 0) return Math.abs(tc.x - sc.x) >= Math.abs(tc.y - sc.y) ? (tc.x > sc.x ? 'right' : 'left') : tc.y > sc.y ? 'bottom' : 'top';
  if (gapX >= gapY) return tc.x > sc.x ? 'right' : 'left';
  return tc.y > sc.y ? 'bottom' : 'top';
}

interface Body {
  box: Box;
  turn: Turn | undefined;
}

const inwardOf = (side: Side): Point => NORMAL[OPPOSITE[side]];

interface End {
  node: string;
  side: Side;
  order: number;
  point: Point;
  fixed?: boolean;
  /** Nothing moves it along its side: it is at a port. */
  docked?: boolean;
}

/** What a side of a node offers to its lines: a box as long as the node, but along the side only as big as its figure, when its text goes under it. */
export interface Face extends Box {
  /** What the lines leave free at each end of the side when they look for a straight way. */
  free: number;
}
type Faces = (node: string, side: Side) => Face | undefined;

const SIDE_END = 6;

export function faceOf(b: Box, side: Side, turn: Turn | undefined): Face {
  if (!turn?.figure || side === 'bottom') return { ...b, free: SIDE_END };
  const { x, y, width, height } = targetOf(b, turn);
  return horizontalSide(side) ? { ...b, y, height, free: height * FIGURE_END } : { ...b, x, width, free: width * FIGURE_END };
}

export function sidePoint(b: Box, side: Side, offset: number): Point {
  const c = center(b);
  if (side === 'left') return { x: b.x, y: c.y + offset };
  if (side === 'right') return { x: b.x + b.width, y: c.y + offset };
  if (side === 'top') return { x: c.x + offset, y: b.y };
  return { x: c.x + offset, y: b.y + b.height };
}

const sideOfWay = ({ x, y }: Point): Side => (Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'top' : 'bottom');

/** The circle of a port, with its edge: its line ends there, so the head is seen whole. */
export const PORT_R = 4;
const PORT_ROOM = PORT_R + 1;

/** What a line runs straight in front of a port, so its head and its corner are clear of the box. */
const RUN_UP = 18;

/** A route between ports. One that turns too close to a port starts farther from it. */
function withRunUp(s: End, t: End, routeOf: (s: End, t: End, room?: { s: number; t: number }) => Point[]): Point[] {
  const points = routeOf(s, t);
  if (points.length < 3) return points;
  const run = (a: Point | undefined, b: Point | undefined): number => (a && b ? Math.abs(b.x - a.x) + Math.abs(b.y - a.y) : RUN_UP);
  const isClose = (end: End, ...ends: [Point | undefined, Point | undefined]): boolean => end.docked === true && run(...ends) < RUN_UP;
  const [atStart, atEnd] = [isClose(s, points[0], points[1]), isClose(t, points.at(-1), points.at(-2))];
  if (!atStart && !atEnd) return points;
  const farther = (end: End): End => ({ ...end, point: { x: end.point.x + NORMAL[end.side].x * RUN_UP, y: end.point.y + NORMAL[end.side].y * RUN_UP } });
  // Without coming back to the box by its side.
  const inner = routeOf(atStart ? farther(s) : s, atEnd ? farther(t) : t, { s: atStart ? RUN_UP - 1 : SELF_CLEARANCE, t: atEnd ? RUN_UP - 1 : SELF_CLEARANCE });
  return clean([...(atStart ? [s.point] : []), ...inner, ...(atEnd ? [t.point] : [])]);
}

function clearOfPorts(points: Point[], isStart = false, isEnd = false): Point[] {
  const shorten = (line: Point[]): Point[] => {
    const [a, b, ...rest] = line;
    if (!a || !b) return line;
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    return long <= 2 * PORT_ROOM ? line : [{ x: a.x + ((b.x - a.x) * PORT_ROOM) / long, y: a.y + ((b.y - a.y) * PORT_ROOM) / long }, b, ...rest];
  };
  const from = isStart ? shorten(points) : points;
  return isEnd ? shorten([...from].reverse()).reverse() : from;
}

/** The place of a port on the box as it was before it is turned. */
export function portPoint(b: Box, side: Side, along: number, turn?: Turn): Point {
  const face = faceOf(b, side, turn);
  return sidePoint(face, side, (along - 0.5) * (horizontalSide(side) ? face.height : face.width));
}

/** The end of a line at a port: on the edge of the room that the turned box takes, in front of it. */
function portEnd(box: Box, side: Side, along: number, turn: Turn | undefined): { side: Side; point: Point } {
  const p = portPoint(box, side, along, turn);
  if (!turn || turn.angle === 0) return { side, point: p };
  const at = rotatePoint(p, center(box), turn.angle);
  const way = sideOfWay(rotatePoint(NORMAL[side], { x: 0, y: 0 }, turn.angle));
  const edge = sidePoint(footprint(box, turn), way, 0);
  return { side: way, point: horizontalSide(way) ? { x: edge.x, y: Math.round(at.y) } : { x: Math.round(at.x), y: edge.y } };
}

/** The end of a line at a port. The lines of a port have the same `port`. */
export interface Dock {
  side: Side;
  point: Point;
  port: string;
}

/** What a line can come off the middle of a port and still be seen in its circle. */
const OFF_PORT = 3;

/**
 * The ends of the lines that go to ports. When two ports that look at each other are almost at one height, their line goes straight
 * by the middle and not with a tiny step; a port with more lines keeps them all in its centre.
 */
export function docksOf(edges: readonly LayoutEdgeIn[], bodies: ReadonlyMap<string, Box>, turns: Turns | undefined): Map<string, { s?: Dock; t?: Dock }> {
  const at = (id: string, side: Side | undefined, along: number | undefined): Dock | undefined => {
    const box = bodies.get(id);
    return box && side !== undefined && along !== undefined ? { ...portEnd(box, side, along, turnIn(turns, id)), port: JSON.stringify([id, side, along]) } : undefined;
  };
  const docks = new Map<string, { s?: Dock; t?: Dock }>();
  const lines = new Map<string, number>();
  for (const e of edges) {
    const [s, t] = [at(e.from, e.exit, e.exitAt), at(e.to, e.enter, e.enterAt)];
    for (const dock of [s, t]) if (dock) lines.set(dock.port, (lines.get(dock.port) ?? 0) + 1);
    if (s || t) docks.set(e.id, { ...(s ? { s } : {}), ...(t ? { t } : {}) });
  }
  for (const e of edges) {
    const { s, t } = docks.get(e.id) ?? {};
    if (!s || !t || (e.route ?? 'ortho') !== 'ortho' || (e.via?.length ?? 0) > 0 || t.side !== OPPOSITE[s.side]) continue;
    const axis = horizontalSide(s.side) ? 'y' : 'x';
    const free = [s, t].filter(({ port }) => lines.get(port) === 1);
    const level = free.length === 2 ? Math.round((s.point[axis] + t.point[axis]) / 2) : free[0] === s ? t.point[axis] : s.point[axis];
    if (free.length === 0 || s.point[axis] === t.point[axis] || free.some(({ point }) => Math.abs(point[axis] - level) > OFF_PORT)) continue;
    for (const dock of free) dock.point = { ...dock.point, [axis]: level };
  }
  return docks;
}

/** A place in front of a port where its line starts, beside its circle. */
export const besidePort = ({ side, point }: Dock): Point => ({ x: point.x + NORMAL[side].x * PORT_ROOM, y: point.y + NORMAL[side].y * PORT_ROOM });

const byText = (a: string, b: string): number => Number(a > b) - Number(a < b);

/**
 * Opens the ends of each side like a fan around its middle, in the order of what they go to, so that the lines do not cross
 * there. An end that is alone, or on a node of `centered`, stays in the middle.
 */
function openFans(ends: End[], faces: Faces, centered: Set<string>): void {
  const sorted = ends.filter(({ node, docked }) => !docked && !centered.has(node)).sort((a, b) => byText(a.node, b.node) || byText(a.side, b.side) || a.order - b.order);
  let first = 0;
  sorted.forEach(({ node, side }, last) => {
    const next = sorted[last + 1];
    if (next?.node === node && next.side === side) return;
    const fan = sorted.slice(first, last + 1);
    first = last + 1;
    const box = faces(node, side);
    if (!box || fan.length === 1) return;
    const offsets = fanOf(fan.length, horizontalSide(side) ? box.height : box.width);
    fan.forEach((end, i) => {
      end.point = sidePoint(box, side, offsets[i] ?? 0);
    });
  });
}

function segmentHits(a: Point, b: Point, r: Box): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  return maxX > r.x && minX < r.x + r.width && maxY > r.y && minY < r.y + r.height;
}

/** Whether the segment itself goes into the box, not only the upright box around it. */
function segmentMeets(a: Point, b: Point, r: Box): boolean {
  const sides = rotatedCorners(r, 0).map((p) => Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)));
  return segmentHits(a, b, r) && new Set(sides).size > 1;
}

function length(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Point;
    const b = points[i] as Point;
    total += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
  }
  return total;
}

const CROSS = { x: 'y', y: 'x' } as const;
const SIZE = { x: 'width', y: 'height' } as const;

/** What a line keeps off: inside `box` it is too near, inside `core` it goes through the thing itself. */
interface Wall extends Obstacle {
  core: Box;
}

/** Where a lane goes into a wall and into its core. */
interface Stop {
  wall: Wall;
  from: number;
  to: number;
  coreFrom: number;
  coreTo: number;
}

/** The stops, in a stable order, of a lane: the straight way along the whole drawing at one x (`axis` is `x`) or at one y. */
type Lanes = (axis: Axis, at: number) => Stop[];

/** Farther than any drawing. */
const FAR = Number.MAX_VALUE / 2;

/** The point of a lane at this place of it. */
const spot = (axis: Axis, at: number, along: number): Point => (axis === 'x' ? { x: at, y: along } : { x: along, y: at });

/** The detours of a line, and those of its neighbours, come back to the same few lanes. */
function remembered(lanes: Lanes): Lanes {
  const known = { x: new Map<number, Stop[]>(), y: new Map<number, Stop[]>() };
  return (axis, at) => {
    let stops = known[axis].get(at);
    if (!stops) {
      stops = lanes(axis, at);
      known[axis].set(at, stops);
    }
    return stops;
  };
}

const holds = (b: Box, axis: Axis, at: number): boolean => at > b[axis] && at < b[axis] + b[SIZE[axis]];

function stopsOf(walls: Wall[], axis: Axis, at: number): Stop[] {
  const along = CROSS[axis];
  const stops: Stop[] = [];
  for (const wall of walls) {
    const { box, core } = wall;
    if (!holds(box, axis, at)) continue;
    const coreFrom = holds(core, axis, at) ? core[along] : Infinity;
    stops.push({ wall, from: box[along], to: box[along] + box[SIZE[along]], coreFrom, coreTo: core[along] + core[SIZE[along]] });
  }
  return stops;
}

/** Whether a lane goes into the stop between two places, the lower one first. */
const meets = (s: Stop, from: number, to: number): boolean => to > s.from && from < s.to;

/** What a line pays for the stops between two places of a lane, in any order. */
function toll(stops: Stop[], a: number, b: number): number {
  const from = Math.min(a, b);
  const to = Math.max(a, b);
  let cost = 0;
  for (const s of stops) if (meets(s, from, to)) cost += to > s.coreFrom && from < s.coreTo ? HIT_COST : NEAR_COST;
  return cost;
}

/** Each run of an orthogonal line: the stops of its lane, and the two places of the lane that it joins, the lower one first. */
const runsOf = (line: Point[], lanes: Lanes): { stops: Stop[]; from: number; to: number }[] =>
  line.slice(1).map((b, i) => {
    const a = line[i] as Point;
    const axis = a.x === b.x ? 'x' : 'y';
    const cross = CROSS[axis];
    return { stops: lanes(axis, a[axis]), from: Math.min(a[cross], b[cross]), to: Math.max(a[cross], b[cross]) };
  });

/** The walls that a line meets, in the order of the line, each one once. */
function wallsOn(line: Point[], lanes: Lanes): Wall[] {
  const met = runsOf(line, lanes).flatMap(({ stops, from, to }) => stops.filter((s) => meets(s, from, to)));
  return [...new Set(met.map(({ wall }) => wall))];
}

/** A lane beside a wall, as a part of a line from `a` to `b`. */
interface Detour {
  axis: Axis;
  at: number;
  stops: Stop[];
  /** What the line pays to come to the lane straight from `a`, and to go on from it straight to `b`. */
  before: number;
  after: number;
  /** Whether `a`, or `b`, is on the lane once drawn. */
  atStart: boolean;
  atEnd: boolean;
  /** The least length along `axis` of a line that comes to the lane. */
  span: number;
}

interface Route {
  points: Point[];
  /** The line between its two stubs, before its runs are merged. */
  inner: Point[];
  cost: number;
}

/** How far apart two places are once drawn, in whole units. */
const apart = (p: number, q: number): number => Math.abs(Math.round(p) - Math.round(q));

/** Rounds of detours for a line that meets walls, the walls that a round goes around, and how far beside them it passes. */
const ROUNDS = 3;
const MOST_WALLS = 6;
const BESIDE = 1;

/**
 * The cheapest of a few simple lines; while it meets walls, also of the lines beside those walls. Of two that cost the same
 * the first one stays, so the order of the tries is a part of how the saved diagrams look.
 */
function routeOne(s: End, t: End, lanes: Lanes): Route {
  const stub = ({ point, side }: End): Point => ({ x: point.x + NORMAL[side].x * STUB, y: point.y + NORMAL[side].y * STUB });
  const a = stub(s);
  const b = stub(t);
  let best: Route = { points: [], inner: [], cost: Infinity };
  const offer = (...corners: Point[]): void => {
    const inner = [a, ...corners, b];
    const points = clean([s.point, ...inner, t.point]);
    const drawn = length(points) + Math.max(0, points.length - 2) * BEND_COST;
    if (drawn >= best.cost) return;
    const cost = runsOf(inner, lanes).reduce((sum, { stops, from, to }) => sum + toll(stops, from, to), drawn);
    if (cost < best.cost) best = { points, inner, cost };
  };
  const along = (axis: Axis, at: number): void => offer(spot(axis, at, a[CROSS[axis]]), spot(axis, at, b[CROSS[axis]]));

  const out: Axis = horizontalSide(s.side) ? 'x' : 'y';
  if (horizontalSide(s.side) === horizontalSide(t.side)) along(out, (a[out] + b[out]) / 2);
  offer({ x: b.x, y: a.y });
  offer({ x: a.x, y: b.y });

  const detoursOf = (walls: Wall[], axis: Axis): Detour[] => {
    const cross = CROSS[axis];
    const start = lanes(cross, a[cross]);
    const end = lanes(cross, b[cross]);
    return walls
      .flatMap(({ box }) => [box[axis] - BESIDE, box[axis] + box[SIZE[axis]] + BESIDE])
      .map((at) => ({
        axis,
        at,
        stops: lanes(axis, at),
        before: toll(start, a[axis], at),
        after: toll(end, at, b[axis]),
        atStart: apart(at, a[axis]) === 0,
        atEnd: apart(at, b[axis]) === 0,
        span: apart(s.point[axis], at) + apart(at, t.point[axis]),
      }));
  };
  const straight = apart(s.point.x, t.point.x) + apart(s.point.y, t.point.y);
  /**
   * Along the first lane to the second one, and along that one to the end; only when that may be cheaper. A line that starts
   * on the second lane, or ends on the first one, is folded: it may not come to where they cross.
   */
  const turn = (first: Detour, second: Detour): void => {
    const folded = second.atStart || first.atEnd;
    const least = (folded ? straight : first.span + second.span) + first.before + second.after;
    if (least >= best.cost) return;
    if (least + toll(first.stops, a[second.axis], second.at) + toll(second.stops, first.at, b[first.axis]) >= best.cost) return;
    offer(spot(first.axis, first.at, a[second.axis]), spot(first.axis, first.at, second.at), spot(second.axis, second.at, b[first.axis]));
  };
  for (let round = 0; round < ROUNDS; round++) {
    const previous = best;
    const walls = wallsOn(best.inner, lanes).slice(0, MOST_WALLS);
    const xs = detoursOf(walls, 'x');
    const ys = detoursOf(walls, 'y');
    for (const lane of [...xs, ...ys]) if (straight + lane.before + lane.after < best.cost) along(lane.axis, lane.at);
    for (const x of xs) {
      for (const y of ys) {
        turn(x, y);
        turn(y, x);
      }
    }
    if (best === previous) break;
  }
  return best;
}

export const SIDES: Side[] = ['left', 'right', 'top', 'bottom'];

/**
 * Orthogonal route; when its sides force it through a node, every other pair of sides is tried from the side centres.
 * A side the user fixed is kept. `others`: the lanes without the walls that hold one of the ends.
 */
function orthoRoute(s: End, t: End, others: Lanes, sBox: Box, tBox: Box, faces: Faces, room = { s: SELF_CLEARANCE, t: SELF_CLEARANCE }): Point[] {
  const own = ([[sBox, room.s], [tBox, room.t]] as const).map(([b, clear]): Wall => {
    const box = grown(b, clear);
    return { box, core: box, members: new Set() };
  });
  const lanes = remembered((axis, at) => [...others(axis, at), ...stopsOf(own, axis, at)]);
  let best = routeOne(s, t, lanes);
  if (best.cost < HIT_COST) return best.points;
  const moved = (e: End, box: Box, side: Side): End => (e.fixed ? e : { ...e, side, point: sidePoint(faces(e.node, side) ?? box, side, 0) });
  for (const ss of s.fixed ? [s.side] : SIDES) {
    for (const ts of t.fixed ? [t.side] : SIDES) {
      if (ss === s.side && ts === t.side) continue;
      const alt = routeOne(moved(s, sBox, ss), moved(t, tBox, ts), lanes);
      if (alt.cost < best.cost) best = alt;
    }
  }
  return best.points;
}

const CURVE_STEPS = 20;

/** Cubic Bézier that leaves and enters along the side normals, sampled into a dense polyline every consumer can draw. */
function curveRoute(s: End, t: End): Point[] {
  const p = s.point;
  const q = t.point;
  const k = Math.min(160, Math.max(30, Math.hypot(q.x - p.x, q.y - p.y) * 0.45));
  const c1 = { x: p.x + NORMAL[s.side].x * k, y: p.y + NORMAL[s.side].y * k };
  const c2 = { x: q.x + NORMAL[t.side].x * k, y: q.y + NORMAL[t.side].y * k };
  const out: Point[] = [];
  for (let i = 0; i <= CURVE_STEPS; i++) {
    const u = i / CURVE_STEPS;
    const v = 1 - u;
    const a = v * v * v;
    const b = 3 * v * v * u;
    const c = 3 * v * u * u;
    const d = u * u * u;
    out.push({ x: tenths(a * p.x + b * c1.x + c * c2.x + d * q.x), y: tenths(a * p.y + b * c1.y + c * c2.y + d * q.y) });
  }
  return out;
}

/** `target`: what the loop touches. `reach`: how far from the centre of a turned box the loop may touch it. `loop`: as in `LayoutEdgeIn`. */
function selfLoop(b: Box, target: Box, reach?: number, loop = 0): Point[] {
  const right = b.x + b.width;
  const far = { x: right + Math.max(28, loop), y: b.y - Math.max(22, loop) };
  const sx = reach === undefined ? target.x + target.width * 0.75 : Math.round(center(b).x + reach);
  const sy = reach === undefined ? target.y + target.height / 2 : Math.round(center(b).y - reach);
  return [
    { x: right, y: sy },
    { x: far.x, y: sy },
    far,
    { x: sx, y: far.y },
    { x: sx, y: b.y },
  ];
}

/** Both ends of a straight line, on the bodies instead of the footprints: they aim at the middle of the turned ones. */
function straightEnds(s: End, t: End, via: Point[], bodies: { s: Body; t: Body }): [Point, Point] {
  const aimOf = (e: End, { box, turn }: Body): Point => {
    // From below, a line goes to the text under a figure.
    if (!turn || (turn.figure && e.side === 'bottom')) return e.point;
    if (e.fixed) return landing(e.point, inwardOf(e.side), box, turn);
    const target = targetOf(box, turn);
    const c = center(target);
    const most = innerReach(target);
    const near = (v: number, mid: number): number => Math.min(mid + most, Math.max(mid - most, v));
    return horizontalSide(e.side) ? { x: c.x, y: near(e.point.y, c.y) } : { x: near(e.point.x, c.x), y: c.y };
  };
  const aims = { s: aimOf(s, bodies.s), t: aimOf(t, bodies.t) };
  const end = (e: End, { box, turn }: Body, aim: Point, from: Point): Point => (turn && !e.fixed ? straightLanding(from, aim, box, turn) : aim);
  return [end(s, bodies.s, aims.s, via[0] ?? aims.t), end(t, bodies.t, aims.t, via[via.length - 1] ?? aims.s)];
}

export interface Segment {
  a: Point;
  b: Point;
}

const segLength = (g: Segment): number => Math.abs(g.b.x - g.a.x) + Math.abs(g.b.y - g.a.y);

/** Where a label may go: beside the longest straight runs (or the middle of a curve), nearest spots first, then farther rings. */
export function* labelSpots(points: Point[], size: Size, route: RouteStyle, clearOf?: RouteStyle): Generator<{ spot: Point; seg: Segment }> {
  const segs: Segment[] =
    route === 'curved' ? [{ a: pointAlong(points, 0.4), b: pointAlong(points, 0.6) }] : points.slice(1).map((b, i) => ({ a: points[i] as Point, b }));
  const sorted = [...segs].sort((x, y) => segLength(y) - segLength(x));
  for (let ring = 0; ring < 4; ring++) {
    for (const seg of sorted) {
      const { a, b } = seg;
      for (const share of [0.5, 0.3, 0.7]) {
        const at = { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
        const { vertical, before, after } = labelSides({ at, a, b }, size, points, clearOf);
        if (vertical) {
          const step = ring * (size.width + LABEL_GAP);
          yield { seg, spot: { x: at.x + LABEL_GAP + after + step, y: at.y - size.height / 2 } };
          yield { seg, spot: { x: at.x - LABEL_GAP - before - size.width - step, y: at.y - size.height / 2 } };
        } else {
          const step = ring * (size.height + LABEL_GAP);
          yield { seg, spot: { x: at.x - size.width / 2, y: at.y - size.height - LABEL_GAP - before - step } };
          yield { seg, spot: { x: at.x - size.width / 2, y: at.y + LABEL_GAP + after + step } };
        }
      }
    }
  }
}

const LABEL_ROOM = 2;

const segmentsOf = ({ points }: LaidEdge): Segment[] => points.slice(1).map((b, i) => ({ a: points[i] as Point, b }));

/**
 * Labels go after every edge is routed, so each one can avoid nodes, the labels already placed and the lines of the
 * other edges. A spot that only crosses a line is kept as a second choice; the first spot is the last resort.
 * `all`: the edges that take room, when only the labels of some of them are placed again.
 */
function placeLabels(edges: LayoutEdgeIn[], laid: Map<string, LaidEdge>, nodes: Box[], all?: LayoutEdgeIn[]): void {
  const crosses = all ? segmentMeets : segmentHits;
  const nodeGrid = new BoxGrid<Box>((b) => b);
  nodes.forEach((b) => nodeGrid.add(b));
  const placed = new BoxGrid<Box>((b) => b);
  const lineGrid = new BoxGrid<{ edge: string; seg: Segment; side: number }>(({ seg, side }) => grown(spanOf(seg.a, seg.b), side));
  const sides = new Map((all ?? edges).map(({ id, side }) => [id, side ?? 0]));
  const segments = new Map<string, Segment[]>();
  for (const [id, e] of laid) {
    const list = segmentsOf(e);
    segments.set(id, list);
    for (const seg of list) lineGrid.add({ edge: id, seg, side: sides.get(id) ?? 0 });
  }
  const pinnedFirst = [...edges.filter((e) => e.labelAt !== undefined), ...edges.filter((e) => e.labelAt === undefined)];
  for (const e of pinnedFirst) {
    const done = laid.get(e.id);
    if (!e.label || !done || done.points.length < 2) continue;
    const size = e.label;
    const route = e.route ?? 'ortho';
    const clearOf = e.clear && route;
    if (e.labelAt !== undefined) {
      const label = labelBoxAt(done.points, e.labelAt, size, clearOf);
      placed.add(label);
      laid.set(e.id, { ...done, label });
      continue;
    }
    const own = e.route === 'curved' ? [] : (segments.get(e.id) ?? []);
    let first: Box | undefined;
    let second: Box | undefined;
    let best: Box | undefined;
    for (const { spot, seg } of labelSpots(done.points, size, route, clearOf)) {
      const box = { x: Math.round(spot.x), y: Math.round(spot.y), width: size.width, height: size.height };
      first ??= box;
      const room = grown(box, LABEL_ROOM);
      if ([nodeGrid, placed].some((grid) => grid.some(room, (b) => overlaps(room, b)))) continue;
      // In the first pass a slanted stretch counts as the whole box around it: the label of a line that is `clear` already keeps off its own.
      const crossed =
        lineGrid.some(box, (l) => l.edge !== e.id && crosses(l.seg.a, l.seg.b, grown(box, l.side))) || own.some((g) => !(e.clear && g.a === seg.a) && crosses(g.a, g.b, box));
      if (!crossed) {
        best = box;
        break;
      }
      second ??= box;
    }
    const label = best ?? second ?? first;
    if (label) {
      placed.add(label);
      laid.set(e.id, { ...done, label });
    }
  }
}

/**
 * Another spot for the labels that the loops or their labels cross, when the loops are drawn after the labels are placed.
 * The label of a loop stays over its middle, unless it falls on a node, a line or a label that does not move. One with `labelAt` stays there.
 */
export function clearOfLoops(edges: LayoutEdgeIn[], laid: Map<string, LaidEdge>, nodes: Box[]): void {
  const loops = edges.filter(({ from, to }) => from === to);
  const others = edges.filter(({ from, to }) => from !== to);
  const labelsOf = (list: LayoutEdgeIn[]): Box[] => list.flatMap(({ id }) => laid.get(id)?.label ?? []);
  const linesOf = (list: LayoutEdgeIn[]): { id: string; seg: Segment; side: number }[] =>
    list.flatMap(({ id, side = 0 }) => {
      const line = laid.get(id);
      return line ? segmentsOf(line).map((seg) => ({ id, seg, side })) : [];
    });
  const isCovered = ({ id }: LayoutEdgeIn, boxes: Box[], lines: ReturnType<typeof linesOf>): boolean => {
    const label = laid.get(id)?.label;
    return label !== undefined && (boxes.some((b) => overlaps(b, label)) || lines.some((l) => l.id !== id && segmentMeets(l.seg.a, l.seg.b, grown(label, l.side))));
  };
  const pinned = edges.filter(({ labelAt }) => labelAt !== undefined);
  placeLabels(pinned, laid, [], edges);
  const fixed = [...nodes, ...labelsOf(pinned)];
  const lines = linesOf(edges);
  for (const loop of loops.filter((e) => !pinned.includes(e))) {
    const around = [...fixed, ...labelsOf(loops.filter((e) => e !== loop))];
    if (isCovered(loop, around, lines)) placeLabels([loop], laid, around, edges);
  }
  const [texts, drawn] = [labelsOf(loops), linesOf(loops)];
  const crossed = new Set(others.filter((e) => e.labelAt === undefined && isCovered(e, texts, drawn)));
  placeLabels([...crossed], laid, [...nodes, ...labelsOf(edges.filter((e) => !crossed.has(e)))], edges);
}

function alignPairs(pairs: Map<string, { s: End; t: End }>, all: End[], faces: Faces, centered: Set<string>): void {
  const crowd = new Map<string, number>();
  for (const e of all) crowd.set(`${e.node}:${e.side}`, centered.has(e.node) ? 99 : (crowd.get(`${e.node}:${e.side}`) ?? 0) + 1);
  for (const { s, t } of pairs.values()) {
    const sAlone = crowd.get(`${s.node}:${s.side}`) === 1;
    const tAlone = crowd.get(`${t.node}:${t.side}`) === 1;
    const sb = faces(s.node, s.side);
    const tb = faces(t.node, t.side);
    if ((!sAlone && !tAlone) || !sb || !tb) continue;
    const axis = horizontalSide(s.side) ? 'y' : 'x';
    const size = axis === 'y' ? 'height' : 'width';
    if (Math.abs(s.point[axis] - t.point[axis]) > ALIGN * 3) continue;
    const within = (b: Face, v: number): boolean => v >= b[axis] + b.free && v <= b[axis] + b[size] - b.free;
    let v: number;
    if (sAlone && tAlone) {
      const lo = Math.max(sb[axis] + sb.free, tb[axis] + tb.free);
      const hi = Math.min(sb[axis] + sb[size] - sb.free, tb[axis] + tb[size] - tb.free);
      if (lo > hi) continue;
      v = Math.min(hi, Math.max(lo, (s.point[axis] + t.point[axis]) / 2));
    } else if (tAlone && within(tb, s.point[axis])) v = s.point[axis];
    else if (sAlone && within(sb, t.point[axis])) v = t.point[axis];
    else continue;
    s.point = { ...s.point, [axis]: v };
    t.point = { ...t.point, [axis]: v };
  }
}

/**
 * A centered node (decision, start, end) whose side toward the other end is taken: the edge leaves by the side that
 * turns toward the other end instead, which enters from the side facing back. Returns [this node's side, other side].
 */
function branchSides(side: Side, here: Point, there: Point, box: Box, taken: (s: Side) => boolean): [Side, Side] {
  if (horizontalSide(side)) {
    const alt: Side = there.y < here.y - box.height / 2 && !taken('top') ? 'top' : 'bottom';
    return [alt, there.x > here.x ? 'left' : 'right'];
  }
  const alt: Side = there.x < here.x ? 'left' : 'right';
  return taken(alt) ? [side, OPPOSITE[side]] : [alt, there.y > here.y ? 'top' : 'bottom'];
}

/** The manual-routing fields of an edge, as any caller holds them (router input, spec, editor JSON). */
export interface PathFields {
  via?: unknown;
  exit?: unknown;
  enter?: unknown;
  labelAt?: unknown;
}

export const hasManualPath = (e: PathFields): boolean =>
  (Array.isArray(e.via) && e.via.length > 0) || e.exit !== undefined || e.enter !== undefined || e.labelAt !== undefined;

const shaped = (e: LayoutEdgeIn): boolean => (e.via?.length ?? 0) > 0 || e.exit !== undefined || e.enter !== undefined;
const dot = (p: Point): Box => ({ x: p.x, y: p.y, width: 0, height: 0 });

/** `unturned`: the boxes as saved; the lines are laid around the room each one takes once turned, and end on its body. */
export function routeEdges(edges: LayoutEdgeIn[], unturned: Map<string, Box>, extra: Obstacle[], centered = new Set<string>(), turns?: Turns): Map<string, LaidEdge> {
  const boxes = footprints(unturned, turns);
  const allDocks = docksOf(edges, unturned, turns);
  const faces: Faces = (node, side) => {
    const box = boxes.get(node);
    return box && faceOf(box, side, turnIn(turns, node));
  };
  const ends = new Map<string, { s: End; t: End }>();
  const all: End[] = [];
  const used = new Set<string>();
  const rank = (e: LayoutEdgeIn): number => {
    const a = boxes.get(e.from);
    const b = boxes.get(e.to);
    if (!a || !b) return 0;
    const ca = center(a);
    const cb = center(b);
    const straight = (ca.y > b.y + 6 && ca.y < b.y + b.height - 6) || (cb.y > a.y + 6 && cb.y < a.y + a.height - 6);
    return (straight ? 0 : 1e6) + Math.abs(cb.x - ca.x) + Math.abs(cb.y - ca.y);
  };
  for (const e of [...edges].sort((a, b) => rank(a) - rank(b))) {
    const sb = boxes.get(e.from);
    const tb = boxes.get(e.to);
    if (!sb || !tb || e.from === e.to) continue;
    const via = e.via ?? [];
    const tc = via[0] ?? center(tb);
    const sc = via[via.length - 1] ?? center(sb);
    let side = via.length > 0 ? facing(sb, dot(tc)) : facing(sb, tb);
    let tSide = via.length > 0 ? facing(tb, dot(sc)) : OPPOSITE[side];
    if (shaped(e)) {
      side = e.exit ?? side;
      tSide = e.enter ?? tSide;
    } else if (centered.has(e.from) && used.has(`${e.from}:${side}`)) {
      [side, tSide] = branchSides(side, sc, tc, sb, (sd) => used.has(`${e.from}:${sd}`));
    } else if (centered.has(e.to) && used.has(`${e.to}:${tSide}`)) {
      const [inSide, outSide] = branchSides(tSide, tc, sc, tb, (sd) => used.has(`${e.to}:${sd}`));
      tSide = inSide;
      side = outSide;
    }
    const docks = allDocks.get(e.id) ?? {};
    side = docks.s?.side ?? side;
    tSide = docks.t?.side ?? tSide;
    used.add(`${e.from}:${side}`).add(`${e.to}:${tSide}`);
    const s: End = { node: e.from, side, order: horizontalSide(side) ? tc.y : tc.x, point: sidePoint(faces(e.from, side) ?? sb, side, 0), fixed: e.exit !== undefined, ...(docks.s ? { point: docks.s.point, docked: true } : {}) };
    const t: End = { node: e.to, side: tSide, order: horizontalSide(tSide) ? sc.y : sc.x, point: sidePoint(faces(e.to, tSide) ?? tb, tSide, 0), fixed: e.enter !== undefined, ...(docks.t ? { point: docks.t.point, docked: true } : {}) };
    ends.set(e.id, { s, t });
    all.push(s, t);
  }
  openFans(all, faces, centered);
  const automatic = new Set(edges.filter((e) => !shaped(e)).map((e) => e.id));
  alignPairs(new Map([...ends].filter(([id]) => automatic.has(id))), all, faces, centered);

  const blocking = new BoxGrid<Wall>(({ box }) => box);
  const block = ({ box, members }: Obstacle): void => blocking.add({ box, core: grown(box, HARD_MARGIN - CLEARANCE), members });
  for (const [id, b] of boxes) block({ box: grown(b, CLEARANCE), members: new Set([id]) });
  extra.forEach(block);
  const lanes = remembered((axis, at) => stopsOf(blocking.near(spanOf(spot(axis, at, -FAR), spot(axis, at, FAR))), axis, at));
  const laid = new Map<string, LaidEdge>();
  for (const e of edges) {
    const sb = boxes.get(e.from);
    const tb = boxes.get(e.to);
    if (!sb || !tb) continue;
    const bodies = { s: { box: unturned.get(e.from) ?? sb, turn: turnIn(turns, e.from) }, t: { box: unturned.get(e.to) ?? tb, turn: turnIn(turns, e.to) } };
    let points: Point[];
    if (e.from === e.to) {
      const { box, turn } = bodies.s;
      points = landEnds(selfLoop(sb, targetOf(sb, turn), turn && !turn.figure ? innerReach(box) : undefined, e.loop), bodies.s, bodies.s);
    } else {
      const pair = ends.get(e.id);
      if (!pair) continue;
      const via = e.via ?? [];
      const straight = e.route === 'straight';
      const [start, end] = straight ? straightEnds(pair.s, pair.t, via, bodies) : [pair.s.point, pair.t.point];
      if (via.length > 0) points = manualPoints(e.route ?? 'ortho', start, pair.s.side, via, end, pair.t.side);
      else if (straight) points = [start, end];
      else if (e.route === 'curved') points = curveRoute(pair.s, pair.t);
      else {
        const others: Lanes = (axis, at) => lanes(axis, at).filter(({ wall }) => !wall.members.has(e.from) && !wall.members.has(e.to));
        points = withRunUp(pair.s, pair.t, (s, t, room) => orthoRoute(s, t, others, sb, tb, faces, room));
      }
      if (e.route === 'curved') points = landEnds(points, { ...bodies.s, inward: inwardOf(pair.s.side) }, { ...bodies.t, inward: inwardOf(pair.t.side) });
      else if (!straight) points = landEnds(points, bodies.s, bodies.t);
    }
    points = clearOfPorts(points, ends.get(e.id)?.s.docked, ends.get(e.id)?.t.docked);
    laid.set(e.id, { id: e.id, points });
  }
  placeLabels(edges, laid, [...boxes.values()]);
  return laid;
}

export function routeContext(edges: LayoutEdgeIn[], leaves: Map<string, Box>, obstacles: Obstacle[], centered: Set<string>, turns: Turns = {}): RouteContext {
  const turned = Object.entries(turns).filter(([id]) => leaves.has(id));
  return {
    edges,
    leaves: Object.fromEntries(leaves),
    obstacles: obstacles.map((o) => ({ box: o.box, members: [...o.members] })),
    centered: [...centered],
    ...(turned.length > 0 ? { turns: Object.fromEntries(turned) } : {}),
  };
}

export function routeFromContext(ctx: RouteContext): Map<string, LaidEdge> {
  const obstacles = ctx.obstacles.map((o) => ({ box: o.box, members: new Set(o.members) }));
  return routeEdges(ctx.edges, new Map(Object.entries(ctx.leaves)), obstacles, new Set(ctx.centered), ctx.turns);
}
