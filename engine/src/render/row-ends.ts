import { rotatePoint } from '../geometry-rotation.js';
import { partOf } from '../size/arch-content.js';
import type { ArchMetrics } from '../size/arch.js';
import type { ArchNode, Edge } from '../types.js';
import type { PreparedEdge, RowEnds } from './edges.js';
import { boxAround, center, grown, r, type Box, type Point } from './geometry.js';
import { bounds, type Layout } from './graph.js';
import { rowBoxes, rowId } from './nodes/endpoints.js';
import { routeFromContext, type LaidEdge, type LayoutEdgeIn, type Side } from './route.js';
import { turnIn, type Turn, type Turns } from './turn.js';
import { turnOf } from './turned.js';

/*
 * A connection that ends at an endpoint row. The graph is laid with the boxes; then the lines are laid again, with each of these ends
 * at the side of its box and at the height of its row.
 */

/** The box of each row, by the id that a connection writes. A box whose own id is that one wins. */
export function rowOwners(nodes: ReadonlyMap<string, ArchNode>): Map<string, string> {
  return new Map([...nodes].flatMap(([id, { endpoints = [] }]) => endpoints.map((row): [string, string] => [rowId(id, row.id), id])).filter(([row]) => !nodes.has(row)));
}

/** The same connections between boxes; `fromRow` and `toRow` keep what was written. */
export function betweenBoxes(edges: readonly Edge[], owners: ReadonlyMap<string, string>): (Edge & RowEnds)[] {
  return edges.map((e) => {
    const [from, to] = [owners.get(e.from), owners.get(e.to)];
    if (from === undefined && to === undefined) return e;
    return { ...e, ...(from === undefined ? {} : { from, fromRow: e.from }), ...(to === undefined ? {} : { to, toRow: e.to }) };
  });
}

type HorizontalSide = Extract<Side, 'left' | 'right'>;
/** Where the lines of a row reach its box at one side. */
interface Dock {
  leaf: Box;
  side: Side;
  turn?: Turn;
}
interface RowPlace {
  body: Box;
  docks: Readonly<Record<HorizontalSide, Dock>>;
}

/** The outline of a box in shares of one of its rows. */
function outlineAt(outline: readonly Point[][], body: Box, row: Box): Point[][] {
  return outline.map((line) => line.map(({ x, y }) => ({ x, y: (body.y + y * body.height - row.y) / row.height })));
}

const sideOf = ({ x, y }: Point): Side => (Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'top' : 'bottom');

/** From here on the end of a line looks for the outline of the figure, which is not its box. */
const FIGURE_CORNER = 10;

function placeOf(n: ArchNode, m: ArchMetrics, body: Box, row: Box, turn: Turn | undefined): RowPlace {
  const leaf = { x: body.x, y: row.y, width: body.width, height: row.height };
  if (turn && turn.angle !== 0) {
    const c = center(body);
    const dock = (x: number, way: number): Dock => {
      const at = rotatePoint({ x, y: row.y + row.height / 2 }, c, turn.angle);
      return { leaf: { x: Math.round(at.x), y: Math.round(at.y), width: 0, height: 0 }, side: sideOf(rotatePoint({ x: way, y: 0 }, { x: 0, y: 0 }, turn.angle)) };
    };
    return { body, docks: { left: dock(body.x, -1), right: dock(body.x + body.width, 1) } };
  }
  const outline = (turn ?? (m.c4 ? turnOf(n, m, { geom: m.geom, params: m.params, fit: m.fit, corner: FIGURE_CORNER }) : undefined))?.outline;
  const own = outline ? { turn: { angle: 0, outline: outlineAt(outline, body, row) } } : {};
  return { body, docks: { left: { leaf, side: 'left', ...own }, right: { leaf, side: 'right', ...own } } };
}

function rowPlaces(nodes: ReadonlyMap<string, ArchNode>, measured: ReadonlyMap<string, ArchMetrics>, layout: Layout, drawn: ReadonlyMap<string, Box>): Map<string, RowPlace> {
  return new Map(
    [...nodes].flatMap(([id, n]) => {
      const [m, body, own] = [measured.get(id), layout.boxes.get(id), drawn.get(id)];
      const part = m?.content && partOf(m.content, 'endpoints');
      if (!m?.content || !part || !body || !own || !n.endpoints) return [];
      const rows = rowBoxes(id, n.endpoints, { x: own.x, y: own.y + m.content.y + part.y, width: own.width });
      // The look of a box may have moved it, and its rows with it.
      const k = own.height > 0 ? body.height / own.height : 1;
      const seen = (row: Box): Box => (body === own ? row : { ...row, y: r(body.y + (row.y - own.y) * k), height: r(row.height * k) });
      return [...rows].map(([row, box]): [string, RowPlace] => [row, placeOf(n, m, body, seen(box), turnIn(layout.route?.turns, id))]);
    }),
  );
}

/** The side written, or the one that looks at the other end. */
function dockOf({ docks, body }: RowPlace, asked: Side | undefined, other: Point): Dock {
  if (asked === 'left' || asked === 'right') return docks[asked];
  return docks[other.x < center(body).x ? 'left' : 'right'];
}

/** A line that goes to the side, up or down, and to the side again. */
interface Turning {
  edge: LaidEdge;
  points: readonly [Point, Point, Point, Point];
  /** Where it goes up or down. */
  x: number;
}

const LANE_GAP = 8;
/** What a lane keeps from the ends of its line. */
const LANE_END = 16;
const lowHigh = (a: number, b: number): [number, number] => [Math.min(a, b), Math.max(a, b)];

function turningOf(edge: LaidEdge): Turning[] {
  const [a, b, c, d, ...more] = edge.points;
  if (!a || !b || !c || !d || more.length > 0 || a.y !== b.y || b.x !== c.x || c.y !== d.y || Math.sign(b.x - a.x) !== Math.sign(d.x - c.x)) return [];
  return [{ edge, points: [a, b, c, d], x: b.x }];
}

const isIn = (y: number, { points: [, b, c] }: Turning): boolean => {
  const [low, high] = lowHigh(b.y, c.y);
  return y >= low && y <= high;
};
const isTogether = (one: Turning, other: Turning): boolean => Math.abs(one.x - other.x) < LANE_GAP && (isIn(one.points[1].y, other) || isIn(one.points[2].y, other) || isIn(other.points[1].y, one));

/** How many times two lines touch when the lane of the first one is at the left. */
function touches(left: Turning, right: Turning): number {
  const runs = ({ points: [a, , , d] }: Turning): { before: number; after: number } => (a.x < d.x ? { before: a.y, after: d.y } : { before: d.y, after: a.y });
  return Number(isIn(runs(right).before, left)) + Number(isIn(runs(left).after, right));
}

/** The rows are so near that their lines would go up and down one over another: each one gets its own lane. */
function apart(edges: readonly LaidEdge[]): Map<string, LaidEdge> {
  const groups: Turning[][] = [];
  for (const line of edges.flatMap(turningOf)) {
    const near = groups.find((group) => group.some((other) => isTogether(line, other)));
    if (near) near.push(line);
    else groups.push([line]);
  }
  return new Map(
    groups.filter((group) => group.length > 1).flatMap((group) => {
      const score = (one: Turning): number => group.reduce((sum, other) => (other === one ? sum : sum + touches(one, other) - touches(other, one)), 0);
      const sorted = [...group].sort((one, other) => score(one) - score(other));
      const middle = group.reduce((sum, { x }) => sum + x, 0) / group.length;
      return sorted.map(({ edge, points: [a, b, c, d] }, i): [string, LaidEdge] => {
        const [low, high] = lowHigh(a.x, d.x);
        const x = Math.round(Math.min(high - LANE_END, Math.max(low + LANE_END, middle + (i - (group.length - 1) / 2) * LANE_GAP)));
        const { label } = edge;
        return [edge.id, { ...edge, points: [a, { x, y: b.y }, { x, y: c.y }, d], ...(label ? { label: { ...label, x: label.x + x - b.x } } : {}) }];
      });
    }),
  );
}

/** What a line leaves free up to the edge of the drawing. */
const LINE_ROOM = 10;

/** `drawn`: the boxes before their looks move them, with which the rows were measured. The lines of a layout made with the boxes, with the ends of the rows in their place; the same layout without any of these ends. */
export function reachRows(layout: Layout, edges: readonly PreparedEdge[], nodes: ReadonlyMap<string, ArchNode>, measured: ReadonlyMap<string, ArchMetrics>, drawn: ReadonlyMap<string, Box> = layout.boxes): Layout {
  const { route } = layout;
  // A line from a row to itself or to its own box is the loop of the box.
  const ended = new Map(edges.filter(({ from, to, fromRow, toRow }) => (fromRow !== undefined || toRow !== undefined) && (from !== to || (fromRow !== undefined && toRow !== undefined && fromRow !== toRow))).map((e) => [e.id, e]));
  if (!route || ended.size === 0) return layout;
  const places = rowPlaces(nodes, measured, layout, drawn);
  const leaves: Record<string, Box> = Object.create(null) as Record<string, Box>;
  const turns: Turns = Object.create(null) as Turns;
  Object.assign(leaves, route.leaves);
  Object.assign(turns, route.turns);
  const docked = new Map<string, string[]>();
  const dockAt = (row: string, owner: string, asked: Side | undefined, other: Point): { leaf: string; side: Side } | undefined => {
    const place = places.get(row);
    if (!place) return undefined;
    const { leaf: box, side, turn } = dockOf(place, asked, other);
    const leaf = JSON.stringify([row, side]);
    leaves[leaf] = box;
    if (turn) turns[leaf] = turn;
    docked.set(owner, [...(docked.get(owner) ?? []), leaf]);
    return { leaf, side };
  };
  const middle = (id: string): Point => center(layout.boxes.get(id) ?? layout);
  const laidEdges = route.edges.map((e): LayoutEdgeIn => {
    const own = ended.get(e.id);
    if (!own) return e;
    const isInside = e.from === e.to;
    const from = own.fromRow === undefined ? undefined : dockAt(own.fromRow, e.from, e.exit ?? (isInside ? 'right' : undefined), e.via?.[0] ?? middle(e.to));
    const to = own.toRow === undefined ? undefined : dockAt(own.toRow, e.to, e.enter ?? (isInside ? 'right' : undefined), e.via?.at(-1) ?? middle(e.from));
    return { ...e, ...(from ? { from: from.leaf, exit: from.side } : {}), ...(to ? { to: to.leaf, enter: to.side } : {}) };
  });
  // The box of a row does not stop its lines, as it does not stop its own ones.
  const obstacles = route.obstacles.map(({ box, members }) => ({ box, members: [...members, ...members.flatMap((id) => docked.get(id) ?? [])] }));
  const routed = routeFromContext({ ...route, edges: laidEdges, leaves, turns, obstacles });
  const laid = new Map([...routed, ...apart([...routed.values()].filter(({ id }) => ended.has(id)))]);
  const lines = new Map<string, LaidEdge>([...layout.edges, ...laid]);
  const rooms = [...lines.values()].flatMap(({ points, label }) => (points.length > 0 ? [grown(boxAround(points), LINE_ROOM), ...(label ? [label] : [])] : []));
  return { ...layout, ...bounds([layout, ...rooms], 0), edges: lines };
}
