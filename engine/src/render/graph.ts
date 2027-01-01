import type { ElkExtendedEdge, ElkNode, ElkPort, LayoutOptions } from '@openedges/elk-layout';
import type { Direction, RenderedDiagram } from '../types.js';
import { platform } from '../platform/index.js';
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
import { inRustPlace, isRustReady } from './tidy-rust.js';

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
let elkRuns = 0;

/** How many times ELK actually ran (cache misses); for tests. */
export const elkRunCount = (): number => elkRuns;

/**
 * Above this many nodes ELK places with LINEAR_SEGMENTS and without the model order, where the time grows less:
 * 1000 nodes in connected groups take 0.2 to 0.5 s, and 1 to 1.8 s with the options of a normal graph.
 */
export const LINEAR_LAYOUT_ABOVE = 200;
/** Above this many nodes ELK places them the fast way: 2000 nodes take up to 0.5 s, and up to 1.7 s with LINEAR_SEGMENTS. */
export const FAST_LAYOUT_ABOVE = 1000;
const LINEAR_LAYOUT: LayoutOptions = { 'elk.layered.nodePlacement.strategy': 'LINEAR_SEGMENTS' };
const FAST_LAYOUT: LayoutOptions = { 'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF', 'elk.layered.thoroughness': '1' };
const NO_MODEL_ORDER: LayoutOptions = { 'elk.layered.considerModelOrder.strategy': 'NONE' };

/** The ELK options that replace the default placement for a graph this big; none for a normal one. */
export function bigGraphOptions(leaves: number): LayoutOptions | undefined {
  if (leaves <= LINEAR_LAYOUT_ABOVE) return undefined;
  return { ...(leaves > FAST_LAYOUT_ABOVE ? FAST_LAYOUT : LINEAR_LAYOUT), ...NO_MODEL_ORDER };
}

/** The layout's warnings, ready to spread into a rendered diagram. */
export const warningsOf = (layout: Layout): Pick<RenderedDiagram, 'warnings'> => (layout.warnings ? { warnings: layout.warnings } : {});

/** The id of the drawing itself: the brackets keep it apart from every box, whose id cannot have them. */
const ROOT_ID = '(root)';
const GROUP_PAD = 16;
const MARGIN = 10;
/** What ELK leaves between a box and its loops. */
const LOOP_GAP = 10;
/** What it leaves between the loops over the corner of a box and the next box. */
const CORNER_GAP = 8;
const LAYER_GAP = 56;
const NODE_GAP = 34;
/** What ELK leaves between the boxes inside a group, which does not take the options of the drawing. */
const GROUP_GAP = 20;

export type Positions = Record<string, Point>;

function rootOptions(direction: Direction, aspect: number | undefined): LayoutOptions {
  const wrapping: LayoutOptions = aspect
    ? {
        'elk.layered.wrapping.strategy': 'MULTI_EDGE',
        'elk.aspectRatio': String(aspect),
        'elk.layered.wrapping.additionalEdgeSpacing': '16',
        'elk.layered.wrapping.correctionFactor': '1.2',
      }
    : {};
  return {
    ...wrapping,
    'elk.algorithm': 'layered',
    'elk.direction': direction === 'down' ? 'DOWN' : 'RIGHT',
    'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
    'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    'elk.layered.spacing.nodeNodeBetweenLayers': String(LAYER_GAP),
    'elk.layered.spacing.edgeNodeBetweenLayers': '22',
    'elk.layered.spacing.edgeEdgeBetweenLayers': '12',
    'elk.spacing.nodeNode': String(NODE_GAP),
    'elk.spacing.edgeNode': '22',
    'elk.spacing.edgeEdge': '14',
    'elk.spacing.edgeLabel': '4',
    'elk.spacing.labelNode': '6',
    'elk.layered.mergeEdges': 'false',
    'elk.randomSeed': '1337',
    'elk.padding': '[top=10,left=10,bottom=10,right=10]',
  };
}

/** The spacing that keeps a box off the loops over the corner of another one, when the usual one is less. `loop`: what ELK already leaves for the first loop. */
function cornerOptions(direction: Direction, { right, up, bare }: CornerRoom, loop: number, usual: { layers: number; nodes: number }): LayoutOptions {
  const [layers, nodes] = direction === 'down' ? [up, right] : [right, bare - loop];
  return {
    ...(layers + CORNER_GAP > usual.layers ? { 'elk.layered.spacing.nodeNodeBetweenLayers': String(layers + CORNER_GAP) } : {}),
    ...(nodes + CORNER_GAP > usual.nodes ? { 'elk.spacing.nodeNode': String(nodes + CORNER_GAP) } : {}),
  };
}

const roomOfLeaf = (item: LayoutLeaf): Size => (item.turn ? footprint({ x: 0, y: 0, width: Math.round(item.width), height: Math.round(item.height) }, item.turn) : item);

/** As wide as the title of the group. ELK turns a drawing that goes down, but not the least size of its groups. */
const atLeast = (width: number, direction: Direction): string => (direction === 'down' ? `(0, ${Math.ceil(width)})` : `(${Math.ceil(width)}, 0)`);

const ELK_SIDE = { top: 'NORTH', right: 'EAST', bottom: 'SOUTH', left: 'WEST' } as const satisfies Record<Side, string>;

/** The ports in use of each box, so that the boxes go where the lines between them are straight. ELK knows nothing of a turned box. */
function elkPorts(items: LayoutItem[], edges: readonly LayoutEdgeIn[]): { ports: Map<string, ElkPort[]>; end: (id: string, side: Side | undefined, along: number | undefined) => string } {
  const leaves = new Map(items.flatMap(leavesOf).flatMap((leaf) => ((leaf.turn?.angle ?? 0) === 0 ? [[leaf.id, leaf] as const] : [])));
  const ports = new Map<string, ElkPort[]>();
  const end = (id: string, side: Side | undefined, along: number | undefined): string => {
    const leaf = leaves.get(id);
    if (!leaf || side === undefined || along === undefined) return id;
    const port = `${id}(${side} ${along})`;
    const own = ports.get(id) ?? [];
    if (!own.some((p) => p.id === port)) own.push({ id: port, ...portPoint({ x: 0, y: 0, width: leaf.width, height: leaf.height }, side, along, leaf.turn), width: 0, height: 0, layoutOptions: { 'elk.port.side': ELK_SIDE[side] } });
    ports.set(id, own);
    return port;
  };
  for (const e of edges) {
    end(e.from, e.exit, e.exitAt);
    end(e.to, e.enter, e.enterAt);
  }
  return { ports, end };
}

function toElk(item: LayoutItem, spacing: LayoutOptions, direction: Direction, ports: ReadonlyMap<string, ElkPort[]>): ElkNode {
  if (item.kind === 'leaf') {
    const { width, height } = roomOfLeaf(item);
    const own = ports.get(item.id);
    return { id: item.id, width, height, ...(own ? { ports: own, layoutOptions: { 'elk.portConstraints': 'FIXED_POS' } } : {}) };
  }
  return {
    id: item.id,
    layoutOptions: {
      ...spacing,
      'elk.padding': `[top=${item.padTop},left=${GROUP_PAD},bottom=${GROUP_PAD + (item.padBottom ?? 0)},right=${GROUP_PAD}]`,
      ...(item.minWidth === undefined ? {} : { 'elk.nodeSize.constraints': 'MINIMUM_SIZE', 'elk.nodeSize.minimum': atLeast(item.minWidth, direction) }),
    },
    children: item.children.map((child) => toElk(child, spacing, direction, ports)),
  };
}

function collectBoxes(node: ElkNode, ox: number, oy: number, boxes: Map<string, Box>, offsets: Map<string, Point>): void {
  for (const child of node.children ?? []) {
    const x = ox + (child.x ?? 0);
    const y = oy + (child.y ?? 0);
    boxes.set(child.id, { x: Math.round(x), y: Math.round(y), width: Math.round(child.width ?? 0), height: Math.round(child.height ?? 0) });
    offsets.set(child.id, { x, y });
    collectBoxes(child, x, y, boxes, offsets);
  }
}

function cleanPoints(points: Point[]): Point[] {
  const rounded = points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  const out: Point[] = [];
  for (const p of rounded) {
    const last = out[out.length - 1];
    if (last && last.x === p.x && last.y === p.y) continue;
    const prev = out[out.length - 2];
    if (last && prev && ((prev.x === last.x && last.x === p.x) || (prev.y === last.y && last.y === p.y))) out.pop();
    out.push(p);
  }
  return out;
}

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

/** Every leaf has a saved position, so an ELK layout would only be thrown away. */
export function allPinned(items: LayoutItem[], positions: Positions | undefined): positions is Positions {
  return positions !== undefined && items.flatMap(leafIds).every((id) => positionOf(positions, id) !== undefined);
}

/** The leaves at their ELK sizes, unplaced: all `pinned` needs when `allPinned` holds. */
export function unplaced(items: LayoutItem[]): Layout {
  const boxes = new Map<string, Box>();
  const visit = (item: LayoutItem): void => {
    if (item.kind === 'leaf') boxes.set(item.id, { x: 0, y: 0, width: Math.round(item.width), height: Math.round(item.height) });
    else item.children.forEach(visit);
  };
  items.forEach(visit);
  return { x: 0, y: 0, width: 0, height: 0, boxes, edges: new Map() };
}

export function pinned(items: LayoutItem[], elk: Layout, edges: LayoutEdgeIn[], positions: Positions, extra: Obstacle[] = [], centered?: Set<string>): Layout {
  const boxes = new Map<string, Box>();
  const turns = turnsOf(items);
  const place = (item: LayoutItem): Box | undefined => {
    if (item.kind === 'leaf') {
      const base = elk.boxes.get(item.id);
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
  return { ...bounds([...footprints(boxes, turns).values(), ...linesRoom(laid, turns)]), boxes, edges: laid, route, ...warningsOf(elk) };
}

/** ELK lays the room each turned leaf takes: back to its unrotated box in the middle of it, with the lines on its body. */
function settled(items: LayoutItem[], elk: Layout, edges: LayoutEdgeIn[]): Layout {
  const turned = items.flatMap(leavesOf).filter((l) => l.turn !== undefined);
  if (turned.length === 0) return elk;
  const turns = turnsOf(turned);
  const boxes = new Map(elk.boxes);
  for (const leaf of turned) {
    const room = elk.boxes.get(leaf.id);
    if (!room) continue;
    const { width, height } = { width: Math.round(leaf.width), height: Math.round(leaf.height) };
    const c = center(room);
    boxes.set(leaf.id, { x: Math.round(c.x - width / 2), y: Math.round(c.y - height / 2), width, height });
  }
  const laid = new Map(elk.edges);
  const reached = reachFigures(new Map(edges.flatMap(({ id, from, to }) => (elk.edges.has(id) ? [[id, { from, to, points: elk.edges.get(id)?.points ?? [] }]] : []))), boxes, turns);
  for (const e of edges) {
    const line = elk.edges.get(e.id);
    const from = boxes.get(e.from);
    const to = boxes.get(e.to);
    if (line && from && to) laid.set(e.id, { ...line, points: landEnds(reached.get(e.id) ?? line.points, { box: from, turn: turnIn(turns, e.from) }, { box: to, turn: turnIn(turns, e.to) }) });
  }
  return { ...elk, boxes, edges: laid };
}

/** `corner`: the loops are drawn over the corner of their boxes and take this room there, when it is not the usual one. */
export async function layoutGraph(
  items: LayoutItem[],
  edges: LayoutEdgeIn[],
  direction: Direction,
  aspect?: number,
  positions?: Positions,
  corner?: CornerRoom,
  lanes = false,
): Promise<Layout> {
  if (allPinned(items, positions)) return pinned(items, unplaced(items), edges, positions);
  const elkLayout = settled(items, placedInRust(items, edges, direction, aspect, corner, lanes) ?? (await runElk(items, edges, direction, aspect, corner)), edges);
  if (positions && Object.keys(positions).length > 0) return pinned(items, elkLayout, edges, positions);
  const route = routeContext(items, elkLayout.boxes, edges);
  // ELK gives no line to some arrows of a closed loop that it folds into rows.
  // It has left the room for a loop with big heads, which one laid here would not have. A label with a place of its own needs the wide loop.
  const isKept = (e: LayoutEdgeIn): boolean => !corner && e.loop !== undefined && e.labelAt === undefined;
  const own = edges.filter((e) => (!isKept(e) && ((e.route !== undefined && e.route !== 'ortho') || hasManualPath(e))) || !elkLayout.edges.has(e.id));
  if (own.length === 0) return { ...elkLayout, route };
  const laid = new Map([...elkLayout.edges, ...routeFromContext({ ...route, edges: own })]);
  if (edges.some(isKept)) clearOfLoops(edges, laid, [...footprints(new Map(Object.entries(route.leaves)), route.turns).values()]);
  return { ...elkLayout, edges: laid, route };
}

/** The boxes and the lines placed together by the module of rust/, or nothing for a drawing that it does not know how to do yet. */
function placedInRust(items: LayoutItem[], edges: LayoutEdgeIn[], direction: Direction, aspect?: number, corner?: CornerRoom, lanes = false): Layout | undefined {
  const lab = globalThis as { BOXES?: string; USED?: Record<string, number>; EFFORT?: [number, number, number, number]; PLACING?: number };
  const count = (why: string): undefined => void (lab.USED && (lab.USED[why] = (lab.USED[why] ?? 0) + 1));
  if (lab.BOXES !== 'rust') return undefined;
  const leaves = items.flatMap(leavesOf);
  const ids = new Set(leaves.map(({ id }) => id));
  if (aspect && !items.some((i) => i.kind === 'group')) return count('aspect');
  if (edges.some((e) => e.exitAt !== undefined || e.enterAt !== undefined)) return count('ports');
  if (edges.some((e) => !ids.has(e.from) || !ids.has(e.to))) return count('line to a zone');
  if (leaves.length > LINEAR_LAYOUT_ABOVE) return count('big');
  const start = performance.now();
  const placed = inRustPlace(items, edges, direction, lab.EFFORT ?? [24, 12, 6, 0], roomOfLeaf, corner, lanes);
  lab.PLACING = (lab.PLACING ?? 0) + performance.now() - start;
  count(placed ? 'rust' : isRustReady() ? `failed ${leaves.length} ${edges.length} ${items.map((i) => (i.kind === 'leaf' ? 'b' : `z${i.children.length}`)).join('')}` : 'not loaded');
  return placed;
}

async function runElk(items: LayoutItem[], edges: LayoutEdgeIn[], direction: Direction, aspect?: number, corner?: CornerRoom): Promise<Layout> {
  const hasGroups = items.some((i) => i.kind === 'group');
  const { ports, end } = elkPorts(items, edges);
  const elkEdges: ElkExtendedEdge[] = edges.map((e) => ({
    id: e.id,
    sources: [end(e.from, e.exit, e.exitAt)],
    targets: [end(e.to, e.enter, e.enterAt)],
    labels: e.label ? [{ id: `${e.id}__label`, text: ' ', width: e.label.width, height: e.label.height }] : [],
  }));
  const leaves = items.flatMap(leafIds).length;
  const fast = leaves > FAST_LAYOUT_ABOVE;
  const loop = Math.max(...edges.map((e) => e.loop ?? 0), LOOP_GAP);
  const spacing = (layers: number, nodes: number): LayoutOptions => ({
    ...(corner ? cornerOptions(direction, corner, loop, { layers, nodes }) : {}),
    ...(loop > LOOP_GAP ? { 'elk.spacing.nodeSelfLoop': String(loop) } : {}),
  });
  const layoutOptions = { ...rootOptions(direction, hasGroups ? undefined : aspect), ...spacing(LAYER_GAP, NODE_GAP), ...bigGraphOptions(leaves) };
  // A line needs room in front of each port, also inside a group.
  const hasPorts = edges.some((e) => e.exitAt !== undefined || e.enterAt !== undefined);
  const inGroups = {
    ...(hasPorts ? { 'elk.layered.spacing.nodeNodeBetweenLayers': String(LAYER_GAP), 'elk.spacing.nodeNode': String(NODE_GAP) } : {}),
    ...(hasPorts ? spacing(LAYER_GAP, NODE_GAP) : spacing(GROUP_GAP, GROUP_GAP)),
  };
  const graph: ElkNode = { id: ROOT_ID, layoutOptions, children: items.map((item) => toElk(item, inGroups, direction, ports)), edges: elkEdges };
  const warned = (layout: Layout): Layout => (fast ? { ...layout, warnings: [serverTexts().render.fastLayout(leaves)] } : layout);
  const key = JSON.stringify(graph);
  const cached = layoutCache.get(key);
  if (cached) {
    layoutCache.delete(key);
    layoutCache.set(key, cached);
    return warned(structuredClone(cached));
  }
  elkRuns++;
  const out = await platform.elk(graph);

  const boxes = new Map<string, Box>();
  const offsets = new Map<string, Point>([[ROOT_ID, { x: 0, y: 0 }]]);
  collectBoxes(out, 0, 0, boxes, offsets);

  const laid = new Map<string, LaidEdge>();
  const visit = (node: ElkNode): void => {
    for (const e of node.edges ?? []) {
      const ext = e as ElkExtendedEdge;
      const off = offsets.get(ext.container ?? node.id) ?? { x: 0, y: 0 };
      const section = ext.sections?.[0];
      if (!section) continue;
      const raw: Point[] = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map((p) => ({ x: p.x + off.x, y: p.y + off.y }));
      const lbl = ext.labels?.[0];
      laid.set(ext.id, {
        id: ext.id,
        points: cleanPoints(raw),
        label: lbl
          ? { x: Math.round((lbl.x ?? 0) + off.x), y: Math.round((lbl.y ?? 0) + off.y), width: lbl.width ?? 0, height: lbl.height ?? 0 }
          : undefined,
      });
    }
    for (const c of node.children ?? []) visit(c);
  };
  visit(out);

  const size = { x: 0, y: 0, width: Math.ceil(out.width ?? 0), height: Math.ceil(out.height ?? 0) };
  const layout: Layout = { ...size, boxes, edges: laid };
  layoutCache.set(key, structuredClone(layout));
  for (const old of layoutCache.keys()) {
    if (layoutCache.size <= LAYOUT_CACHE_SIZE) break;
    layoutCache.delete(old);
  }
  return warned(layout);
}
