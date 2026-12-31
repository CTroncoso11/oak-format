import { measure, wrap, type TextStyle } from '../text.js';
import { findLoop } from '../model/parts/sankey.js';
import { ellipsize } from './chart-common.js';
import type { Anchor } from './pen.js';

export const BAR = 14;
export const TITLE_STYLE = { size: 12, weight: 600 } satisfies TextStyle;
export const VALUE_STYLE = { size: 10 } satisfies TextStyle;
export const TITLE_LINE = 14;
export const VALUE_LINE = 13;
const LABEL_WIDTH = 130;
const LABEL_LINES = 3;
const LABEL_GAP = 6;
const MIN_SIZE = 2;
const GAP = 14;
const RUN = 90;
const SPAN = { right: 420, down: 720 } as const;
const SWEEPS = 8;
const RELAX = 6;

export type SankeyDirection = 'right' | 'down';
export interface FlowLink {
  from: string;
  to: string;
  value: number;
  /** The colour step: bands with the same group share a colour. */
  group?: string;
}
export interface FlowNode {
  id: string;
  title?: string;
  /** The lowest level it can have. */
  level?: number;
}
export interface SankeyInput {
  nodes: readonly FlowNode[];
  links: readonly FlowLink[];
  direction?: SankeyDirection;
  /** The second line of the label of a node; its width counts in the layout. */
  detail?: (value: number, share: number) => string;
  /** Where a point of a node is seen, with the look of that one. */
  seen?: (id: string, box: Rect, p: Point) => Point;
}
export interface Point {
  x: number;
  y: number;
}
export interface Rect extends Point {
  width: number;
  height: number;
}
export interface PlacedNode {
  id: string;
  title: string;
  level: number;
  value: number;
  /** From 0 to 1, of what enters the diagram. */
  share: number;
  box: Rect;
  lines: string[];
  detail: string;
  label: Point & { anchor: Anchor; box: Rect };
}
export interface PlacedBand {
  index: number;
  from: string;
  to: string;
  value: number;
  group?: string;
  thickness: number;
  path: string;
}
export interface SankeyLayout {
  nodes: PlacedNode[];
  bands: PlacedBand[];
  bounds: Rect;
  /** What enters the diagram: the whole of every share. */
  total: number;
  crossings: number;
}

export class SankeyLoopError extends Error {
  readonly code = 'sankey-loop';
  constructor(readonly loop: readonly string[]) {
    super(`sankey-loop: ${loop.join(' -> ')}`);
  }
}

export function nodeIds(nodes: readonly FlowNode[], links: readonly FlowLink[]): string[] {
  return [...new Set([...nodes.map((n) => n.id), ...links.flatMap((l) => [l.from, l.to])])];
}

/** Level of each node by the longest path from a source. */
export function sankeyLevels(nodes: readonly FlowNode[], links: readonly FlowLink[]): Map<string, number> {
  const found = findLoop(links);
  if (found) throw new SankeyLoopError(found.loop);
  const level = new Map(nodeIds(nodes, links).map((id) => [id, 0]));
  for (const n of nodes) level.set(n.id, n.level ?? 0);
  const waiting = new Map<string, number>();
  const out = new Map<string, string[]>();
  for (const { from, to } of links) {
    waiting.set(to, (waiting.get(to) ?? 0) + 1);
    out.set(from, [...(out.get(from) ?? []), to]);
  }
  const queue = [...level.keys()].filter((id) => !waiting.has(id));
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i] as string;
    for (const to of out.get(id) ?? []) {
      level.set(to, Math.max(level.get(to) ?? 0, (level.get(id) ?? 0) + 1));
      waiting.set(to, (waiting.get(to) ?? 0) - 1);
      if (waiting.get(to) === 0) queue.push(to);
    }
  }
  return level;
}

/** A node, or the place that a long band takes in a level it only crosses. */
interface Item {
  id?: string;
  size: number;
  slot: number;
  centre: number;
  before: Segment[];
  after: Segment[];
}
interface Segment {
  a: Item;
  b: Item;
  thickness: number;
  /** Across position of the top edge at each end. */
  start: number;
  end: number;
}

const places = (layer: readonly Item[]): Map<Item, number> => new Map(layer.map((item, i) => [item, i]));

function crossingsOf(layers: Item[][]): number {
  let total = 0;
  for (let l = 0; l + 1 < layers.length; l++) {
    const next = places(layers[l + 1] ?? []);
    const ends = (layers[l] ?? []).flatMap((item) => item.after.map((s) => next.get(s.b) ?? 0).sort((x, y) => x - y));
    for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) if ((ends[i] ?? 0) > (ends[j] ?? 0)) total++;
  }
  return total;
}

function byBarycentre(layer: Item[], fixed: readonly Item[], side: 'before' | 'after'): Item[] {
  const at = places(fixed);
  const own = places(layer);
  const key = (item: Item): number => {
    const found = item[side].map((s) => at.get(side === 'before' ? s.a : s.b) ?? 0);
    return found.length ? found.reduce((n, v) => n + v, 0) / found.length : (own.get(item) ?? 0);
  };
  return [...layer].sort((a, b) => key(a) - key(b));
}

/** Swaps neighbours while that takes crossings away. */
function transpose(layers: Item[][]): void {
  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l] ?? [];
    const prev = places(layers[l - 1] ?? []);
    const next = places(layers[l + 1] ?? []);
    const crossed = (u: Item, v: Item): number => {
      let n = 0;
      for (const s of u.before) for (const t of v.before) if ((prev.get(s.a) ?? 0) > (prev.get(t.a) ?? 0)) n++;
      for (const s of u.after) for (const t of v.after) if ((next.get(s.b) ?? 0) > (next.get(t.b) ?? 0)) n++;
      return n;
    };
    for (let better = true; better; ) {
      better = false;
      for (let i = 0; i + 1 < layer.length; i++) {
        const u = layer[i] as Item;
        const v = layer[i + 1] as Item;
        if (crossed(v, u) < crossed(u, v)) {
          layer[i] = v;
          layer[i + 1] = u;
          better = true;
        }
      }
    }
  }
}

function order(start: Item[][]): { layers: Item[][]; crossings: number } {
  const layers = start.map((l) => [...l]);
  let best = { layers: layers.map((l) => [...l]), crossings: crossingsOf(layers) };
  for (let sweep = 0; sweep < SWEEPS && best.crossings > 0; sweep++) {
    const down = sweep % 2 === 0;
    for (let k = 1; k < layers.length; k++) {
      const l = down ? k : layers.length - 1 - k;
      layers[l] = byBarycentre(layers[l] ?? [], layers[down ? l - 1 : l + 1] ?? [], down ? 'before' : 'after');
    }
    transpose(layers);
    const crossings = crossingsOf(layers);
    if (crossings < best.crossings) best = { layers: layers.map((l) => [...l]), crossings };
  }
  return best;
}

/** Stacks each level and then pulls each node towards its neighbours, keeping order and gaps. */
function place(layers: Item[][]): void {
  const length = (layer: Item[]): number => layer.reduce((n, i) => n + i.slot + GAP, -GAP);
  const tallest = Math.max(...layers.map(length));
  for (const layer of layers) {
    let at = (tallest - length(layer)) / 2;
    for (const item of layer) {
      item.centre = at + item.slot / 2;
      at += item.slot + GAP;
    }
  }
  for (let round = 0; round < RELAX; round++) {
    const forward = round % 2 === 0;
    for (const layer of forward ? layers : [...layers].reverse()) {
      const wanted = layer.map((item) => {
        const links = (forward ? item.before : item.after).map((s) => ({ other: forward ? s.a : s.b, weight: s.thickness }));
        const weight = links.reduce((n, l) => n + l.weight, 0);
        return weight ? links.reduce((n, l) => n + l.other.centre * l.weight, 0) / weight : item.centre;
      });
      let top = 0;
      layer.forEach((item, i) => {
        item.centre = Math.max(wanted[i] ?? 0, top + item.slot / 2);
        top = item.centre + item.slot / 2 + GAP;
      });
      let bottom = tallest;
      for (let i = layer.length - 1; i >= 0; i--) {
        const item = layer[i] as Item;
        item.centre = Math.min(item.centre, bottom - item.slot / 2);
        bottom = item.centre - item.slot / 2 - GAP;
      }
    }
  }
}

/** Bands leave and enter a bar in the order of their other ends, so they do not cross at the node. */
function ports(layers: Item[][]): void {
  for (const item of layers.flat()) {
    for (const side of ['before', 'after'] as const) {
      const list = [...item[side]].sort((s, t) => (side === 'before' ? s.a.centre - t.a.centre : s.b.centre - t.b.centre));
      let at = item.centre - list.reduce((n, s) => n + s.thickness, 0) / 2;
      for (const s of list) {
        if (side === 'before') s.end = at;
        else s.start = at;
        at += s.thickness;
      }
    }
  }
}

function labelLines(title: string): string[] {
  const all = wrap(title, LABEL_WIDTH, TITLE_STYLE).filter(Boolean);
  const kept = all.slice(0, LABEL_LINES);
  if (all.length > LABEL_LINES) kept[LABEL_LINES - 1] = `${kept[LABEL_LINES - 1] ?? ''}…`;
  return (kept.length ? kept : ['']).map((line) => ellipsize(line, LABEL_WIDTH, TITLE_STYLE));
}

const round = (n: number): number => Math.round(n * 100) / 100;

/** A sum over the largest number there is would be infinite, and no size comes out of that. */
const finite = (sum: number): number => Math.min(sum, Number.MAX_VALUE);

export function layoutSankey(input: SankeyInput): SankeyLayout {
  const { nodes, links, direction = 'right', detail = () => '', seen = (_id, _box, p) => p } = input;
  const right = direction === 'right';
  const level = sankeyLevels(nodes, links);
  const ids = [...level.keys()];
  const titles = new Map(nodes.map((n) => [n.id, n.title]));
  const sum = (list: readonly FlowLink[]): number => finite(list.reduce((n, l) => n + l.value, 0));
  const into = new Map(ids.map((id) => [id, links.filter((l) => l.to === id)]));
  const from = new Map(ids.map((id) => [id, links.filter((l) => l.from === id)]));
  const value = new Map(ids.map((id) => [id, Math.max(sum(into.get(id) ?? []), sum(from.get(id) ?? []))]));
  const total = ids.filter((id) => !into.get(id)?.length).reduce((n, id) => finite(n + (value.get(id) ?? 0)), 0);
  const depth = Math.max(0, ...level.values());
  const columns = Array.from({ length: depth + 1 }, (_, l) => ids.filter((id) => level.get(id) === l));
  const span = SPAN[direction];
  const crossing = (l: number): number => sum(links.filter((k) => (level.get(k.from) ?? 0) < l && (level.get(k.to) ?? 0) > l));
  const scales = columns.map((column, l) => {
    const flow = finite(column.reduce((n, id) => n + (value.get(id) ?? 0), crossing(l)));
    return flow ? Math.max(span - GAP * (column.length - 1), span * 0.4) / flow : Infinity;
  });
  const fit = Math.min(...scales);
  const scale = Number.isFinite(fit) ? fit : 1;
  const thick = (v: number): number => Math.max(MIN_SIZE, v * scale);

  const texts = new Map(
    ids.map((id) => {
      const lines = labelLines(titles.get(id) ?? id);
      const second = detail(value.get(id) ?? 0, total ? (value.get(id) ?? 0) / total : 0);
      const width = Math.ceil(Math.max(...lines.map((l) => measure(l, TITLE_STYLE)), measure(second, VALUE_STYLE)));
      return [id, { lines, detail: second, width, height: lines.length * TITLE_LINE + (second ? VALUE_LINE : 0) }];
    }),
  );
  const item = (size: number, slot: number, id?: string): Item => ({ id, size, slot: Math.max(size, slot), centre: 0, before: [], after: [] });
  const items = new Map(
    ids.map((id) => {
      const stack = (list: readonly FlowLink[]): number => list.reduce((n, l) => n + thick(l.value), 0);
      const size = Math.max(thick(value.get(id) ?? 0), stack(into.get(id) ?? []), stack(from.get(id) ?? []));
      const label = texts.get(id);
      return [id, item(size, (right ? label?.height : label?.width) ?? 0, id)];
    }),
  );
  const layers = columns.map((column) => column.map((id) => items.get(id) as Item));
  const chains = links.map((link) => {
    const thickness = thick(link.value);
    const chain: Segment[] = [];
    let a = items.get(link.from) as Item;
    const last = level.get(link.to) ?? 0;
    for (let l = (level.get(link.from) ?? 0) + 1; l <= last; l++) {
      const b = l === last ? (items.get(link.to) as Item) : item(thickness, thickness);
      if (l < last) layers[l]?.push(b);
      const segment: Segment = { a, b, thickness, start: 0, end: 0 };
      a.after.push(segment);
      b.before.push(segment);
      chain.push(segment);
      a = b;
    }
    return chain;
  });
  const ordered = order(layers);
  place(ordered.layers);
  ports(ordered.layers);

  const widest = columns.map((column) => Math.max(0, ...column.map((id) => texts.get(id)?.width ?? 0)));
  const highest = columns.map((column) => Math.max(0, ...column.map((id) => texts.get(id)?.height ?? 0)));
  const along: number[] = [0];
  for (let l = 1; l <= depth; l++) {
    const labels = right ? (widest[l - 1] ?? 0) + (l === depth ? (widest[l] ?? 0) : 0) : (highest[l - 1] ?? 0);
    along.push((along[l - 1] ?? 0) + BAR + labels + RUN);
  }
  const spot = (u: number, v: number): Point => (right ? { x: u, y: v } : { x: v, y: u });
  const at = ({ x, y }: Point): string => `${round(x)} ${round(y)}`;
  const curve = (a: Point, b: Point): string => {
    const mid = right ? (a.x + b.x) / 2 : (a.y + b.y) / 2;
    const [leaves, arrives] = right ? [{ x: mid, y: a.y }, { x: mid, y: b.y }] : [{ x: a.x, y: mid }, { x: b.x, y: mid }];
    return `C${at(leaves)} ${at(arrives)} ${at(b)}`;
  };

  const placedNodes = ids.map((id): PlacedNode => {
    const node = items.get(id) as Item;
    const l = level.get(id) ?? 0;
    const u = along[l] ?? 0;
    const text = texts.get(id) as { lines: string[]; detail: string; width: number; height: number };
    const top = node.centre - node.size / 2;
    const box = right ? { x: u, y: top, width: BAR, height: node.size } : { x: top, y: u, width: node.size, height: BAR };
    const flipped = depth > 0 && l === depth;
    const anchor = right ? (flipped ? 'end' : 'start') : 'middle';
    const x = right ? (flipped ? u - LABEL_GAP : u + BAR + LABEL_GAP) : node.centre;
    const y = right ? node.centre - text.height / 2 : u + BAR + LABEL_GAP;
    const left = anchor === 'start' ? x : anchor === 'end' ? x - text.width : x - text.width / 2;
    const share = total ? (value.get(id) ?? 0) / total : 0;
    return {
      id,
      title: titles.get(id) ?? id,
      level: l,
      value: value.get(id) ?? 0,
      share,
      box,
      lines: text.lines,
      detail: text.detail,
      label: { x, y, anchor, box: { x: left, y, width: text.width, height: text.height } },
    };
  });

  const boxOf = new Map(placedNodes.map(({ id, box }) => [id, box]));
  const bands = links.map((link, index): PlacedBand => {
    const chain = chains[index] ?? [];
    const thickness = thick(link.value);
    const first = level.get(link.from) ?? 0;
    const [start, end] = [boxOf.get(link.from), boxOf.get(link.to)];
    /** Its ends go with the nodes that they touch, when their look moves them. */
    const joints = chain.map((s, i) => {
      const [u1, u2] = [(along[first + i] ?? 0) + BAR, along[first + i + 1] ?? 0];
      const from = (v: number): Point => (i === 0 && start ? seen(link.from, start, spot(u1, v)) : spot(u1, v));
      const to = (v: number): Point => (i === chain.length - 1 && end ? seen(link.to, end, spot(u2, v)) : spot(u2, v));
      return { from: from(s.start), to: to(s.end), fromUnder: from(s.start + thickness), toUnder: to(s.end + thickness) };
    });
    let path = `M${at(joints[0]?.from ?? { x: 0, y: 0 })}`;
    joints.forEach((j, i) => {
      if (i > 0) path += `L${at(j.from)}`;
      path += curve(j.from, j.to);
    });
    for (const j of [...joints].reverse()) path += `L${at(j.toUnder)}${curve(j.toUnder, j.fromUnder)}`;
    return { index, from: link.from, to: link.to, value: link.value, group: link.group, thickness, path: `${path}Z` };
  });

  const boxes = placedNodes.flatMap((n) => [n.box, n.label.box]);
  for (const s of chains.flat()) {
    const low = Math.min(s.start, s.end);
    const size = Math.max(s.start, s.end) + s.thickness - low;
    boxes.push(right ? { x: 0, y: low, width: 0, height: size } : { x: low, y: 0, width: size, height: 0 });
  }
  const x = boxes.length ? Math.min(...boxes.map((b) => b.x)) : 0;
  const y = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0;
  const bounds = {
    x,
    y,
    width: Math.max(x, ...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(y, ...boxes.map((b) => b.y + b.height)) - y,
  };
  return { nodes: placedNodes, bands, bounds, total, crossings: ordered.crossings };
}
