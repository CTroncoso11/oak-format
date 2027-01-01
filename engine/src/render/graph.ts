import type { Direction, RenderedDiagram } from '../types.js';
import type { NodePaint } from '../specs/common.js';
import type { Effects } from '../specs/style.js';
import { effectsRoom } from './effects.js';
import { shadowPaint } from './shadow.js';
import { boxAround, center, grown, type Box, type Point, type Size } from './geometry.js';
import { reachFigures } from './figure-ends.js';
import type { CornerRoom } from './corner-loops.js';
import { portPoint, routeContext as contextOf, clearOfLoops, hasManualPath, routeFromContext, type LaidEdge, type LayoutEdgeIn, type Obstacle, type RouteContext, type Side } from './route.js';
import { footprint, footprints, landEnds, turnIn, type Turn, type Turns } from './turn.js';
import { serverTexts } from '../i18n/server.js';
import { isWide } from './paint.js';
import { placed } from './place-rust.js';

export type { Box, Size };
export type { LaidEdge, LayoutEdgeIn, Obstacle, RouteContext };

export interface LayoutLeaf extends Size {
  kind: 'leaf';
  id: string;
  /** The size stays that of the unrotated box. */
  turn?: Turn;
}

export interface LayoutGroup {
  kind: 'group';
  id: string;
  padTop: number;
  padBottom?: number;
  minWidth?: number;
  children: LayoutItem[];
}

export type LayoutItem = LayoutLeaf | LayoutGroup;

/** Boxes are unrotated; the frame holds the turned ones. */
export interface Layout extends Box {
  boxes: Map<string, Box>;
  edges: Map<string, LaidEdge>;
  route?: RouteContext;
  warnings?: string[];
  /** What the wide borders take outside their box, by id. */
  borders?: Map<string, number>;
}

/** Layouts kept for graphs with the same structure and sizes: a style or colour edit does not order the graph again. */
const LAYOUT_CACHE_SIZE = 24;
const layoutCache = new Map<string, Layout>();
let layoutRuns = 0;

/** How many times a graph was really ordered, and not found in the memory; for tests. */
export const layoutRunCount = (): number => layoutRuns;

/** Above this many nodes only one order is drawn, and the drawing is less tidy. */
export const FAST_LAYOUT_ABOVE = 200;

/** Where the boxes of a drawing are, by id. */
export type Places = Readonly<Record<string, Box>>;

/** Where the boxes ended, for the next drawing of the same diagram, and the layout's warnings: ready to spread into a rendered diagram. */
export const placesOf = (layout: Layout): Pick<RenderedDiagram, 'warnings' | 'places'> => ({ places: Object.fromEntries(layout.boxes), ...warningsOf(layout) });

/** The layout's warnings, ready to spread into another layout. */
const warningsOf = (layout: Layout): Pick<RenderedDiagram, 'warnings'> => (layout.warnings ? { warnings: layout.warnings } : {});

export const GROUP_PAD = 16;
const MARGIN = 10;

export type Positions = Record<string, Point>;

const roomOfLeaf = (item: LayoutLeaf): Size => (item.turn ? footprint({ x: 0, y: 0, width: Math.round(item.width), height: Math.round(item.height) }, item.turn) : item);

export function bounds(boxes: Iterable<Box>, margin = MARGIN): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.width);
    y1 = Math.max(y1, b.y + b.height);
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, width: margin * 2, height: margin * 2 };
  return { x: x0 - margin, y: y0 - margin, width: x1 - x0 + margin * 2, height: y1 - y0 + margin * 2 };
}

/** The frame grown until it holds the shadows and the wide borders of the elements. */
export function holdShadows(layout: Layout, elements: Iterable<Effects & Pick<NodePaint, 'weight'> & { id: string }>): Layout {
  const borders = new Map<string, number>();
  const rooms = [...elements].flatMap((e) => {
    const border = isWide(e.weight) ? e.weight / 2 : 0;
    if (border > 0) borders.set(e.id, border);
    const b = e.shadow === undefined && border === 0 && !shadowPaint(e) ? undefined : layout.boxes.get(e.id);
    return b ? [effectsRoom(e, grown(b, border))] : [];
  });
  return rooms.length === 0 ? layout : { ...layout, ...bounds([layout, ...rooms], 0), ...(borders.size > 0 ? { borders } : {}) };
}

export const leavesOf = (item: LayoutItem): LayoutLeaf[] => (item.kind === 'leaf' ? [item] : item.children.flatMap(leavesOf));
/** The room of the lines of a drawing with turned boxes: they stand farther from the bodies, so the frame must hold them too. A figure with its text under it does not move them. */
export const linesRoom = (edges: Map<string, LaidEdge>, turns: Turns | undefined): Box[] =>
  turns && Object.values(turns).some(({ figure }) => !figure) ? [...edges.values()].flatMap((e) => [boxAround(e.points), ...(e.label ? [e.label] : [])]) : [];

const leafIds = (item: LayoutItem): string[] => leavesOf(item).map((l) => l.id);
const turnsOf = (items: LayoutItem[]): Turns => Object.fromEntries(items.flatMap(leavesOf).flatMap((l) => (l.turn ? [[l.id, l.turn]] : [])));

function titleBands(items: LayoutItem[], boxes: Map<string, Box>): Obstacle[] {
  const out: Obstacle[] = [];
  const visit = (item: LayoutItem): void => {
    if (item.kind === 'leaf') return;
    item.children.forEach(visit);
    const box = boxes.get(item.id);
    if (box) {
      const members = new Set(leafIds(item));
      out.push({ box: { x: box.x, y: box.y, width: box.width, height: item.padTop - 8 }, members });
      const bottom = item.padBottom ?? 0;
      if (bottom > 0) {
        out.push({
          box: { x: box.x, y: box.y + box.height - bottom - GROUP_PAD, width: box.width, height: bottom + GROUP_PAD - 8 },
          members,
        });
      }
    }
  };
  items.forEach(visit);
  return out;
}

export function routeContext(items: LayoutItem[], boxes: Map<string, Box>, edges: LayoutEdgeIn[], extra: Obstacle[] = [], centered = new Set<string>()): RouteContext {
  const leaves = new Map(items.flatMap(leafIds).flatMap((id) => {
    const b = boxes.get(id);
    return b ? [[id, b] as const] : [];
  }));
  return contextOf(edges, leaves, [...extra, ...titleBands(items, boxes)], centered, turnsOf(items));
}

const positionOf = (positions: Positions, id: string): Point | undefined => [id, id.replace(/__empty$/, '')].flatMap((key) => (Object.hasOwn(positions, key) ? (positions[key] ?? []) : []))[0];

/** Every leaf has a saved position, so an order would only be thrown away. */
export function allPinned(items: LayoutItem[], positions: Positions | undefined): positions is Positions {
  return positions !== undefined && items.flatMap(leafIds).every((id) => positionOf(positions, id) !== undefined);
}

/** The leaves with their sizes, unplaced: all `pinned` needs when `allPinned` holds. */
export function unplaced(items: LayoutItem[]): Layout {
  const boxes = new Map<string, Box>();
  const visit = (item: LayoutItem): void => {
    if (item.kind === 'leaf') boxes.set(item.id, { x: 0, y: 0, width: Math.round(item.width), height: Math.round(item.height) });
    else item.children.forEach(visit);
  };
  items.forEach(visit);
  return { x: 0, y: 0, width: 0, height: 0, boxes, edges: new Map() };
}

export function pinned(items: LayoutItem[], order: Layout, edges: LayoutEdgeIn[], positions: Positions, extra: Obstacle[] = [], centered?: Set<string>): Layout {
  const boxes = new Map<string, Box>();
  const turns = turnsOf(items);
  const place = (item: LayoutItem): Box | undefined => {
    if (item.kind === 'leaf') {
      const base = order.boxes.get(item.id);
      if (!base) return undefined;
      const pos = positionOf(positions, item.id);
      const box = pos ? { ...base, x: Math.round(pos.x), y: Math.round(pos.y) } : base;
      boxes.set(item.id, box);
      return footprint(box, item.turn);
    }
    const inner = item.children.map(place).filter((b): b is Box => b !== undefined);
    const content = bounds(inner, 0);
    const width = Math.max(content.width + GROUP_PAD * 2, item.minWidth ?? 0);
    const box = {
      x: content.x - GROUP_PAD,
      y: content.y - item.padTop,
      width,
      height: content.height + item.padTop + GROUP_PAD + (item.padBottom ?? 0),
    };
    boxes.set(item.id, box);
    return box;
  };
  items.forEach(place);
  const route = routeContext(items, boxes, edges, extra, centered);
  const laid = routeFromContext(route);
  return { ...bounds([...footprints(boxes, turns).values(), ...linesRoom(laid, turns)]), boxes, edges: laid, route, ...warningsOf(order) };
}

/** The order has the room that each turned leaf takes: back to its unrotated box in the middle of it, with the lines on its body. */
function settled(items: LayoutItem[], order: Layout, edges: LayoutEdgeIn[]): Layout {
  const turned = items.flatMap(leavesOf).filter((l) => l.turn !== undefined);
  if (turned.length === 0) return order;
  const turns = turnsOf(turned);
  const boxes = new Map(order.boxes);
  for (const leaf of turned) {
    const room = order.boxes.get(leaf.id);
    if (!room) continue;
    const { width, height } = { width: Math.round(leaf.width), height: Math.round(leaf.height) };
    const c = center(room);
    boxes.set(leaf.id, { x: Math.round(c.x - width / 2), y: Math.round(c.y - height / 2), width, height });
  }
  const laid = new Map(order.edges);
  const reached = reachFigures(new Map(edges.flatMap(({ id, from, to }) => (order.edges.has(id) ? [[id, { from, to, points: order.edges.get(id)?.points ?? [] }]] : []))), boxes, turns);
  for (const e of edges) {
    const line = order.edges.get(e.id);
    const from = boxes.get(e.from);
    const to = boxes.get(e.to);
    if (line && from && to) laid.set(e.id, { ...line, points: landEnds(reached.get(e.id) ?? line.points, { box: from, turn: turnIn(turns, e.from) }, { box: to, turn: turnIn(turns, e.to) }) });
  }
  return { ...order, boxes, edges: laid };
}

/**
 * The places of a graph. `corner`: the loops are drawn over the corner of their boxes and take this room there, when it is not the usual one.
 * `lanes`: the groups are lanes. `near`: where the boxes were in the drawing of before; they stay as near as they can.
 */
export async function layoutGraph(
  items: LayoutItem[],
  edges: LayoutEdgeIn[],
  direction: Direction,
  aspect?: number,
  positions?: Positions,
  corner?: CornerRoom,
  lanes = false,
  near?: Places,
): Promise<Layout> {
  if (allPinned(items, positions)) return pinned(items, unplaced(items), edges, positions);
  const layout = settled(items, await ordered(items, edges, direction, aspect, corner, lanes, near), edges);
  if (positions && Object.keys(positions).length > 0) return pinned(items, layout, edges, positions);
  const route = routeContext(items, layout.boxes, edges);
  // It has left the room for a loop with big heads, which one laid here would not have. A label with a place of its own needs the wide loop.
  const isKept = (e: LayoutEdgeIn): boolean => !corner && e.loop !== undefined && e.labelAt === undefined;
  const own = edges.filter((e) => (!isKept(e) && ((e.route !== undefined && e.route !== 'ortho') || hasManualPath(e))) || !layout.edges.has(e.id));
  if (own.length === 0) return { ...layout, route };
  const laid = new Map([...layout.edges, ...routeFromContext({ ...route, edges: own })]);
  if (edges.some(isKept)) clearOfLoops(edges, laid, [...footprints(new Map(Object.entries(route.leaves)), route.turns).values()]);
  return { ...layout, edges: laid, route };
}

/** The graph in its order, from the memory when it had the same structure and sizes. */
async function ordered(items: LayoutItem[], edges: LayoutEdgeIn[], direction: Direction, aspect: number | undefined, corner: CornerRoom | undefined, lanes: boolean, places: Places | undefined): Promise<Layout> {
  const ids = new Set(items.flatMap(leafIds));
  const warned = (layout: Layout): Layout => (ids.size > FAST_LAYOUT_ABOVE ? { ...layout, warnings: [serverTexts().render.fastLayout(ids.size)] } : layout);
  const near = new Map(Object.entries(places ?? {}).filter(([id]) => ids.has(id)));
  const options = { aspect: !lanes && items.some((i) => i.kind === 'group') ? undefined : aspect, corner, lanes };
  const key = JSON.stringify([items, edges.map(({ id, from, to, label, loop }) => [id, from, to, label, loop]), direction, options, [...near]]);
  const cached = layoutCache.get(key);
  if (cached) {
    layoutCache.delete(key);
    layoutCache.set(key, cached);
    return warned(structuredClone(cached));
  }
  layoutRuns++;
  const layout = await placed(items, edges, direction, roomOfLeaf, { ...options, near });
  layoutCache.set(key, structuredClone(layout));
  for (const old of layoutCache.keys()) {
    if (layoutCache.size <= LAYOUT_CACHE_SIZE) break;
    layoutCache.delete(old);
  }
  return warned(layout);
}
