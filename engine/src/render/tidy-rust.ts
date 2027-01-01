import type { Box, Point } from './geometry.js';
import type { Layout } from './graph.js';
import { Memory } from './memory.js';
import { besidePort, docksOf, hasManualPath, type Dock, type LaidEdge, type LayoutEdgeIn, type RouteContext, type TidyRoom } from './route.js';
import { Answer, askRust } from './rust-module.js';
import { footprint, landEnds, turnIn, type Turn, type Turns } from './turn.js';

/*
 * The last look at the lines of a graph before they are drawn. What is wrong with a line, and how it is put right, is all in
 * rust/src/tidy.rs: here a drawing is written for it and its answer is read. Without the module the lines stay as they were laid.
 */

interface Line extends LaidEdge {
  edge: LayoutEdgeIn;
  /** Its way stays. */
  isFixed: boolean;
  /** The ports it is joined to: these ends stay in their place. */
  docks: readonly [from: Dock | undefined, to: Dock | undefined];
}

/** What the lines are put right with. */
interface Drawing {
  bodies: ReadonlyMap<string, Box>;
  centered: ReadonlySet<string>;
  turns: Turns | undefined;
  outlines: Turns;
  frames: readonly Box[];
  titles: readonly Box[];
  lines: readonly Line[];
  /** A line already got its ends on its pieces, so the answer has to have them all. */
  isLanded: boolean;
}

/** An end farther than this from the piece is seen in the air. */
const LOOSE = 1.5;

/** The line with its ends on the pieces, when a piece is not as wide as its box where they come. */
function landed(edge: LayoutEdgeIn, points: Point[], { bodies, turns, outlines }: Pick<Drawing, 'bodies' | 'turns' | 'outlines'>): Point[] {
  const end = (id: string, isPlaced: boolean): { box: Box; turn: Turn | undefined } => ({ box: bodies.get(id) ?? { x: 0, y: 0, width: 0, height: 0 }, turn: isPlaced || turnIn(turns, id) ? undefined : turnIn(outlines, id) });
  const [from, to] = [end(edge.from, edge.exitAt !== undefined), end(edge.to, edge.enterAt !== undefined)];
  if (!from.turn && !to.turn) return points;
  const next = landEnds(points, from, to);
  const isLoose = (p: Point | undefined, q: Point | undefined): boolean => p !== undefined && q !== undefined && Math.hypot(p.x - q.x, p.y - q.y) > LOOSE;
  return isLoose(points[0], next[0]) || isLoose(points.at(-1), next.at(-1)) ? next : points;
}

function drawingOf({ leaves, edges, centered, turns }: RouteContext, laidOut: ReadonlyMap<string, LaidEdge>, { frames = [], titles = [], fixed, outlines = {} }: TidyRoom): Drawing {
  const bodies = new Map(Object.entries(leaves).filter(([id]) => !id.endsWith('__empty')));
  const allDocks = docksOf(edges, bodies, turns);
  let isLanded = false;
  const lines = edges.flatMap((edge): Line[] => {
    const laid = laidOut.get(edge.id);
    if (!laid || laid.points.length < 2) return [];
    const { s, t } = allDocks.get(edge.id) ?? {};
    const docks = [s && { ...s, point: besidePort(s) }, t && { ...t, point: besidePort(t) }] as const;
    const own = { ...edge, exit: docks[0] ? undefined : edge.exit, enter: docks[1] ? undefined : edge.enter };
    const isKept = fixed?.includes(edge.id) === true;
    const isFixed = isKept || (edge.route !== undefined && edge.route !== 'ortho') || edge.from === edge.to || hasManualPath(own) || !bodies.has(edge.from) || !bodies.has(edge.to);
    const points = isKept ? laid.points : landed(edge, laid.points, { bodies, turns, outlines });
    isLanded ||= points !== laid.points;
    return [{ ...laid, points, edge, isFixed, docks }];
  });
  return { bodies, centered: new Set(centered), turns, outlines, frames, titles, lines, isLanded };
}

const SIDE = { left: 0, right: 1, top: 2, bottom: 3 } as const;
const STYLE = { ortho: 0, curved: 1, straight: 2 } as const;

/** The cosine and the sine of a turn back, exact at the quarters as in `rotatePoint`. */
function backOf(angle: number): [number, number] {
  const a = (360 - angle) % 360;
  if (a % 90 === 0) return [[1, 0, -1, 0][a / 90] ?? 1, [0, 1, 0, -1][a / 90] ?? 0];
  const rad = (a * Math.PI) / 180;
  return [Math.cos(rad), Math.sin(rad)];
}

/** Writes the drawing as numbers in the order that `Reader` of rust/src/lib.rs takes them. */
function numbersOf({ bodies, centered, turns, outlines, frames, titles, lines, isLanded }: Drawing): number[] {
  const out: number[] = [];
  const point = ({ x, y }: Point): unknown => out.push(x, y);
  const box = (b: Box): unknown => out.push(b.x, b.y, b.width, b.height);
  const many = <T>(list: readonly T[], write: (item: T) => unknown): void => {
    out.push(list.length);
    for (const item of list) write(item);
  };
  const maybe = <T>(value: T | undefined, write: (value: T) => unknown): void => {
    out.push(value === undefined ? 0 : 1);
    if (value !== undefined) write(value);
  };
  const turn = ({ angle, outline, figure }: Turn): void => {
    out.push(...backOf(angle));
    maybe(outline, (way) => many(way, (line) => many(line, point)));
    maybe(figure, box);
  };
  const ids = new Map([...bodies.keys()].map((id, n) => [id, n]));
  /** The ones without a box come after all the others. */
  const idOf = (id: string): number => {
    const known = ids.get(id);
    if (known !== undefined) return known;
    ids.set(id, ids.size);
    return ids.size - 1;
  };
  const ports = new Map<string, number>();
  const dock = ({ side, point: at, port }: Dock): void => {
    if (!ports.has(port)) ports.set(port, ports.size);
    out.push(SIDE[side], at.x, at.y, ports.get(port) as number);
  };
  out.push(Number(isLanded));
  many([...bodies], ([id, body]) => {
    box(body);
    box(footprint(body, turnIn(turns, id)));
    out.push(Number(centered.has(id)));
    maybe(turnIn(turns, id), turn);
    maybe(turnIn(outlines, id), turn);
  });
  many(frames, box);
  many(titles, box);
  many(lines, ({ edge, isFixed, docks, points, label }) => {
    out.push(idOf(edge.from), idOf(edge.to), Number(isFixed), STYLE[edge.route ?? 'ortho'], edge.side ?? 0, Number(edge.labelAt !== undefined), Number(edge.clear === true), Number(edge.exitAt !== undefined), Number(edge.enterAt !== undefined));
    maybe(edge.label, ({ width, height }) => out.push(width, height));
    for (const end of docks) maybe(end, dock);
    many(points, point);
    maybe(label, box);
  });
  return out;
}

/** The lines already put right, as text so that nobody can change them: most edits of a document leave its boxes and lines in their place. */
const tidyMemory = new Memory<string>(64, 8_000_000);
let tidyRuns = 0;

/** How many drawings were really looked at, and not found in the memory; for tests. */
export const tidyRunCount = (): number => tidyRuns;

/** The lines that get another place, or nothing when they all stay. */
function linesPutRight(route: RouteContext, laid: ReadonlyMap<string, LaidEdge>, room: TidyRoom): LaidEdge[] | undefined {
  // All that `drawingOf` reads: a new datum there has to be here too.
  const key = JSON.stringify([route.edges, route.leaves, route.centered, route.turns ?? null, [...laid], room]);
  const known = tidyMemory.get(key);
  if (known !== undefined) return (JSON.parse(known) as LaidEdge[] | null) ?? undefined;
  tidyRuns++;
  const drawing = drawingOf(route, laid, room);
  const data = askRust('tidy', numbersOf(drawing));
  const read = data && new Answer(data);
  // The module answers nothing when all the lines stay.
  const lines = read && data.length > 0 ? drawing.lines.map(({ id }) => read.line(id)) : drawing.isLanded ? drawing.lines.map(({ id, points, label }): LaidEdge => ({ id, points, ...(label ? { label } : {}) })) : undefined;
  // What was not put right can be later, when there is a module.
  if (data) {
    const text = JSON.stringify(lines ?? null);
    tidyMemory.keep(key, text, text.length);
  }
  return lines;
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
