import { center, type Box, type Point } from './geometry.js';
import { targetOf, turnIn, type Turns } from './turn.js';

/*
 * The layout engine and the lanes spread the ends of the lines over the whole side of a box. When the text goes under the figure, some of
 * them would pass beside it: these sides open again like a fan in front of the figure.
 */

/** The share of each end of the side of a figure that its lines leave free: on a round one they would only graze it. */
export const FIGURE_END = 0.15;
/** The most that two neighbours of a side are apart, and the most that all of them together take of the side. */
const MOST_APART = 22;
const MOST_OF_SIDE = 0.6;

/** How far from the middle of a side of this size goes each one of its `count` ends. */
export function fanOf(count: number, size: number): number[] {
  const gaps = count - 1;
  if (gaps === 0) return [0];
  const width = Math.min(gaps * MOST_APART, size * MOST_OF_SIDE);
  // From -1/2 at one edge of the fan to 1/2 at the other.
  return Array.from({ length: count }, (_, i) => ((i - gaps / 2) / gaps) * width);
}

/** The most that the turns of two neighbours are apart. */
const TURN_STEP = 8;

export interface FreeLine {
  from: string;
  to: string;
  points: Point[];
}

/** An end that comes straight to the left, the right or the top of a figure; from below a line touches the text. */
interface FigureEnd {
  line: string;
  atStart: boolean;
  isLoop: boolean;
  /** Whether the line comes level, so its place at the side is a `y`. */
  isLevel: boolean;
  /** 1 or -1: the way out of the figure. */
  out: number;
  place: number;
  /** How long its last run is. */
  run: number;
  figure: Box;
}

function figureEnd(line: string, { from, to, points }: FreeLine, atStart: boolean, boxes: ReadonlyMap<string, Box>, turns: Turns): [string, FigureEnd][] {
  const node = atStart ? from : to;
  const [p, next] = atStart ? points : [points.at(-1), points.at(-2)];
  const [box, turn] = [boxes.get(node), turnIn(turns, node)];
  if (!p || !next || !box || !turn?.figure || (p.x === next.x) === (p.y === next.y) || next.y > p.y) return [];
  const isLevel = p.y === next.y;
  const out = isLevel ? Math.sign(next.x - p.x) : -1;
  return [[JSON.stringify([node, isLevel, out]), { line, atStart, isLoop: from === to, isLevel, out, place: isLevel ? p.y : p.x, run: Math.abs(next.x - p.x) + Math.abs(next.y - p.y), figure: targetOf(box, turn) }]];
}

/** The line with this end at `place`, which it leaves at `turnAt` from the box, clear of the text, to go on as before. A loop only gets narrower, and a line that comes from the side of `place` does not go past it and back. */
function movedTo(points: readonly Point[], { atStart, isLoop, isLevel, out, figure }: FigureEnd, place: number, turnAt: number): Point[] {
  const [p, next, ...rest] = atStart ? points : [...points].reverse();
  if (!p || !next) return [...points];
  const at = (along: number, across: number): Point => (isLevel ? { x: along, y: across } : { x: across, y: along });
  const [border, far, was] = isLevel ? [p.x, next.x, p.y] : [p.y, next.y, p.x];
  const start = at(isLevel ? figure.x + (out > 0 ? figure.width : 0) : figure.y, place);
  const turn = Math.round(border + out * turnAt);
  const [after] = rest;
  const from = after && (isLevel ? after.y : after.x);
  const isOnTheWay = from !== undefined && (place - was) * (place - from) < 0;
  const moved = isLoop || isOnTheWay ? [start, at(far, place), ...rest] : [start, at(turn, place), at(turn, was), next, ...rest];
  return atStart ? moved : moved.reverse();
}

/** The points of the lines whose ends would miss the figure that they go to, with those ends in front of it, in the same order. */
export function reachFigures(lines: ReadonlyMap<string, FreeLine>, boxes: ReadonlyMap<string, Box>, turns: Turns): Map<string, Point[]> {
  const sides = new Map<string, FigureEnd[]>();
  for (const [id, line] of lines) {
    for (const [side, end] of [true, false].flatMap((atStart) => figureEnd(id, line, atStart, boxes, turns))) sides.set(side, [...(sides.get(side) ?? []), end]);
  }
  const moved = new Map<string, Point[]>();
  for (const ends of sides.values()) {
    const [{ figure, isLevel } = {}] = ends;
    if (!figure) continue;
    const middle = isLevel ? center(figure).y : center(figure).x;
    const size = isLevel ? figure.height : figure.width;
    if (ends.every(({ place }) => Math.abs(place - middle) <= size * (0.5 - FIGURE_END))) continue;
    const step = Math.min(TURN_STEP, Math.min(...ends.map(({ run }) => run)) / (ends.length + 1));
    const sorted = [...ends].sort((a, b) => a.place - b.place);
    const places = fanOf(ends.length, size).map((offset) => Math.round(middle + offset));
    sorted.forEach((end, i) => {
      const place = places[i] ?? end.place;
      if (place === end.place) return;
      // The outer lines turn nearer to the box, so that they do not cross the inner ones.
      const nth = end.place < place ? i : sorted.length - 1 - i;
      moved.set(end.line, movedTo(moved.get(end.line) ?? lines.get(end.line)?.points ?? [], end, place, step * (nth + 1)));
    });
  }
  return moved;
}
