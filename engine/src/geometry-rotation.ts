import type { Box, Point } from './render/geometry.js';

const FULL_TURN = 360;
const EPSILON = 1e-9;

export const center = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/** Degrees in `0 <= a < 360`, with two decimals at most. */
export function normalizeAngle(degrees: number): number {
  const turned = ((degrees % FULL_TURN) + FULL_TURN) % FULL_TURN;
  const rounded = Math.round(turned * 100) / 100;
  return rounded === FULL_TURN ? 0 : rounded;
}

/** Cosine and sine with exact values at the quarter turns. */
function turnOf(degrees: number): { cos: number; sin: number } {
  const a = ((degrees % FULL_TURN) + FULL_TURN) % FULL_TURN;
  if (a % 90 === 0) return { cos: [1, 0, -1, 0][a / 90] ?? 1, sin: [0, 1, 0, -1][a / 90] ?? 0 };
  const rad = (a * Math.PI) / 180;
  return { cos: Math.cos(rad), sin: Math.sin(rad) };
}

function turnVector(v: Point, degrees: number): Point {
  const { cos, sin } = turnOf(degrees);
  return { x: v.x * cos - v.y * sin, y: v.x * sin + v.y * cos };
}

/** `p` turned clockwise on screen (y grows downwards) around `centre`. */
export function rotatePoint(p: Point, centre: Point, degrees: number): Point {
  const v = turnVector({ x: p.x - centre.x, y: p.y - centre.y }, degrees);
  return { x: centre.x + v.x, y: centre.y + v.y };
}

/** Corners of the box turned around its centre: top left, top right, bottom right, bottom left of the unrotated box. */
export function rotatedCorners(b: Box, degrees: number): [Point, Point, Point, Point] {
  const centre = center(b);
  const corner = (x: number, y: number): Point => rotatePoint({ x, y }, centre, degrees);
  return [corner(b.x, b.y), corner(b.x + b.width, b.y), corner(b.x + b.width, b.y + b.height), corner(b.x, b.y + b.height)];
}

/** Smallest upright box around the turned one; both share the centre. */
export function rotatedBounds(b: Box, degrees: number): Box {
  const { cos, sin } = turnOf(degrees);
  const width = b.width * Math.abs(cos) + b.height * Math.abs(sin);
  const height = b.width * Math.abs(sin) + b.height * Math.abs(cos);
  const c = center(b);
  return { x: c.x - width / 2, y: c.y - height / 2, width, height };
}

/** Range of `t` in which `from + t·dir` stays between `low` and `high`; undefined when it never does. */
function slab(from: number, dir: number, low: number, high: number): [number, number] | undefined {
  if (Math.abs(dir) < EPSILON) return from >= low - EPSILON && from <= high + EPSILON ? [-Infinity, Infinity] : undefined;
  const a = (low - from) / dir;
  const b = (high - from) / dir;
  return a < b ? [a, b] : [b, a];
}

/**
 * First point where a ray from `origin` along `direction` meets the outline of the turned box. A ray that starts inside
 * gives the point where it leaves; undefined when it misses the box or the direction is zero.
 */
export function rayHitRotatedBox(origin: Point, direction: Point, b: Box, degrees: number): Point | undefined {
  if (Math.hypot(direction.x, direction.y) < EPSILON) return undefined;
  const from = rotatePoint(origin, center(b), -degrees);
  const dir = turnVector(direction, -degrees);
  const across = slab(from.x, dir.x, b.x, b.x + b.width);
  const down = slab(from.y, dir.y, b.y, b.y + b.height);
  if (!across || !down) return undefined;
  const enter = Math.max(across[0], down[0]);
  const leave = Math.min(across[1], down[1]);
  if (enter > leave + EPSILON || leave < 0) return undefined;
  const t = enter >= 0 ? enter : leave;
  return { x: origin.x + t * direction.x, y: origin.y + t * direction.y };
}
