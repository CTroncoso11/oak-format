import type { Box, Point, LineEnd } from '../render/geometry.js';
import type { Check } from './check.js';
import { BLACK, WHITE, type Rgba } from './color.js';
import { apart, boxOf, boxOfRegion, regionOfBox, shifted, simplified, unionOf, unit, sub, type Region } from '../geometry.js';
import type { Indexing } from './indexing.js';
import { checkSnapshot } from './lint.js';
import type { Limits } from './policy.js';
import type { Finding, LabelItem, LabelRole, MarkerItem, NodeItem, PaintItem, Profile, RouteItem, RuleId, Snapshot, TextRun } from './types.js';

/*
 * Snapshots made by hand, only for the tests: 1 unit is 1 pixel, everything is seen and opaque, and what is not said is what a usual
 * drawing has. A place is `[x, y]` and a box is `[x, y, width, height]`.
 */

export type Spot = readonly [x: number, y: number];
export type Rect = readonly [x: number, y: number, width: number, height: number];

export const spot = ([x, y]: Spot): Point => ({ x, y });
export const rect = ([x, y, width, height]: Rect): Box => ({ x, y, width, height });
export const ring = (...points: Spot[]): Region => [points.map(spot)];

/** A piece with the id `node:<name>`. */
export const node = (name: string, box: Rect, extra: Partial<NodeItem> = {}): NodeItem => {
  const body = extra.body ?? regionOfBox(rect(box));
  return { id: `${extra.kind === 'frame' || extra.kind === 'shape' ? extra.kind : 'node'}:${name}`, name, kind: 'node', z: 10, opacity: 1, border: 1, box: boxOfRegion(body) ?? rect(box), ...extra, body };
};

/** A frame with the id `frame:<name>`: `parent: 'frame:<name>'` puts a piece inside. */
export const frame = (name: string, box: Rect, extra: Partial<NodeItem> = {}): NodeItem => node(name, box, { kind: 'frame', z: 1, ...extra });

/** A connection with the id `edge:<index>`, with right angles and without heads. More than one list of points is a line with holes. */
export function route(index: number, ends: string, points: readonly Spot[] | readonly (readonly Spot[])[], extra: Partial<RouteItem> = {}): RouteItem {
  const [from, to] = ends.split('>').map((name) => name.trim());
  const lines = (Array.isArray(points[0]?.[0]) ? (points as readonly (readonly Spot[])[]) : [points as readonly Spot[]]).map((line) => line.map(spot));
  const own: RouteItem = {
    id: `edge:${index}`,
    index,
    contract: 'ortho',
    isManual: false,
    corners: lines,
    cuts: new Map(),
    subpaths: lines.map((line) => ({ points: line, closed: false })),
    width: 1,
    color: BLACK,
    isDashed: false,
    markers: [],
    box: { x: 0, y: 0, width: 0, height: 0 },
    z: 20 + index,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...extra,
  };
  return { ...own, box: extra.box ?? (unionOf([...own.subpaths.flatMap((s) => boxOf(s.points) ?? []), ...own.markers.map((m) => m.box)]) as Box) };
}

/** A head with its own shape. */
export const marker = (index: number, at: LineEnd, region: Region, tip: Spot, way: Spot, extra: Partial<MarkerItem> = {}): MarkerItem => {
  const across = region.flat().map((p) => Math.abs((p.x - tip[0]) * -way[1] + (p.y - tip[1]) * way[0]));
  return { id: `edge:${index}@${at}`, route: `edge:${index}`, at, region, tip: spot(tip), way: spot(way), half: Math.max(0, ...across), box: boxOfRegion(region) as Box, z: 20 + index, ...extra };
};

/** The same connection with a triangle at its end, of this length and this half width. */
export function withHead(own: RouteItem, length = 8, half = 4): RouteItem {
  const line = simplified(own.subpaths.at(-1)?.points ?? []);
  const [before, tip] = [line.at(-2), line.at(-1)];
  if (!before || !tip) return own;
  const way = unit(sub(tip, before));
  const side = (by: number): Spot => [tip.x - way.x * length - way.y * by, tip.y - way.y * length + way.x * by];
  const head = marker(own.index, 'end', ring([tip.x, tip.y], side(half), side(-half)), [tip.x, tip.y], [way.x, way.y]);
  return { ...own, markers: [...own.markers, head], box: unionOf([own.box, head.box]) as Box };
}

/** A line of text whose ink is exactly this box. */
export const run = (text: string, ink: Rect, extra: Partial<TextRun> = {}): TextRun => {
  const box = rect(ink);
  return { id: `text:${text}`, text, start: { x: box.x, y: box.y + box.height }, end: { x: box.x + box.width, y: box.y + box.height }, ink: regionOfBox(box), box, size: 12, shown: 12, thinnest: 12, weight: 400, family: 'Lato', color: BLACK, opacity: 1, z: 30, confidence: 'measured', ...extra };
};

/** A text of a connection (`edge:0`), of a piece (`node:a`) or of nobody. */
export function label(owner: string | undefined, text: string, ink: Rect, extra: Partial<LabelItem> = {}): LabelItem {
  const runs = extra.runs ?? [run(text, ink)];
  const role: LabelRole = owner === undefined ? 'loose' : owner.startsWith('edge:') ? 'edge' : owner.startsWith('frame:') ? 'frame' : 'node';
  return { id: `label:${owner ?? 'loose'}:${text}`, role, runs, box: unionOf(runs.map((r) => r.box)) as Box, z: 30, isPinned: false, ...(owner === undefined ? {} : { owner }), ...extra };
}

export const paint = (id: string, box: Rect, fill: Rgba | undefined, extra: Partial<PaintItem> = {}): PaintItem => ({ id: `paint:${id}`, box: rect(box), z: 5, classes: new Set(), region: regionOfBox(rect(box)), strokeWidth: 0, isDashed: false, ...(fill ? { fill } : {}), ...extra });

export type Scene = Partial<Omit<Snapshot, 'context' | 'canvas'>> & { canvas?: Rect; scale?: number; context?: Partial<Snapshot['context']> };

export const scene = ({ canvas = [-1000, -1000, 4000, 4000], scale = 1, context, ...own }: Scene = {}): Snapshot => ({
  context: { theme: 'light', scale, timeMs: 0, ...context },
  type: 'flow',
  canvas: rect(canvas),
  nodes: [],
  routes: [],
  labels: [],
  paints: [],
  broken: [],
  reserves: [],
  background: WHITE,
  isTransparent: false,
  unread: [],
  confidence: 'measured',
  ...own,
});

/** What one rule says of a snapshot. */
export function look(id: RuleId, snapshot: Snapshot, options: { profile?: Profile; indexing?: Indexing; limits?: Partial<Limits> } = {}): { findings: Finding[]; counts: NonNullable<Check['counts'][RuleId]>; check: Check } {
  const check = checkSnapshot(snapshot, { ...options, rules: [id] });
  return { findings: check.findings, counts: check.counts[id] ?? { pass: 0, fail: 0, unknown: 0, suppressed: 0, na: 0 }, check };
}

/** The same drawing in another place. */
export function moved(snapshot: Snapshot, by: Point): Snapshot {
  const box = (b: Box): Box => ({ ...b, x: b.x + by.x, y: b.y + by.y });
  const point = (p: Point): Point => ({ x: p.x + by.x, y: p.y + by.y });
  const line = <T extends { points: Point[] }>(s: T): T => ({ ...s, points: s.points.map(point) });
  return {
    ...snapshot,
    canvas: box(snapshot.canvas),
    nodes: snapshot.nodes.map((n) => ({ ...n, box: box(n.box), body: shifted(n.body, by) })),
    routes: snapshot.routes.map((r) => ({
      ...r,
      box: box(r.box),
      corners: r.corners.map((c) => c.map(point)),
      subpaths: r.subpaths.map(line),
      markers: r.markers.map((m) => ({ ...m, box: box(m.box), region: shifted(m.region, by), tip: point(m.tip) })),
      ...(r.region ? { region: shifted(r.region, by) } : {}),
    })),
    labels: snapshot.labels.map((l) => ({
      ...l,
      box: box(l.box),
      runs: l.runs.map((r) => ({ ...r, box: box(r.box), ink: shifted(r.ink, by), start: point(r.start), end: point(r.end) })),
      ...(l.mask ? { mask: shifted(l.mask, by) } : {}),
      ...(l.anchor ? { anchor: point(l.anchor) } : {}),
      ...(l.room ? { room: box(l.room) } : {}),
    })),
    paints: snapshot.paints.map((p) => ({ ...p, box: box(p.box), region: shifted(p.region, by), ...(p.line ? { line: p.line.map(line) } : {}) })),
    reserves: snapshot.reserves.map((r) => ({ ...r, box: box(r.box) })),
    ...(snapshot.legend ? { legend: { ...snapshot.legend, box: box(snapshot.legend.box), region: shifted(snapshot.legend.region, by) } } : {}),
  };
}

/** The same drawing with each straight run of its lines cut in parts. */
export function cutInParts(snapshot: Snapshot, parts: number): Snapshot {
  const cut = (line: readonly Point[]): Point[] => [...line.slice(0, 1), ...line.slice(1).flatMap((b, i) => Array.from({ length: parts }, (_, k) => (k === parts - 1 ? b : { x: (line[i] as Point).x + ((b.x - (line[i] as Point).x) * (k + 1)) / parts, y: (line[i] as Point).y + ((b.y - (line[i] as Point).y) * (k + 1)) / parts })))].filter((p, i, all) => i === 0 || apart(p, all[i - 1] as Point) > 0);
  return { ...snapshot, routes: snapshot.routes.map((r) => ({ ...r, corners: r.corners.map(cut), subpaths: r.subpaths.map((s) => ({ ...s, points: cut(s.points) })) })) };
}

/** The numbers of a seed (mulberry32): the same ones each time, without a clock and without a library. */
export function numbersFrom(seed: number): { next: () => number; int: (from: number, to: number) => number; pick: <T>(list: readonly T[]) => T } {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  const int = (from: number, to: number): number => from + Math.floor(next() * (to - from + 1));
  return { next, int, pick: (list) => list[int(0, list.length - 1)] as (typeof list)[number] };
}
