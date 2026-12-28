import { rayHitRotatedBox, rotatedBounds, rotatedCorners, rotatePoint } from '../geometry-rotation.js';
import { boxAround, center, overlaps, r, wholeBox, type Box, type Point } from './geometry.js';

/** How a box is turned around its centre, and the outline its lines touch. */
export interface Turn {
  /** Degrees clockwise, `0 <= angle < 360`; 0 only for a box whose lines follow its `outline`. */
  angle: number;
  /** Polylines of the unrotated outline, in shares (0..1) of its box; missing when the outline is the box. */
  outline?: Point[][];
  /** The box of the figure alone, in the same shares, when its text goes under it. A turned box has none. */
  figure?: Box;
}

/** Turn of each element that has one, by id. */
export type Turns = Record<string, Turn>;

/** Ids like `constructor` are valid, so only what the record itself holds counts. */
export const turnIn = (turns: Turns | undefined, id: string): Turn | undefined => (turns && Object.hasOwn(turns, id) ? turns[id] : undefined);

/** Lines start this far out of the footprint, so rounding never leaves their origin inside the body. */
const OUTSIDE = 3;
const EPSILON = 1e-6;

/** The room a box takes: its own when it is not turned, else the upright box around it, in whole units. */
export function footprint(b: Box, turn: Turn | undefined): Box {
  return turn ? wholeBox(rotatedBounds(b, turn.angle)) : b;
}

export function footprints(boxes: Map<string, Box>, turns: Turns | undefined): Map<string, Box> {
  return turns ? new Map([...boxes].map(([id, b]) => [id, footprint(b, turnIn(turns, id))])) : boxes;
}

/** What the lines of a box aim at: its figure without the text under it, or all of it. */
export function targetOf(b: Box, turn: Turn | undefined): Box {
  const f = turn?.figure;
  return f ? { x: b.x + f.x * b.width, y: b.y + f.y * b.height, width: f.width * b.width, height: f.height * b.height } : b;
}

/** Whether an upright area touches the turned box: apart in the axes of either one, they do not. */
export function touchesBody(area: Box, b: Box, turn: Turn): boolean {
  const c = center(b);
  const seen = boxAround(rotatedCorners(area, 0).map((p) => rotatePoint(p, c, -turn.angle)));
  const figure = targetOf(b, turn);
  const under = figure.y + figure.height;
  const bodies = turn.figure ? [figure, { ...b, y: under, height: b.y + b.height - under }] : [b];
  return overlaps(area, rotatedBounds(b, turn.angle)) && bodies.some((body) => overlaps(seen, body));
}

/** Share of the way from `from` along `dir` at which it crosses the segment a–b. */
function crossing(from: Point, dir: Point, a: Point, b: Point): number | undefined {
  const side = { x: b.x - a.x, y: b.y - a.y };
  const det = side.x * dir.y - side.y * dir.x;
  if (Math.abs(det) < EPSILON) return undefined;
  const gap = { x: a.x - from.x, y: a.y - from.y };
  const t = (side.x * gap.y - side.y * gap.x) / det;
  const u = (dir.x * gap.y - dir.y * gap.x) / det;
  return t >= 0 && u >= -EPSILON && u <= 1 + EPSILON ? t : undefined;
}

/** First point where the ray from `origin` along `dir` meets the turned body; undefined when it misses it. */
export function bodyHit(origin: Point, dir: Point, b: Box, turn: Turn): Point | undefined {
  if (!turn.outline) return rayHitRotatedBox(origin, dir, b, turn.angle);
  const c = center(b);
  const from = rotatePoint(origin, c, -turn.angle);
  const ahead = rotatePoint({ x: origin.x + dir.x, y: origin.y + dir.y }, c, -turn.angle);
  const way = { x: ahead.x - from.x, y: ahead.y - from.y };
  const hits = turn.outline.flatMap((line) => {
    const at = line.map((p) => ({ x: b.x + p.x * b.width, y: b.y + p.y * b.height }));
    return at.slice(1).flatMap((p, i) => crossing(from, way, at[i] ?? p, p) ?? []);
  });
  if (hits.length === 0) return undefined;
  const t = Math.min(...hits);
  return { x: origin.x + t * dir.x, y: origin.y + t * dir.y };
}

const toward = (from: Point, to: Point): Point => ({ x: to.x - from.x, y: to.y - from.y });
const rounded = (p: Point): Point => ({ x: r(p.x), y: r(p.y) });

/**
 * Where a line that reaches the footprint at `p` going `inward` (a unit vector) touches the body. A line that passes
 * beside an outline narrower than its box turns to the centre.
 */
export function landing(p: Point, inward: Point, b: Box, turn: Turn): Point {
  const start = { x: p.x - inward.x * OUTSIDE, y: p.y - inward.y * OUTSIDE };
  const hit = bodyHit(start, inward, b, turn) ?? bodyHit(p, toward(p, center(targetOf(b, turn))), b, turn) ?? rayHitRotatedBox(start, inward, b, turn.angle);
  return hit ? rounded(hit) : p;
}

/** Where a straight line from `origin` to the point `aim` of a turned body touches it. */
export function straightLanding(origin: Point, aim: Point, b: Box, turn: Turn): Point {
  const hit = bodyHit(origin, toward(origin, aim), b, turn) ?? bodyHit(origin, toward(origin, center(targetOf(b, turn))), b, turn);
  return hit ? rounded(hit) : aim;
}

const EVEN = 0.05;

function landStart(points: Point[], b: Box, turn: Turn, inward?: Point): Point[] {
  const [p, next, ...rest] = points;
  if (!p || !next) return points;
  const back = toward(next, p);
  const len = Math.hypot(back.x, back.y);
  if (!inward && len === 0) return points;
  const dir = inward ?? { x: back.x / len, y: back.y / len };
  const hit = landing(p, dir, b, turn);
  const straightOn = Math.abs(toward(next, hit).x * back.y - toward(next, hit).y * back.x) <= EVEN * len;
  return straightOn ? [hit, next, ...rest] : [hit, p, next, ...rest];
}

/** One end of a line: the unturned box it reaches, how it is turned, and the way into it when the last run is not along it. */
export interface TurnedEnd {
  box: Box;
  turn: Turn | undefined;
  inward?: Point;
}

/** Stretches the ends of a line laid between footprints until each one touches its turned body. */
export function landEnds(points: Point[], from: TurnedEnd, to: TurnedEnd): Point[] {
  const started = from.turn ? landStart(points, from.box, from.turn, from.inward) : points;
  if (!to.turn) return started;
  return landStart([...started].reverse(), to.box, to.turn, to.inward).reverse();
}

/** How far a line may pass from the centre of a turned box, at any angle, and still meet it. */
export const innerReach = (b: Box): number => Math.min(b.width, b.height) / 4;
