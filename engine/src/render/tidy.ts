import { segments } from '../visual-lint/geometry.js';
import { findRoute, type RouteEnd } from '../visual-lint/routing.js';
import { boxAround, center, grown, overlaps, type Box, type Point } from './geometry.js';
import type { Layout } from './graph.js';
import { Memory } from './memory.js';
import { horizontalSide, NORMAL, STUB } from './route-manual.js';
import { besidePort, CLEARANCE, docksOf, facing, faceOf, hasManualPath, labelSpots, OPPOSITE, sidePoint, type Dock, type LaidEdge, type LayoutEdgeIn, type RouteContext, type Side, type TidyRoom, SIDES } from './route.js';
import { footprint, landEnds, targetOf, turnIn, type Turn, type Turns } from './turn.js';

/*
 * The last look at the lines of a graph before they are drawn. The layout engine and the router lay each line well by itself; here the
 * ones that run into another line, a text or a box get another way, another place on their box or another place for their text. A
 * drawing with nothing wrong stays as it is, and a change stays only when it leaves less wrong. What a person placed by hand never moves.
 */

interface Line extends LaidEdge {
  edge: LayoutEdgeIn;
  /** Its way stays. */
  isFixed: boolean;
  /** The ports it is joined to: these ends stay in their place. */
  docks: Docks;
}

type Docks = readonly [from: Dock | undefined, to: Dock | undefined];

/** What is wrong with a line, from what matters most: a line or a text over something, lines that nobody can tell apart, crossings, small faults, and its cost. */
type Faults = readonly [over: number, mixed: number, crossings: number, small: number, cost: number];

const BEND = 20;
/** Two ends on a side of a box need this from one to the other, to see both heads. */
const PORT = 14;
/** What an end keeps from the corners of a box, when it is not a small one. */
const CORNER_ROOM = 14;
/** A line pays for ending off the middle of a side as for this much of way. */
const OFF_MIDDLE = 1.1;
/** What a line keeps from its own two boxes when it turns beside them. */
const OWN_ROOM = 10;
/** An end farther than this from the piece is seen in the air. */
const LOOSE = 1.5;
/** The least run that confuses when two lines share it. */
const SHARED = 8;
const MICRO = 8;
/** A line that goes along a box nearer than this looks like its border. */
const HUG = 7;
const INNER = 16;
/** What the text of a line keeps from the lines of the others. */
const TEXT_ROOM = 2.5;
/** How far beside another line a new one goes. */
const BESIDE = 12;
/** What is around both ends of a line that is looked at first when it gets another way. */
const AROUND = 240;
const ROUNDS = 5;
/** How many ways the lines of a drawing can try in all, and how many corners each one can look at. */
const MOST_TRIES = 700;
const MOST_CORNERS = 9000;
/** A drawing with more lines than this is put right only once. */
const MOST_TWICE = 60;
/** The corners that all the ways of one pass can look at: what keeps a tangle of hundreds of lines quick. */
const MOST_WORK = 900_000;

/** A small fault is worth this much of way, so that nothing goes all around a drawing to save a short run. */
const SMALL = 120;
/** And a crossing this much: one that is clean reads better than a long way around it. */
const CROSSING = 360;
/** On a small figure, this far off the middle of a side is not seen: it saves a step in a line that is almost straight. */
const ALMOST = 4;

const priceOf = ([, , crossings, small, cost]: Faults): number => CROSSING * crossings + SMALL * small + cost;

const isLess = (a: Faults, b: Faults): boolean => {
  for (const k of [0, 1] as const) if (a[k] !== b[k]) return a[k] < b[k];
  return priceOf(a) < priceOf(b) - 1e-6;
};

const lengthOf = (points: readonly Point[]): number => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - (points[i] as Point).x, p.y - (points[i] as Point).y), 0);
const costOf = (points: readonly Point[]): number => lengthOf(points) + BEND * Math.max(0, points.length - 2);
const inner = (b: Box, x: number, y: number): Box => ({ x: b.x + x, y: b.y + y, width: Math.max(0, b.width - 2 * x), height: Math.max(0, b.height - 2 * y) });

/** Whether a run goes into a box. The runs that slant are looked at by their own line and not by the box around them. */
function goesInto(a: Point, b: Point, box: Box): boolean {
  if (!(Math.min(a.x, b.x) < box.x + box.width && Math.max(a.x, b.x) > box.x && Math.min(a.y, b.y) < box.y + box.height && Math.max(a.y, b.y) > box.y)) return false;
  if (a.x === b.x || a.y === b.y) return true;
  const signs = [[box.x, box.y], [box.x + box.width, box.y], [box.x + box.width, box.y + box.height], [box.x, box.y + box.height]].map(([x = 0, y = 0]) => Math.sign((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)));
  return new Set(signs).size > 1;
}

const passes = (points: readonly Point[], box: Box): boolean => points.some((p, i) => i > 0 && goesInto(points[i - 1] as Point, p, box));

/** Whether a line goes beside a box without room between them. */
const hugs = (points: readonly Point[], box: Box): boolean =>
  points.some((q, i) => {
    const p = points[i - 1];
    if (!p || (p.x !== q.x && p.y !== q.y)) return false;
    const isLevel = p.y === q.y;
    const [at, lo, hi] = isLevel ? [p.y, Math.min(p.x, q.x), Math.max(p.x, q.x)] : [p.x, Math.min(p.y, q.y), Math.max(p.y, q.y)];
    const [near, far, from, to] = isLevel ? [box.y, box.y + box.height, box.x, box.x + box.width] : [box.x, box.x + box.width, box.y, box.y + box.height];
    const gap = at < near ? near - at : at - far;
    return Math.min(hi, to) - Math.max(lo, from) >= 2 * SHARED && gap > -1 && gap < HUG;
  });

function gapTo(points: readonly Point[], box: Box): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1] as Point, points[i] as Point];
    if (goesInto(a, b, box)) return 0;
    const run = boxAround([a, b]);
    best = Math.min(best, Math.hypot(Math.max(0, run.x - box.x - box.width, box.x - run.x - run.width), Math.max(0, run.y - box.y - box.height, box.y - run.y - run.height)));
  }
  return best;
}

/** Where two lines cross, and how many runs they share or go almost one over the other. */
function meetings(one: readonly Point[], two: readonly Point[], isTogether = false): { crossings: number; shared: number } {
  const [near, far] = [grown(boxAround(one), 2), boxAround(two)];
  let [crossings, along] = [0, 0];
  if (!overlaps(near, grown(far, 2))) return { crossings, shared: 0 };
  const seen: Point[] = [];
  for (let i = 1; i < one.length; i++) {
    const [a, b] = [one[i - 1] as Point, one[i] as Point];
    for (let j = 1; j < two.length; j++) {
      const [c, d] = [two[j - 1] as Point, two[j] as Point];
      const met = segments(a, b, c, d);
      if (met.kind === 'along') along += met.length;
      else if (met.kind === 'cross' || (met.kind === 'touch' && !isTogether && !isEnd(one, met.at) && !isEnd(two, met.at))) {
        if (!seen.some((p) => Math.hypot(p.x - met.at.x, p.y - met.at.y) < 0.01)) {
          seen.push(met.at);
          crossings++;
        }
      } else if (met.kind === 'parallel') {
        const [r1, r2] = [boxAround([a, b]), boxAround([c, d])];
        const isLevel = r1.height < 1e-6 && r2.height < 1e-6;
        const common = isLevel ? Math.min(r1.x + r1.width, r2.x + r2.width) - Math.max(r1.x, r2.x) : Math.min(r1.y + r1.height, r2.y + r2.height) - Math.max(r1.y, r2.y);
        const gap = isLevel ? Math.abs(r1.y - r2.y) : Math.abs(r1.x - r2.x);
        if (common >= INNER && gap < 4 && (isLevel || (r1.width < 1e-6 && r2.width < 1e-6))) along += common;
      }
    }
  }
  return { crossings, shared: along >= SHARED - 1e-6 ? 1 : 0 };
}

/** Fewer turns in about the same way, or a much shorter way with the same ones: a wide turn is not worth a line close to the boxes. */
const isShorter = (a: readonly Point[], b: readonly Point[]): boolean => (a.length < b.length && lengthOf(a) <= 1.05 * lengthOf(b)) || (a.length <= b.length && lengthOf(a) <= 0.6 * lengthOf(b));

/** The side of its box that a line leaves by at this end. */
function wayOut(points: readonly Point[], p: Point | undefined): Side | undefined {
  const next = p === points[0] ? points[1] : points.at(-2);
  if (!p || !next) return undefined;
  if (Math.abs(next.x - p.x) > Math.abs(next.y - p.y)) return next.x > p.x ? 'right' : 'left';
  return next.y > p.y ? 'bottom' : 'top';
}

const isEnd = (line: readonly Point[], p: Point): boolean => [line[0], line.at(-1)].some((e) => e !== undefined && Math.hypot(e.x - p.x, e.y - p.y) < 0.01);

/** What a head takes at the end of a line, along it and at each side. */
const HEAD = { long: 13, half: 5.5 };

/** Whether a text is over the head of a line. */
function isOnHead({ points, edge }: Line, ink: Box): boolean {
  const [tip, before] = [points.at(-1), points.at(-2)];
  if (!tip || !before) return false;
  const length = Math.hypot(tip.x - before.x, tip.y - before.y) || 1;
  const back = { x: tip.x - ((tip.x - before.x) / length) * HEAD.long, y: tip.y - ((tip.y - before.y) / length) * HEAD.long };
  const half = HEAD.half + (edge.side ?? 0);
  const run = boxAround([tip, back]);
  return overlaps(ink, tip.x === back.x ? { ...run, x: run.x - half, width: 2 * half } : { ...run, y: run.y - half, height: run.height + 2 * half });
}

/** Whether two lines leave, or come to, the same port. */
const sharesPort = (one: Line, two: Line): boolean => one.docks.some((a) => a && two.docks.some((b) => b?.port === a.port));

/** What a port of another line takes with the head that comes to it: a line that goes over it seems to be joined to it. */
const portRooms = (line: Line, { docks }: Line): Box[] =>
  docks.flatMap((dock) => {
    if (!dock || line.docks.some((own) => own?.port === dock.port)) return [];
    const { side, point } = dock;
    const ahead = { x: point.x + NORMAL[side].x * HEAD.long, y: point.y + NORMAL[side].y * HEAD.long };
    return [grown(boxAround([point, ahead]), HEAD.half)];
  });

/*
 * How far a line can be and still count. Each check below only sees something from less than its distance, and all the points of a
 * line are in the box around it, so what is farther than the largest of them from that box adds nothing. The room left for rounding
 * makes the check look at a few more, never at fewer.
 */
const ROUNDING = 2;
/** `passes` needs to touch the box, and `hugs` less than HUG from its border. */
const BOX_REACH = HUG + ROUNDING;
/** `meetings` looks at two lines grown by 2 each, with less than 4 between two that go together; `crowded` at two ends with less than PORT and their sides. */
const LINE_REACH = Math.max(4, PORT) + ROUNDING;
/** `isOnHead` goes HEAD.long back from the end, also when the last run is shorter, and `passes` looks at the text with TEXT_ROOM; both add the side of the line. */
const TEXT_REACH = Math.max(HEAD.long, HEAD.half, TEXT_ROOM) + ROUNDING;

const corners = ({ x, y, width, height }: Box): Point[] => [{ x, y }, { x: x + width, y: y + height }];

const sidesOf = ({ x, y, width, height }: Box): [Point, Point][] => {
  const [right, bottom] = [x + width, y + height];
  return [[{ x, y }, { x: right, y }], [{ x: right, y }, { x: right, y: bottom }], [{ x: right, y: bottom }, { x, y: bottom }], [{ x, y: bottom }, { x, y }]];
};

export class Tidy {
  private lines = new Map<string, Line>();
  private readonly boxes = new Map<string, Box>();
  private readonly turns: Turns | undefined;
  private readonly bodies: ReadonlyMap<string, Box>;
  private readonly centered: ReadonlySet<string>;
  private readonly frames: readonly Box[];
  private readonly titles: readonly Box[];
  private readonly outlines: Turns;
  private isLanded = false;
  private tries = 0;
  private work = { corners: 0 };
  /** The box around each list of points: a line that gets another way gets another list. */
  private readonly arounds = new WeakMap<readonly Point[], Box>();

  constructor(route: RouteContext, laidOut: ReadonlyMap<string, LaidEdge>, { frames = [], titles = [], fixed, outlines = {} }: TidyRoom) {
    this.turns = route.turns;
    this.bodies = new Map(Object.entries(route.leaves).filter(([id]) => !id.endsWith('__empty')));
    for (const [id, b] of this.bodies) this.boxes.set(id, footprint(b, turnIn(route.turns, id)));
    this.centered = new Set(route.centered);
    this.frames = frames;
    this.titles = titles;
    this.outlines = outlines;
    const allDocks = docksOf(route.edges, this.bodies, route.turns);
    for (const edge of route.edges) {
      const laid = laidOut.get(edge.id);
      if (!laid || laid.points.length < 2) continue;
      const { s, t } = allDocks.get(edge.id) ?? {};
      const docks: Docks = [s && { ...s, point: besidePort(s) }, t && { ...t, point: besidePort(t) }];
      const own = { ...edge, exit: docks[0] ? undefined : edge.exit, enter: docks[1] ? undefined : edge.enter };
      const isFixed = (edge.route !== undefined && edge.route !== 'ortho') || edge.from === edge.to || hasManualPath(own) || fixed?.includes(edge.id) === true || !this.boxes.has(edge.from) || !this.boxes.has(edge.to);
      const points = fixed?.includes(edge.id) ? laid.points : this.landed(edge, laid.points);
      this.isLanded ||= points !== laid.points;
      this.lines.set(edge.id, { ...laid, points, edge, isFixed, docks });
    }
  }

  private around(points: readonly Point[]): Box {
    let box = this.arounds.get(points);
    if (!box) this.arounds.set(points, (box = boxAround(points)));
    return box;
  }

  /** Whether two boxes have less than `reach` between them. */
  protected isNear(a: Box, b: Box, reach: number): boolean {
    return overlaps(grown(a, reach), b);
  }

  private isSpent(): boolean {
    return this.tries >= MOST_TRIES || this.work.corners >= MOST_WORK;
  }

  private turn(id: string): Turn | undefined {
    return turnIn(this.turns, id);
  }

  /** The line with its ends on the pieces, when a piece is not as wide as its box where they come. */
  private landed(edge: LayoutEdgeIn, points: Point[]): Point[] {
    const end = (id: string): { box: Box; turn: Turn | undefined } => ({ box: this.bodies.get(id) ?? { x: 0, y: 0, width: 0, height: 0 }, turn: this.turn(id) ?? turnIn(this.outlines, id) });
    const [from, to] = [end(edge.from), end(edge.to)];
    if (this.turn(edge.from) || edge.exitAt !== undefined) from.turn = undefined;
    if (this.turn(edge.to) || edge.enterAt !== undefined) to.turn = undefined;
    if (!from.turn && !to.turn) return points;
    const next = landEnds(points, from, to);
    const isLoose = (p: Point | undefined, q: Point | undefined): boolean => p !== undefined && q !== undefined && Math.hypot(p.x - q.x, p.y - q.y) > LOOSE;
    return isLoose(points[0], next[0]) || isLoose(points.at(-1), next.at(-1)) ? next : points;
  }

  /** What is wrong with a text in this place. */
  private textFaults(line: Line, label: Box): [over: number, mixed: number, small: number] {
    const ink = inner(label, 2, 2);
    let [over, mixed, small] = [0, 0, 0];
    for (const box of this.boxes.values()) if (overlaps(ink, box)) over++;
    for (const title of this.titles) if (overlaps(ink, title)) over++;
    const own = gapTo(line.points, label);
    if (own === 0 && line.edge.route !== 'curved' && passes(line.points, ink)) mixed++;
    const room = grown(label, TEXT_ROOM);
    if (isOnHead(line, ink)) mixed++;
    for (const other of this.lines.values()) {
      if (other.id === line.id) continue;
      if (other.label && overlaps(ink, inner(other.label, 1, 1))) over++;
      // The last check below counts a line up to `own - 1` from the text, or up to SHARED.
      if (!this.isNear(label, this.around(other.points), Math.max(TEXT_REACH + (other.edge.side ?? 0), own - 1 + ROUNDING, SHARED + ROUNDING))) continue;
      if (passes(other.points, grown(room, other.edge.side ?? 0)) || isOnHead(other, ink)) mixed++;
      else {
        const gap = gapTo(other.points, label);
        if (gap < own - 1 || (gap <= SHARED && Math.abs(gap - own) <= 1)) small++;
      }
    }
    return [over, mixed, small];
  }

  private faults(line: Line): Faults {
    const { points, edge, label } = line;
    let [over, mixed, crossings, small] = [0, 0, 0, 0];
    const room = this.around(points);
    for (const [id, box] of this.boxes) {
      if (!this.isNear(room, box, BOX_REACH)) continue;
      const isOwn = id === edge.from || id === edge.to;
      const body = inner(box, 1, 1);
      if (isOwn ? passes(points.slice(1, -1), body) : passes(points, body)) over++;
      else if (!line.isFixed && hugs(points, box)) small++;
    }
    for (const title of this.titles) if (passes(points, title)) mixed++;
    for (const frame of this.frames) if (this.runsOn(points, frame)) small++;
    for (const other of this.lines.values()) {
      if (other.id === line.id) continue;
      // The lines of a port go together, as one that opens.
      const isTogether = sharesPort(line, other);
      if (this.isNear(room, this.around(other.points), LINE_REACH + (edge.side ?? 0) + (other.edge.side ?? 0))) {
        const met = meetings(points, other.points, isTogether);
        crossings += met.crossings;
        if (!isTogether) mixed += met.shared + this.crowded(line, other);
      }
      // The ports and the text of a line can be away from its points.
      if (!isTogether) mixed += portRooms(line, other).filter((port) => passes(points, port)).length;
      if (other.label && this.isNear(room, other.label, TEXT_REACH + (edge.side ?? 0)) && passes(points, grown(other.label, TEXT_ROOM + (edge.side ?? 0)))) mixed++;
    }
    if (!line.isFixed) {
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1] as Point, points[i] as Point];
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (length < MICRO || (length < INNER && i > 1 && i < points.length - 1)) small++;
      }
    }
    if (label) {
      const text = this.textFaults(line, label);
      over += text[0];
      mixed += text[1];
      small += text[2];
    }
    return [over, mixed, crossings, small, costOf(points) + OFF_MIDDLE * this.offMiddle(line)];
  }

  /** How far the ends of a line are from the middle of their sides. */
  private offMiddle({ points, edge, docks }: Line): number {
    const at = (id: string, p: Point | undefined): number => {
      const box = this.boxes.get(id);
      if (!box || !p) return 0;
      const c = center(box);
      return Math.min(Math.abs(p.x - c.x), Math.abs(p.y - c.y));
    };
    return (docks[0] ? 0 : at(edge.from, points[0])) + (docks[1] ? 0 : at(edge.to, points.at(-1)));
  }

  /** Whether a line goes along a border and not across it. */
  private runsOn(points: readonly Point[], b: Box): boolean {
    return points.some((q, i) => {
      const p = points[i - 1];
      if (!p) return false;
      const isLevel = Math.abs(p.y - q.y) < 1e-6;
      const [at, lo, hi] = isLevel ? [p.y, Math.min(p.x, q.x), Math.max(p.x, q.x)] : [p.x, Math.min(p.y, q.y), Math.max(p.y, q.y)];
      const [sides, from, to] = isLevel ? [[b.y, b.y + b.height], b.x, b.x + b.width] : [[b.x, b.x + b.width], b.y, b.y + b.height];
      return (isLevel || Math.abs(p.x - q.x) < 1e-6) && Math.min(hi, to) - Math.max(lo, from) >= SHARED && sides.some((s) => Math.abs(s - at) < 4);
    });
  }

  /** The ends of two lines in the same side of a box, without room for both heads. */
  private crowded(one: Line, two: Line): number {
    let count = 0;
    for (const [node, p] of [[one.edge.from, one.points[0]], [one.edge.to, one.points.at(-1)]] as const) {
      for (const [other, q] of [[two.edge.from, two.points[0]], [two.edge.to, two.points.at(-1)]] as const) {
        if (node !== other || !p || !q || Math.hypot(p.x - q.x, p.y - q.y) >= PORT - 2 + (one.edge.side ?? 0) + (two.edge.side ?? 0)) continue;
        // Both sides of a thin bar are near and are not the same place.
        const side = wayOut(one.points, p);
        if (side && side === wayOut(two.points, q) && Math.hypot(p.x - q.x, p.y - q.y) < this.fairGap(node, side)) count++;
      }
    }
    return count;
  }

  /** What two ends can have between them when all the ones of a side share it: a small figure with many lines has less for each one. */
  private fairGap(node: string, side: Side): number {
    const box = this.boxes.get(node);
    if (!box) return Infinity;
    const target = targetOf(this.bodies.get(node) ?? box, this.turn(node));
    let count = 0;
    for (const { edge, points } of this.lines.values()) {
      if (edge.from === node && wayOut(points, points[0]) === side) count++;
      if (edge.to === node && wayOut(points, points.at(-1)) === side) count++;
    }
    return ((horizontalSide(side) ? target.height : target.width) / Math.max(1, count)) * 0.7;
  }

  /** The best place for the text of a line on this way: the first one with nothing wrong, or else the one with the least. */
  private labelFor(line: Line): Box | undefined {
    const { edge, points } = line;
    const size = edge.label;
    if (!size || edge.labelAt !== undefined) return line.label;
    let best: { label: Box; faults: Faults } | undefined;
    let nth = 0;
    for (const { spot } of labelSpots(points, size, edge.route ?? 'ortho', edge.clear && (edge.route ?? 'ortho'))) {
      const label = { x: Math.round(spot.x), y: Math.round(spot.y), width: size.width, height: size.height };
      const [over, mixed, small] = this.textFaults(line, label);
      const faults: Faults = [over, mixed, 0, small, nth++];
      if (!best || isLess(faults, best.faults)) best = { label, faults };
      if (over + mixed + small === 0) break;
    }
    return best?.label;
  }

  /** Where a line can touch a side of a box, from the best place to the worst. */
  private slots(line: Line, node: string, side: Side, toward: Point, had: Point | undefined): Point[] {
    const box = this.boxes.get(node);
    if (!box) return [];
    const face = faceOf(this.bodies.get(node) ?? box, side, this.turn(node));
    const base = this.turn(node) && !this.turn(node)?.figure ? { ...box, free: face.free } : face;
    const middle = sidePoint(base, side, 0);
    const axis = horizontalSide(side) ? 'y' : 'x';
    if (this.centered.has(node)) {
      const off = Math.abs(toward[axis] - middle[axis]);
      return off > 0 && off <= ALMOST ? [{ ...middle, [axis]: toward[axis] }, middle] : [middle];
    }
    const long = axis === 'y' ? base.height : base.width;
    const free = Math.max(base.free, Math.min(CORNER_ROOM, long / 4));
    const [lo, hi] = [base[axis] + free, base[axis] + long - free];
    if (lo >= hi) return [middle];
    const taken: number[] = [];
    for (const other of this.lines.values()) {
      if (other.id === line.id) continue;
      for (const [id, p] of [[other.edge.from, other.points[0]], [other.edge.to, other.points.at(-1)]] as const) {
        if (id === node && p && Math.abs(axis === 'y' ? p.x - middle.x : p.y - middle.y) < Math.min(box.width, box.height) / 2) taken.push(p[axis]);
      }
    }
    const wide = PORT + 2 * (line.edge.side ?? 0);
    const aim = Math.min(hi, Math.max(lo, toward[axis]));
    const places = [...(had ? [had[axis]] : []), middle[axis], aim, ...taken.flatMap((t) => [t - wide, t + wide]), lo, hi].map(Math.round).filter((v) => v >= lo - 0.5 && v <= hi + 0.5);
    const open = [...new Set(places)].filter((v) => taken.every((t) => Math.abs(t - v) >= wide - 0.5));
    if (open.length === 0) {
      // Too many for this side: the middle of its widest hole.
      const marks = [lo, ...taken.filter((t) => t > lo && t < hi), hi].sort((a, b) => a - b);
      let [from, to] = [lo, lo];
      marks.forEach((m, i) => {
        const before = marks[i - 1];
        if (before !== undefined && m - before > to - from) [from, to] = [before, m];
      });
      open.push(Math.round((from + to) / 2));
    }
    return open.slice(0, 3).map((v) => ({ ...middle, [axis]: v }));
  }

  /** The ways between two places of two boxes: the one with room at its sides, and also a tight one when that one makes a detour. */
  private ways(line: Line, from: [Side, Point], to: [Side, Point]): Point[][] {
    const ways: Point[][] = [];
    const { edge } = line;
    const area = grown(boxAround([from[1], to[1]]), AROUND);
    const boxes = [...this.boxes].filter(([id, b]) => id !== edge.from && id !== edge.to && overlaps(area, b)).map(([, b]) => b);
    const own = [edge.from, edge.to].flatMap((id) => this.boxes.get(id) ?? []);
    const others = [...this.lines.values()].filter((o) => o.id !== line.id);
    const lines = others.filter((o) => !sharesPort(line, o)).map((o) => o.points).filter((points) => overlaps(area, grown(this.around(points), 1)));
    const ports = others.flatMap((o) => portRooms(line, o));
    const texts = [...this.titles, ...others.flatMap((o) => (o.label ? [grown(o.label, TEXT_ROOM + 0.5)] : []))].filter((b) => overlaps(area, b));
    const end = ([side, point]: [Side, Point], stub: number): RouteEnd => ({ point, normal: NORMAL[side], stub });
    const { bodies } = this;
    /** What the search with room and with the texts as walls looked at, when it found nothing. */
    let strictWork = 0;
    const rails = this.frames.filter((f) => overlaps(area, f)).flatMap(sidesOf);
    for (const [clear, stub, isStrict] of [[CLEARANCE, STUB, true], [CLEARANCE, STUB, false], [4, MICRO, false]] as const) {
      if (ways.length > 0 && clear === CLEARANCE) continue;
      if (this.isSpent()) return ways;
      this.tries++;
      if (!isStrict && clear === CLEARANCE && texts.length === 0) {
        // Without texts this is the search that has just found nothing. It counts the same, or the lines after this one would try fewer or more ways.
        this.work.corners += strictWork;
        continue;
      }
      const before = this.work.corners;
      const found = findRoute({ from: end(from, stub), to: end(to, stub), own: own.map((b) => grown(b, Math.min(stub, OWN_ROOM))), obstacles: [...boxes.map((b) => grown(b, clear)), ...ports, ...(isStrict ? texts : [])], others: lines, gap: BESIDE, rails, near: isStrict ? [] : texts, limit: MOST_CORNERS, work: this.work });
      if (isStrict) strictWork = this.work.corners - before;
      if (found.status !== 'found') continue;
      const [a, b] = [bodies.get(edge.from), bodies.get(edge.to)];
      ways.push(a && b ? this.landed(edge, landEnds(found.points, { box: a, turn: line.docks[0] ? undefined : this.turn(edge.from) }, { box: b, turn: line.docks[1] ? undefined : this.turn(edge.to) })) : found.points);
      if (found.crossings === 0 && found.bends <= 2) break;
    }
    return ways;
  }

  /** The line with a better way, or the same one. */
  private better(line: Line): Line {
    const { edge, points, docks } = line;
    const [s, t] = [this.boxes.get(edge.from), this.boxes.get(edge.to)];
    if (!s || !t) return line;
    let best = { line, faults: this.faults(line) };
    const now: [Side, Side] = [docks[0]?.side ?? wayOut(points, points[0]) ?? facing(s, t), docks[1]?.side ?? wayOut(points, points.at(-1)) ?? OPPOSITE[facing(s, t)]];
    const [cs, ct] = [center(s), center(t)];
    const tried = new Set<string>();
    const isClean = (): boolean => best.faults.slice(0, 4).every((v) => v === 0);
    const offer = (ss: Side, ts: Side, most: number): void => {
      if ((docks[0] && docks[0].side !== ss) || (docks[1] && docks[1].side !== ts)) return;
      // Under a figure is its text: nothing new comes there.
      if ((ss === 'bottom' && now[0] !== ss && this.turn(edge.from)?.figure) || (ts === 'bottom' && now[1] !== ts && this.turn(edge.to)?.figure)) return;
      const from = docks[0] ? [docks[0].point] : this.slots(line, edge.from, ss, ct, ss === now[0] ? points[0] : undefined).slice(0, most);
      const had = ts === now[1] ? points.at(-1) : undefined;
      for (const p of from) {
        // In front of the other end the line goes straight.
        const to = docks[1] ? [docks[1].point] : [...this.slots(line, edge.to, ts, p, had).slice(0, most), ...(most > 1 ? this.slots(line, edge.to, ts, cs, had).slice(0, most) : [])];
        for (const q of to) {
          const key = JSON.stringify([ss, p, ts, q]);
          if (tried.has(key) || this.isSpent()) continue;
          tried.add(key);
          // With nothing wrong only the cost counts, and no way is shorter than the straight distance.
          if (isClean() && Math.abs(p.x - q.x) + Math.abs(p.y - q.y) >= best.faults[4]) continue;
          for (const way of this.ways(line, [ss, p], [ts, q])) {
            const next: Line = { ...line, points: way };
            const label = this.labelFor(next);
            if (label) next.label = label;
            const faults = this.faults(next);
            if (isLess(faults, best.faults)) best = { line: next, faults };
          }
        }
      }
    };
    const side = facing(s, t);
    offer(...now, 3);
    if (!isClean()) offer(docks[0]?.side ?? side, docks[1]?.side ?? OPPOSITE[side], 3);
    if (!isClean()) for (const ss of SIDES) for (const ts of SIDES) offer(ss, ts, 1);
    return best.line;
  }

  /** Whether a line with nothing else wrong goes much farther than it has to. */
  private isLong({ points, edge }: Line): boolean {
    const [a, z] = [points[0], points.at(-1)];
    if (!a || !z || edge.from === edge.to) return false;
    const direct = Math.abs(z.x - a.x) + Math.abs(z.y - a.y);
    return points.length - 2 > 2 && (points.length - 2 > 4 || lengthOf(points) > 1.35 * direct);
  }

  private isDirty(line: Line): boolean {
    return this.faults(line).slice(0, 4).some((v) => v > 0);
  }

  /** The lines put right, starting by the long ones and by the short ones: the drawing with less wrong of the two. */
  run(): Map<string, Line> | undefined {
    const before = new Map(this.lines);
    const attempt = (order: number): { lines: Map<string, Line>; isChanged: boolean; faults: Faults } => {
      this.lines = new Map(before);
      this.tries = 0;
      this.work = { corners: 0 };
      const isChanged = this.improve(order);
      return { lines: this.lines, isChanged, faults: this.total() };
    };
    const first = attempt(-1);
    const isClean = first.faults.slice(0, 4).every((v) => v === 0);
    const second = isClean || before.size > MOST_TWICE || this.work.corners > MOST_WORK / 3 ? first : attempt(1);
    const best = isLess(second.faults, first.faults) ? second : first;
    return best.isChanged || this.isLanded ? best.lines : undefined;
  }

  /** What is wrong with each line as it is now. */
  wrongs(): Faults[] {
    return [...this.lines.values()].map((line) => this.faults(line));
  }

  private total(): Faults {
    return this.wrongs().reduce<Faults>((sum, f) => [sum[0] + f[0], sum[1] + f[1], sum[2] + f[2], sum[3] + f[3], sum[4] + f[4]], [0, 0, 0, 0, 0]);
  }

  private improve(order: number): boolean {
    const movable = [...this.lines.values()].filter((l) => !l.isFixed);
    let isChanged = false;
    /** The boxes with a line that got another way: what is left around them may now go straighter. */
    const moved = new Set<string>();
    const isBeside = ({ edge, points }: Line): boolean => points.length > 3 && (moved.has(edge.from) || moved.has(edge.to));
    /** The lines that found nothing better, with the room they looked at: they wait until something changes there. */
    const settled = new Map<string, Box>();
    for (let round = 0; round < ROUNDS; round++) {
      let isBetter = false;
      const keep = (next: Line, before: Line): void => {
        if (next === before) return;
        this.lines.set(next.id, next);
        if (next.points !== before.points) for (const node of [next.edge.from, next.edge.to]) moved.add(node);
        isBetter = isChanged = true;
        const area = boxAround([...next.points, ...before.points, ...[next.label, before.label].flatMap((b) => (b ? corners(b) : []))]);
        for (const [id, room] of settled) if (overlaps(room, area)) settled.delete(id);
      };
      // A text is the cheapest thing to move.
      for (const { id } of this.lines.values()) {
        const line = this.lines.get(id);
        if (!line?.label || line.edge.labelAt !== undefined || !this.textFaults(line, line.label).some((v) => v > 0)) continue;
        const label = this.labelFor(line);
        const next = label ? { ...line, label } : line;
        if (isLess(this.faults(next), this.faults(line))) keep(next, line);
      }
      const dirty = movable.flatMap(({ id }) => {
        const line = this.lines.get(id);
        return line && (this.isDirty(line) || this.isLong(line) || isBeside(line)) ? [line] : [];
      });
      for (const { id } of dirty.sort((a, b) => order * (costOf(a.points) - costOf(b.points)))) {
        const line = this.lines.get(id);
        if (!line || settled.has(id)) continue;
        const isDirty = this.isDirty(line);
        if (!isDirty && !this.isLong(line) && !isBeside(line)) continue;
        const next = this.better(line);
        // With the same things wrong, a line only changes for a way that is clearly shorter.
        const wrong = (l: Line): Faults => {
          const [over, mixed, crossings, small] = this.faults(l);
          return [over, mixed, crossings, small, 0];
        };
        if (next !== line && ((isDirty && isLess(wrong(next), wrong(line))) || isShorter(next.points, line.points))) keep(next, line);
        else settled.set(id, grown(boxAround(line.points), AROUND));
      }
      if (!isBetter || this.isSpent()) break;
    }
    return isChanged;
  }
}

/** The lines already put right, as text so that nobody can change them: most edits of a document leave its boxes and lines in their place. */
const tidyMemory = new Memory<string>(64, 8_000_000);
let tidyRuns = 0;

/** How many drawings were really looked at, and not found in the memory; for tests. */
export const tidyRunCount = (): number => tidyRuns;

/** The lines that get another place, or nothing when they all stay. */
function linesPutRight(route: RouteContext, laid: ReadonlyMap<string, LaidEdge>, room: TidyRoom): LaidEdge[] | undefined {
  // All that `Tidy` reads: a new datum there has to be here too.
  const key = JSON.stringify([route.edges, route.leaves, route.centered, route.turns ?? null, [...laid], room]);
  const known = tidyMemory.get(key);
  if (known !== undefined) return (JSON.parse(known) as LaidEdge[] | null) ?? undefined;
  tidyRuns++;
  const lines = new Tidy(route, laid, room).run();
  const answer = lines && [...lines.values()].map(({ id, points, label }): LaidEdge => ({ id, points, ...(label ? { label } : {}) }));
  const text = JSON.stringify(answer ?? null);
  tidyMemory.keep(key, text, text.length);
  return answer;
}

/** The lines of a drawing with the ones that ran into something in a better place; the same ones when nothing gets better. */
export function tidiedLines(route: RouteContext, laid: ReadonlyMap<string, LaidEdge>, room: TidyRoom): ReadonlyMap<string, LaidEdge> {
  const lines = route.edges.length === 0 ? undefined : linesPutRight(route, laid, room);
  return lines ? new Map([...laid, ...lines.map((line) => [line.id, line] as const)]) : laid;
}

/** The layout with its lines looked at, which keeps what is needed to do it again. */
export function tidied<T extends Layout>(layout: T, room: TidyRoom = {}): T {
  const { route } = layout;
  if (!route || route.edges.length === 0) return layout;
  const said: TidyRoom = Object.fromEntries(Object.entries(room).filter(([, v]) => (Array.isArray(v) ? v.length : Object.keys(v ?? {}).length) > 0));
  return { ...layout, edges: new Map(tidiedLines(route, layout.edges, said)), route: { ...route, tidy: said } };
}
