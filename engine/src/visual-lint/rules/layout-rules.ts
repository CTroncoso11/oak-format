import type { Box, Point } from '../../render/geometry.js';
import { isOver, isSeen, type Check } from '../check.js';
import { apart, bottom, boxOf, centroid, contains, regionArea, regionOfBox, right, strokeParts, touching, unionOf, type Region } from '../geometry.js';
import { luminance, over, type Rgba } from '../color.js';
import type { LabelItem, NodeItem, Snapshot } from '../types.js';
import type { Rule } from './index.js';
import { center } from '../../geometry-rotation.js';

/*
 * How the pieces are put on the page. All of it is advice: a drawing without symmetry can say more than one that has it, so what is
 * compared is only what looks the same, and only what is surely an accident is told.
 */

/** Where pieces go in rows and columns that a person can put in order. The others have their own order: a time line, a tree, bars. */
const LAID = new Set(['flow', 'architecture', 'er', 'class', 'state']);
/** Where the amount of ink and of air is a choice of the author. */
const FREE = new Set([...LAID, 'mindmap']);

/** What a person takes for aligned, and from where a piece is somewhere else on purpose, in units of the drawing. */
const ALIGNED = 2;
const MISTAKE = 12;
/** The part of the shorter one that two pieces share across the way of reading when they are in the same row. */
const SAME_ROW = 0.6;

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const at = sorted.length >> 1;
  return sorted.length % 2 === 1 ? (sorted[at] ?? 0) : ((sorted[at - 1] ?? 0) + (sorted[at] ?? 0)) / 2;
};

/** A box seen along the way of reading of its group: `from` and `to` along it, `near` and `far` across it. */
interface Placed {
  node: NodeItem;
  from: number;
  to: number;
  near: number;
  far: number;
}

type Way = 'row' | 'column';

const along = (way: Way) => (node: NodeItem): Placed => {
  const { x, y, width, height } = node.box;
  return way === 'row' ? { node, from: x, to: x + width, near: y, far: y + height } : { node, from: y, to: y + height, near: x, far: x + width };
};

const isSameRow = (a: Placed, b: Placed): boolean => Math.min(a.far, b.far) - Math.max(a.near, b.near) >= SAME_ROW * Math.min(a.far - a.near, b.far - b.near) && (a.to <= b.from || b.to <= a.from);

/** The rows or the columns of the pieces that hang from the same frame. Each one goes with all of its group, so a diagonal is never a row. */
function groupsOf(nodes: readonly NodeItem[], way: Way): Placed[][] {
  const groups: Placed[][] = [];
  const placed = nodes.map(along(way)).sort((a, b) => a.near + a.far - b.near - b.far || a.from - b.from || (a.node.id < b.node.id ? -1 : 1));
  for (const item of placed) {
    const own = groups.find((group) => group.every((other) => other.node.parent === item.node.parent && other.node.kind === item.node.kind && isSameRow(item, other)));
    if (own) own.push(item);
    else groups.push([item]);
  }
  return groups.map((group) => group.sort((a, b) => a.from - b.from));
}

const solidOf = ({ nodes }: Snapshot): NodeItem[] => nodes.filter((n) => (n.kind === 'node' || n.kind === 'frame') && isSeen(n) && n.box.width > 0 && n.box.height > 0);

const ANCHORS: readonly ((p: Placed) => number)[] = [(p) => (p.near + p.far) / 2, (p) => p.near, (p) => p.far];

export interface Stray {
  at: number;
  /** How far it is from the line of the others. */
  off: number;
}

/** Which ones of these places are a little out of the line that the others make. */
export function straysOf(values: readonly number[]): Stray[] {
  const line = median(values);
  const near = values.filter((v) => Math.abs(v - line) <= ALIGNED + 1e-6).length;
  if (values.length < 3 || near < (values.length * 2) / 3 - 1e-9) return [];
  return values.flatMap((v, at) => {
    const off = v - line;
    return Math.abs(off) > ALIGNED + 1e-6 && Math.abs(off) <= MISTAKE + 1e-6 ? [{ at, off }] : [];
  });
}

function alignment(check: Check): void {
  const { snapshot } = check;
  if (!LAID.has(snapshot.type)) return check.na();
  const nodes = solidOf(snapshot);
  let looked = 0;
  for (const way of ['row', 'column'] as const) {
    for (const group of groupsOf(nodes, way)) {
      if (group.length < 3) continue;
      const lines = ANCHORS.map((anchor) => {
        const values = group.map(anchor);
        const line = median(values);
        return { values, line, error: median(values.map((v) => Math.abs(v - line))) };
      });
      const [best] = [...lines].sort((a, b) => a.error - b.error);
      if (!best) continue;
      const strays = straysOf(best.values).filter(({ at }) => !lines.some(({ values, line }) => Math.abs((values[at] ?? Infinity) - line) <= ALIGNED));
      looked += group.length;
      for (const { at, off } of strays) {
        const node = group[at]?.node;
        // The automatic layout moves a piece a little to make its lines straight: only a place written by hand can be a slip.
        if (!node?.isPinned) continue;
        looked--;
        const move: [number, number] = way === 'row' ? [0, -off] : [-off, 0];
        check.fail({
          severity: 'medium',
          on: [node.id],
          anchor: way,
          measurement: { value: Math.abs(off), unit: 'u', operator: '<=', threshold: ALIGNED, line: best.line, others: group.filter((p) => p.node !== node).map((p) => p.node.name) },
          at: center(node.box),
          box: node.box,
          say: (t) => t.misaligned(node.name, way, Math.abs(off), group.length - 1),
          suggestions: [{ kind: 'move', candidate: move }],
        });
      }
    }
  }
  if (looked === 0 && !check.findings.some((f) => f.id === 'P01')) return check.na();
  check.pass(looked);
}

/** Which gaps are not as the others, and what is right for them. */
export function oddGaps(gaps: readonly number[]): { usual: number; most: number; odd: { at: number; off: number }[] } {
  const usual = median(gaps);
  const spread = median(gaps.map((g) => Math.abs(g - usual)));
  const most = Math.max(2, 0.2 * Math.abs(usual), 3 * 1.4826 * spread);
  return { usual, most, odd: gaps.length < 3 ? [] : gaps.flatMap((g, at) => (Math.abs(g - usual) > most + 1e-6 ? [{ at, off: g - usual }] : [])) };
}

function inconsistentSpacing(check: Check): void {
  const { snapshot } = check;
  if (!LAID.has(snapshot.type)) return check.na();
  const nodes = solidOf(snapshot);
  const texts = snapshot.labels.filter((l) => l.role === 'edge' || l.role === 'end' || l.role === 'loose');
  let [looked, failed] = [0, 0];
  for (const way of ['row', 'column'] as const) {
    for (const group of groupsOf(nodes, way)) {
      const gaps = group.slice(1).flatMap((b, i) => {
        const a = group[i];
        if (!a || b.from < a.to) return [];
        const [near, far] = [Math.max(a.near, b.near), Math.min(a.far, b.far)];
        const room: Box = way === 'row' ? { x: a.to, y: near, width: b.from - a.to, height: far - near } : { x: near, y: a.to, width: far - near, height: b.from - a.to };
        // A gap that holds a text or another piece has the size of what it holds.
        const isTaken = texts.some((l) => touching(room, l.box)) || nodes.some((n) => n !== a.node && n !== b.node && n.id !== a.node.parent && n.box.width * n.box.height > 0 && touching(room, n.box, -1) && !holds(n, a.node, check));
        return isTaken ? [] : [{ a, b, gap: b.from - a.to, pitch: (b.from + b.to - a.from - a.to) / 2, room }];
      });
      if (gaps.length < 3) continue;
      const own = oddGaps(gaps.map((g) => g.gap));
      // Pieces with other widths and their middles at the same distance are in order too.
      const usualPitch = median(gaps.map((g) => g.pitch));
      looked += gaps.length;
      for (const { at, off } of own.odd) {
        const found = gaps[at];
        // The automatic layout opens the gaps that its lines need.
        if (!found || Math.abs(found.pitch - usualPitch) <= own.most || !(found.a.node.isPinned && found.b.node.isPinned)) continue;
        failed++;
        const { a, b, gap, room } = found;
        check.fail({
          severity: 'medium',
          on: [a.node.id, b.node.id],
          measurement: { value: Math.abs(off), unit: 'u', operator: '<=', threshold: own.most, gap, usual: own.usual },
          at: center(room),
          box: room,
          say: (t) => t.unevenGap(a.node.name, b.node.name, gap, own.usual),
          suggestions: [{ kind: 'move', candidate: way === 'row' ? [-off, 0] : [0, -off] }],
        });
      }
    }
  }
  if (looked === 0) return check.na();
  check.pass(looked - failed);
}

function holds(frame: NodeItem, node: NodeItem, check: Check): boolean {
  for (let up = node.parent; up !== undefined; up = check.nodes.get(up)?.parent) if (up === frame.id) return true;
  return false;
}

/* ---------- Ink ---------- */

/** The most cells of the mask, whatever the size of the drawing. */
const CELLS_MAX = 500_000;

/** Which cells of the page have ink, with the sums that give any rectangle at once. */
export class Mask {
  readonly columns: number;
  readonly rows: number;
  readonly cell: number;
  private readonly ink: Uint8Array;
  private sums: Float64Array | undefined;

  constructor(readonly area: Box, finest = 1) {
    this.cell = Math.max(finest, Math.sqrt((area.width * area.height) / CELLS_MAX));
    this.columns = Math.max(1, Math.ceil(area.width / this.cell - 1e-9));
    this.rows = Math.max(1, Math.ceil(area.height / this.cell - 1e-9));
    this.ink = new Uint8Array(this.columns * this.rows);
  }

  /** The cells whose middle is inside, by the even-odd rule. */
  add(region: Region): void {
    const box = boxOf(region.flat());
    if (!box) return;
    this.sums = undefined;
    const { x, y } = this.area;
    const first = Math.max(0, Math.floor((box.y - y) / this.cell));
    const last = Math.min(this.rows - 1, Math.ceil((bottom(box) - y) / this.cell));
    for (let row = first; row <= last; row++) {
      const at = y + (row + 0.5) * this.cell;
      const cuts: number[] = [];
      for (const ring of region) {
        ring.forEach((p, i) => {
          const q = ring[(i + 1) % ring.length] ?? p;
          if (p.y <= at !== q.y <= at) cuts.push(p.x + ((q.x - p.x) * (at - p.y)) / (q.y - p.y));
        });
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        const from = Math.max(0, Math.ceil(((cuts[i] ?? 0) - x) / this.cell - 0.5 - 1e-9));
        const to = Math.min(this.columns, Math.ceil(((cuts[i + 1] ?? 0) - x) / this.cell - 0.5 - 1e-9));
        if (to > from) this.ink.fill(1, row * this.columns + from, row * this.columns + to);
      }
    }
  }

  isInk(column: number, row: number): boolean {
    return this.ink[row * this.columns + column] === 1;
  }

  /** The part of a rectangle of the page that has ink. */
  share(box: Box): number {
    const wide = this.columns + 1;
    if (!this.sums) {
      this.sums = new Float64Array(wide * (this.rows + 1));
      for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.columns; c++) this.sums[(r + 1) * wide + c + 1] = (this.ink[r * this.columns + c] ?? 0) + (this.sums[r * wide + c + 1] ?? 0) + (this.sums[(r + 1) * wide + c] ?? 0) - (this.sums[r * wide + c] ?? 0);
    }
    const column = (v: number): number => Math.min(this.columns, Math.max(0, Math.round((v - this.area.x) / this.cell)));
    const row = (v: number): number => Math.min(this.rows, Math.max(0, Math.round((v - this.area.y) / this.cell)));
    const [c0, c1, r0, r1] = [column(box.x), column(right(box)), row(box.y), row(bottom(box))];
    const cells = (c1 - c0) * (r1 - r0);
    const sum = (r: number, c: number): number => this.sums?.[r * wide + c] ?? 0;
    return cells === 0 ? 0 : (sum(r1, c1) - sum(r0, c1) - sum(r1, c0) + sum(r0, c0)) / cells;
  }

  /** The biggest rectangle without ink. */
  biggestVoid(): Box | undefined {
    const heights = new Array<number>(this.columns + 1).fill(0);
    let best = { cells: 0, column: 0, row: 0, width: 0, height: 0 };
    for (let row = 0; row < this.rows; row++) {
      for (let c = 0; c < this.columns; c++) heights[c] = this.isInk(c, row) ? 0 : (heights[c] ?? 0) + 1;
      const stack: { from: number; height: number }[] = [];
      for (let c = 0; c <= this.columns; c++) {
        const height = heights[c] ?? 0;
        let from = c;
        for (let top = stack.at(-1); top && top.height >= height; top = stack.at(-1)) {
          stack.pop();
          from = top.from;
          const cells = top.height * (c - top.from);
          if (cells > best.cells) best = { cells, column: top.from, row: row - top.height + 1, width: c - top.from, height: top.height };
        }
        if (height > 0) stack.push({ from, height });
      }
    }
    return best.cells === 0 ? undefined : { x: this.area.x + best.column * this.cell, y: this.area.y + best.row * this.cell, width: best.width * this.cell, height: best.height * this.cell };
  }
}

const isOutside = ({ role }: LabelItem): boolean => role === 'edge' || role === 'end' || role === 'loose';
const labelsOf = ({ labels }: Snapshot): LabelItem[] => labels.filter((l) => isOutside(l) && l.runs.some(isSeen));
/** The pieces that hold nothing: the ground of a frame is not ink, and neither is the inside of a shape put around others. */
function leavesOf({ nodes }: Snapshot): NodeItem[] {
  const seen = nodes.filter((n) => n.kind !== 'frame' && isSeen(n) && regionArea(n.body) > 0);
  return seen.filter((n) => n.kind !== 'shape' || !seen.some((other) => other !== n && contains(n.box, other.box)));
}

function inkOfAll(snapshot: Snapshot): Region[] {
  return [
    ...leavesOf(snapshot).map((n) => n.body),
    ...labelsOf(snapshot).flatMap((l) => l.runs.map((run) => run.ink)),
    ...snapshot.routes.flatMap((r) => [...r.subpaths.flatMap(({ points }) => strokeParts(points, r.width)), ...r.markers.map((m) => m.region)]),
  ];
}

/** The inside of the page, without its margin. */
function insideOf(check: Check): Box {
  const { canvas } = check.snapshot;
  const by = Math.min(check.units(check.limits.canvasPx), canvas.width / 4, canvas.height / 4);
  return { x: canvas.x + by, y: canvas.y + by, width: canvas.width - 2 * by, height: canvas.height - 2 * by };
}

/** The sides of the windows, in pixels: what an eye takes at once, and what is around it. */
const WINDOWS = [128, 256] as const;
/** With fewer things a full window is only a big one. */
const CROWD = 4;

const isIn = (p: Point, box: Box): boolean => p.x >= box.x && p.x <= right(box) && p.y >= box.y && p.y <= bottom(box);

/** From one end to the other one, with both of them. */
function stepsOf(from: number, to: number, step: number): number[] {
  const out = [from];
  for (let at = from + step; at < to - 1e-6; at += step) out.push(at);
  if (to > from + 1e-6) out.push(to);
  return out;
}

function visualDensity(check: Check): void {
  const { snapshot, limits } = check;
  // How many there are at the end of a line goes with the line: it is not one more thing.
  const things = [...leavesOf(snapshot), ...labelsOf(snapshot).filter((l) => l.role !== 'end')];
  if (!FREE.has(snapshot.type) || things.length < CROWD) return check.na();
  const room = insideOf(check);
  const mask = new Mask(room);
  for (const region of inkOfAll(snapshot)) mask.add(region);
  const useful = check.px(check.px(room.width * room.height));
  check.metric('occupancy', mask.share(room));
  check.metric('routeDensity', check.px(snapshot.routes.reduce((sum, r) => sum + r.subpaths.reduce((own, { points }) => own + points.slice(1).reduce((l, p, i) => l + apart(points[i] ?? p, p), 0), 0), 0)) / useful);
  let looked = 0;
  const full: { box: Box; share: number; on: string[] }[] = [];
  for (const side of WINDOWS.map((px) => check.units(px))) {
    if (side > room.width + 1e-6 || side > room.height + 1e-6) continue;
    for (const y of stepsOf(room.y, bottom(room) - side, side / 4)) {
      for (const x of stepsOf(room.x, right(room) - side, side / 4)) {
        const box = { x, y, width: side, height: side };
        looked++;
        const share = mask.share(box);
        if (!isOver(share, limits.density)) continue;
        // What only shows a corner there is not one more thing to look at.
        const on = things.filter((t) => isIn(center(t.box), box)).map((t) => t.id);
        if (on.length >= CROWD) full.push({ box, share, on });
      }
    }
  }
  if (looked === 0) return check.na();
  check.pass(looked - full.length);
  // Windows that touch are the same crowd: the worst one tells it.
  full.sort((a, b) => b.share - a.share || a.box.y - b.box.y || a.box.x - b.box.x);
  const told: Box[] = [];
  for (const { box, share, on } of full) {
    if (told.some((other) => touching(other, box))) continue;
    told.push(box);
    check.fail({
      severity: 'medium',
      on,
      measurement: { value: share, unit: 'ratio', operator: '<=', threshold: limits.density, things: on.length, windowPx: check.px(box.width), cell: mask.cell },
      at: center(box),
      box,
      confidence: 'estimated',
      say: (t) => t.dense(share, on.length, limits.density),
      suggestions: [{ kind: 'spread' }],
    });
  }
}

/** The share of the page that can be cut off, and the air at each side of the content. */
export function framing(page: Box, content: Box, margin: number): { spare: number; sides: Record<'left' | 'top' | 'right' | 'bottom', number> } {
  const width = Math.max(0, Math.min(right(page), right(content) + margin) - Math.max(page.x, content.x - margin));
  const height = Math.max(0, Math.min(bottom(page), bottom(content) + margin) - Math.max(page.y, content.y - margin));
  return { spare: 1 - (width * height) / (page.width * page.height), sides: { left: content.x - page.x, top: content.y - page.y, right: right(page) - right(content), bottom: bottom(page) - bottom(content) } };
}

const SPARE = 0.35;
const HOLE = 0.25;

function excessiveWhitespace(check: Check): void {
  const { snapshot, limits } = check;
  const solid = solidOf(snapshot);
  const ink = inkOfAll(snapshot);
  const content = unionOf([...ink.flatMap((region) => boxOf(region.flat()) ?? []), ...snapshot.nodes.filter(isSeen).map((n) => n.box), ...snapshot.labels.map((l) => l.box), ...snapshot.reserves.map((r) => r.box), ...(snapshot.legend ? [snapshot.legend.box] : [])]);
  if (!FREE.has(snapshot.type) || !content || solid.length === 0) return check.na();
  const { canvas } = snapshot;
  const { spare, sides } = framing(canvas, content, check.units(limits.canvasPx));
  const usual = { x: median(solid.map((n) => n.box.width)), y: median(solid.map((n) => n.box.height)) };
  const [side = 'left', most = 0] = (Object.entries(sides) as [keyof typeof sides, number][]).filter(([name, gap]) => gap > 2 * (name === 'left' || name === 'right' ? usual.x : usual.y)).sort((a, b) => b[1] - a[1])[0] ?? [];
  // The same air all around is a margin that somebody chose.
  const even = framing(canvas, content, Math.max(0, Math.min(...Object.values(sides)))).spare;
  if (isOver(spare, SPARE) && isOver(even, SPARE) && most > 0) {
    check.fail({
      severity: 'medium',
      on: ['drawing'],
      measurement: { value: spare, unit: 'ratio', operator: '<=', threshold: SPARE, side, gap: check.px(most) },
      box: content,
      say: (t) => t.tooMuchAir(spare, t.sides[side], check.px(most)),
      suggestions: [{ kind: 'crop' }],
    });
  } else check.pass();
  hole(check, ink, solid);
}

/** A big empty place between pieces that are joined: whoever follows the line loses it there. */
function hole(check: Check, ink: readonly Region[], solid: readonly NodeItem[]): void {
  const { canvas, routes, labels } = check.snapshot;
  const mask = new Mask(canvas, 4);
  for (const region of ink) mask.add(region);
  for (const { box } of labels) mask.add(regionOfBox(box));
  const found = mask.biggestVoid();
  const share = found ? (found.width * found.height) / (canvas.width * canvas.height) : 0;
  const byName = new Map(solid.map((n) => [n.name, n.box]));
  const isAcross = ({ from = '', to = '' }: { from?: string; to?: string }): boolean => {
    const [a, b] = [byName.get(from), byName.get(to)];
    if (!found || !a || !b) return false;
    const beside = (p: Box, q: Box): boolean => (right(p) <= found.x + 4 && q.x >= right(found) - 4) || (bottom(p) <= found.y + 4 && q.y >= bottom(found) - 4);
    return beside(a, b) || beside(b, a);
  };
  const route = found && isOver(share, HOLE) ? routes.find(isAcross) : undefined;
  if (!found || !route) return check.pass();
  check.fail({
    severity: 'info',
    on: ['drawing'],
    anchor: 'hole',
    measurement: { value: share, unit: 'ratio', operator: '<=', threshold: HOLE },
    at: center(found),
    box: found,
    confidence: 'estimated',
    say: (t) => t.hole(share, check.nameOf(route.id)),
  });
}

export interface Weight {
  weight: number;
  at: Point;
}

/** How far the middle of the weight is from where it should be, as a part of half of the diagonal. */
export function balanceOf(weights: readonly Weight[], page: Box, target: Point = center(page)): { off: number; at: Point } | undefined {
  const total = weights.reduce((sum, w) => sum + w.weight, 0);
  if (total <= 0) return undefined;
  const at = { x: weights.reduce((sum, w) => sum + w.weight * w.at.x, 0) / total, y: weights.reduce((sum, w) => sum + w.weight * w.at.y, 0) / total };
  return { off: apart(at, target) / (Math.hypot(page.width, page.height) / 2), at };
}

const TILT = 0.25;

function visualBalance(check: Check): void {
  const { snapshot } = check;
  if (!FREE.has(snapshot.type)) return check.na();
  const ground = luminance(snapshot.background);
  const fills = new Map<string, Rgba>();
  for (const { owner, fill, region } of snapshot.paints) if (owner !== undefined && fill && !fills.has(owner) && region.length > 0) fills.set(owner, over('gradient' in fill ? (fill.gradient[0] ?? snapshot.background) : fill, snapshot.background));
  const weightOf = (region: Region, color: Rgba | undefined): Weight[] => {
    const at = centroid(region);
    return at ? [{ at, weight: regionArea(region) * (0.5 + 0.5 * Math.min(1, color ? Math.abs(luminance(color) - ground) : 0)) }] : [];
  };
  const things = [
    ...leavesOf(snapshot).map((n) => ({ id: n.id, weights: weightOf(n.body, fills.get(n.id)) })),
    ...labelsOf(snapshot).map((l) => ({ id: l.id, weights: l.runs.flatMap((run) => weightOf(run.ink, run.color && over(run.color, snapshot.background))) })),
  ];
  const page = insideOf(check);
  const found = balanceOf(things.flatMap((t) => t.weights), page);
  if (!found) return check.na();
  const { off, at } = found;
  check.metric('imbalance', off);
  if (!isOver(off, TILT)) return check.pass();
  const heavy = things.map(({ id, weights }) => ({ id, weight: weights.reduce((sum, w) => sum + w.weight, 0) })).sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1)).slice(0, 3);
  const target = center(page);
  check.fail({
    severity: 'info',
    on: ['drawing'],
    measurement: { value: off, unit: 'ratio', operator: '<=', threshold: TILT, moveX: target.x - at.x, moveY: target.y - at.y, heaviest: heavy.map(({ id }) => check.nameOf(id)) },
    at,
    say: (t) => t.tilted(off, heavy.map(({ id }) => check.nameOf(id))),
  });
}

export const LAYOUT_RULES: readonly Rule[] = [
  { id: 'P01', run: alignment },
  { id: 'P02', run: inconsistentSpacing },
  { id: 'P03', run: visualDensity },
  { id: 'P04', run: excessiveWhitespace },
  { id: 'P05', run: visualBalance },
];
