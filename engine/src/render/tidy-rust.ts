import type { Box, Point } from './geometry.js';
import type { Dock, LaidEdge } from './route.js';
import type { Line } from './tidy.js';
import type { CornerRoom } from './corner-loops.js';
import type { Layout, LayoutItem, LayoutLeaf } from './graph.js';
import type { LayoutEdgeIn } from './route.js';
import type { Size } from './geometry.js';
import { WASM } from './tidy-wasm.js';
import { turnIn, type Turn, type Turns } from './turn.js';

/** What the module of rust/ has. */
interface RustTidy {
  memory: WebAssembly.Memory;
  room: (size: number) => number;
  answer: () => number;
  tidy: () => number;
  place: () => number;
}

/** What the lines are put right with. */
export interface TidyDrawing {
  bodies: ReadonlyMap<string, Box>;
  boxes: ReadonlyMap<string, Box>;
  centered: ReadonlySet<string>;
  turns: Turns | undefined;
  outlines: Turns;
  frames: readonly Box[];
  titles: readonly Box[];
  lines: readonly Line[];
  isLanded: boolean;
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
function numbersOf({ bodies, boxes, centered, turns, outlines, frames, titles, lines, isLanded }: TidyDrawing): number[] {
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
    box(boxes.get(id) ?? body);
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

let rust: RustTidy | undefined;
let loading: Promise<void> | undefined;

async function load(): Promise<void> {
  const { instance } = await WebAssembly.instantiate(Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0)));
  rust = instance.exports as unknown as RustTidy;
}

/** Gets the module ready. It never fails: where WebAssembly is not allowed, the lines are put right without it. */
export const rustReady = (): Promise<void> => (loading ??= load().catch(() => undefined));

function runIn({ memory, room, answer, tidy }: RustTidy, drawing: TidyDrawing): Map<string, LaidEdge> | undefined {
  const numbers = numbersOf(drawing);
  const start = room(numbers.length);
  new Float64Array(memory.buffer, start, numbers.length).set(numbers);
  const length = tidy();
  if (length === 0) return undefined;
  const data = new Float64Array(memory.buffer, answer(), length);
  let n = 0;
  const next = (): number => data[n++] as number;
  return new Map(drawing.lines.map(({ id }) => {
    const label = { x: next(), y: next(), width: next(), height: next() };
    const points = Array.from({ length: next() }, (): Point => ({ x: next(), y: next() }));
    return [id, { id, points, ...(Number.isNaN(label.x) ? {} : { label }) }];
  }));
}

/** The lines put right, without them when they all stay. Nothing at all when the module is not ready or it stopped. */
export function inRust(drawing: TidyDrawing): { lines: Map<string, LaidEdge> | undefined } | undefined {
  if (!rust) return undefined;
  try {
    return { lines: runIn(rust, drawing) };
  } catch {
    // A module that stopped is not good for another drawing: the next one gets a new one.
    rust = loading = undefined;
    return undefined;
  }
}

/** The boxes and the lines of a graph, placed together. `sizeOf`: the room that each box takes. */
export function inRustPlace(items: readonly LayoutItem[], edges: readonly LayoutEdgeIn[], direction: string, effort: readonly number[], sizeOf: (leaf: LayoutLeaf) => Size, corner?: CornerRoom, lanes = false): Layout | undefined {
  if (!rust) return undefined;
  const leaves: { id: string; zone: number; size: Size }[] = [];
  const zones: { id: string; parent: number; top: number; bottom: number; wide: number }[] = [];
  const visit = (item: LayoutItem, zone: number): void => {
    if (item.kind === 'leaf') {
      leaves.push({ id: item.id, zone, size: sizeOf(item) });
      return;
    }
    zones.push({ id: item.id, parent: zone, top: item.padTop, bottom: 16 + (item.padBottom ?? 0), wide: item.minWidth ?? 0 });
    const own = zones.length;
    for (const child of item.children) visit(child, own);
  };
  for (const item of items) visit(item, 0);
  const at = new Map(leaves.map(({ id }, n) => [id, n]));
  const numbers = [
    direction === 'down' ? 1 : 0, lanes ? 1 : 0,
    ...(corner ? [1, corner.right, corner.up] : [0]),
    leaves.length, ...leaves.flatMap(({ size, zone }) => [Math.round(size.width), Math.round(size.height), zone, 0]),
    zones.length, ...zones.flatMap(({ parent, top, bottom, wide }) => [parent, top, bottom, Math.ceil(wide)]),
    edges.length, ...edges.flatMap((e) => [at.get(e.from) ?? 0, at.get(e.to) ?? 0, ...(e.label ? [1, e.label.width, e.label.height] : [0]), e.loop ?? 0]),
    ...effort,
  ];
  try {
    const start = rust.room(numbers.length);
    new Float64Array(rust.memory.buffer, start, numbers.length).set(numbers);
    const length = rust.place();
    if (length === 0) return undefined;
    const data = new Float64Array(rust.memory.buffer, rust.answer(), length);
    let n = 0;
    const next = (): number => data[n++] as number;
    const [width, height] = [next(), next()];
    const boxes = new Map([...leaves, ...zones].map(({ id }) => [id, { x: next(), y: next(), width: next(), height: next() }]));
    const lines = new Map(edges.map(({ id }): [string, LaidEdge] => {
      const label = { x: next(), y: next(), width: next(), height: next() };
      const points = Array.from({ length: next() }, (): Point => ({ x: next(), y: next() }));
      return [id, { id, points, ...(Number.isNaN(label.x) ? {} : { label }) }];
    }));
    return { x: 0, y: 0, width, height, boxes, edges: lines };
  } catch (error) {
    if ((globalThis as { LOUD?: boolean }).LOUD) console.error(error);
    rust = loading = undefined;
    return undefined;
  }
}

export const isRustReady = (): boolean => rust !== undefined;
