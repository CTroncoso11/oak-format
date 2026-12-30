import { boxAround, center, type Box, type Size } from './geometry.js';
import { LABEL_GAP } from './route-manual.js';
import { tidiedLines } from './tidy.js';
import { clearOfLoops, routeFromContext, type LaidEdge, type LayoutEdgeIn, type RouteContext } from './route.js';
import { footprint, footprints, innerReach, landEnds, targetOf, turnIn, type Turn } from './turn.js';

/* The loops of er and class. The ones of the router and of ELK are tight against the box and leave no room for the marks. */

const LOOP = 26;
const LOOP_STEP = 14;
/** How far from the corner the first loop leaves the top of its box, and how far it gets to the side. */
const TOP_END = 40;
const SIDE_END = 16;

/** The kinds of drawing with these loops, as in the `data-oak` of the SVG. */
const hasCornerLoops = (kind: string | null): boolean => kind === 'er' || kind === 'class';

/**
 * The loops of a box over its top-right corner: long enough legs for end glyphs, and clear of the side-centre ports other
 * edges use. On a turned box the ends stay near its middle, where they meet the body before they cross. All have the room
 * that the biggest marks need, so each one goes around the one before. `roomy`: also around its label, and with the marks apart.
 */
function loopsOver(box: Box, turn: Turn | undefined, loops: readonly LayoutEdgeIn[], roomy: boolean): LaidEdge[] {
  const b = footprint(box, turn);
  const middle = center(targetOf(b, turn));
  const reach = innerReach(targetOf(box, turn));
  const right = b.x + b.width;
  const half = b.width / 2;
  const marks = Math.max(0, ...loops.map(({ loop = 0 }) => loop));
  const step = LOOP_STEP + 2 * Math.max(0, ...loops.map(({ side = 0 }) => side));
  const apart = Math.max(step, LOOP_STEP + marks / 2);
  const near = Math.min(half, roomy ? Math.min(TOP_END, Math.max(SIDE_END, marks / 2, half - loops.length * apart)) : TOP_END);
  const spread = (from: number, to: number): number => (roomy ? Math.min(apart, Math.max(LOOP_STEP, (to - from) / loops.length)) : LOOP_STEP);
  const startOf = (nth: number): number => (turn ? Math.round(middle.x + reach / (nth + 1)) : right - Math.min(half, near + nth * spread(near, half)));
  const endOf = (nth: number): number => (turn ? Math.round(middle.y - reach / (nth + 1)) : b.y + Math.min(b.height / 2, SIDE_END + nth * spread(SIDE_END, b.height / 2)));
  const first = Math.max(LOOP, marks);
  let far = { x: right + first, y: b.y - first };
  let inner: Box | undefined;
  return loops.map(({ id, label: size, side = 0 }, nth) => {
    const next = loops[nth + 1];
    if (nth > 0) {
      const clear = LABEL_GAP + side;
      far = { x: Math.max(far.x + step, inner ? inner.x + inner.width + clear : -Infinity), y: Math.min(far.y - step, inner ? inner.y - clear : Infinity) };
    }
    const [sx, ey] = [startOf(nth), endOf(nth)];
    const points = [{ x: sx, y: b.y }, { x: sx, y: far.y }, far, { x: far.x, y: ey }, { x: right, y: ey }];
    const from = roomy && next ? startOf(nth + 1) + LABEL_GAP + (next.side ?? 0) : -Infinity;
    const label = size && { x: Math.round(Math.max((sx + far.x) / 2 - size.width / 2, from)), y: Math.round(far.y - LABEL_GAP - size.height), ...size };
    inner = roomy ? label : undefined;
    return { id, points: landEnds(points, { box, turn }, { box, turn }), label };
  });
}

/** How far the loops of a drawing get to the right of their boxes and over them. */
export interface CornerRoom {
  right: number;
  up: number;
  /** As `up`, without the labels. */
  bare: number;
}

/** The room of the loops of a drawing of er or class with `format`, so that the layout keeps the other boxes off them. */
export function cornerRoom(leaves: readonly (Size & { id: string; turn?: Turn | undefined })[], edges: readonly LayoutEdgeIn[]): CornerRoom {
  const room = { right: 0, up: 0, bare: 0 };
  for (const { id, width, height, turn } of leaves) {
    const own = edges.filter(({ from, to }) => from === id && to === id);
    if (own.length === 0) continue;
    const box = { x: 0, y: 0, width, height };
    const b = footprint(box, turn);
    const taken = (loops: LayoutEdgeIn[]): Box[] => loopsOver(box, turn, loops, true).flatMap(({ points, label }) => [boxAround(points), ...(label ? [label] : [])]);
    const over = (boxes: Box[]): number => b.y - Math.min(...boxes.map(({ y }) => y));
    const all = taken(own);
    room.right = Math.max(room.right, ...all.map((t) => t.x + t.width - b.x - b.width));
    room.up = Math.max(room.up, over(all));
    room.bare = Math.max(room.bare, over(taken(own.map((e) => ({ ...e, label: undefined })))));
  }
  return room;
}

/** The lines of a drawing of er or class with its loops in their place, and the labels that they cross in another one. `hasFormat`: it is of a file with `format`. */
export function withCornerLoops({ edges, leaves, turns }: RouteContext, laid: ReadonlyMap<string, LaidEdge>, hasFormat: boolean): Map<string, LaidEdge> {
  const out = new Map(laid);
  const boxes = new Map(Object.entries(leaves));
  const loops = edges.filter(({ from, to }) => from === to && boxes.has(from));
  for (const id of new Set(loops.map(({ from }) => from))) {
    const box = boxes.get(id);
    const own = loops.filter(({ from }) => from === id);
    if (box) for (const line of loopsOver(box, turnIn(turns, id), own, hasFormat)) out.set(line.id, line);
  }
  if (hasFormat && loops.length > 0) clearOfLoops(edges, out, [...footprints(boxes, turns).values()]);
  return out;
}

/** The lines of a drawing as the server draws them: `kind` is its `data-oak`. */
export function routeDrawing(ctx: RouteContext, kind: string | null, hasFormat: boolean): ReadonlyMap<string, LaidEdge> {
  const laid = hasCornerLoops(kind) ? withCornerLoops(ctx, routeFromContext(ctx), hasFormat) : routeFromContext(ctx);
  return ctx.tidy ? tidiedLines(ctx, laid, ctx.tidy) : laid;
}
