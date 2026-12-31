import type { GitGraphSpec } from '../types.js';
import { longestThat, measure, wrap, type TextStyle } from '../text.js';
import type { Box, Point } from './geometry.js';
import { simulateGit, type GitCommit } from './gitgraph-sim.js';

export const STYLE = {
  msg: { size: 9.5 },
  msgV: { size: 10.5 },
  id: { size: 8.5, mono: true },
  pill: { size: 10, weight: 700 },
  tag: { size: 8.5, weight: 700 },
} satisfies Record<string, TextStyle>;

export const R = 7;
export const PILL_H = 20;
export const TAG_H = 15;
export const LINE_H = 12;
export const LINE_H_V = 14;
export const LABEL_TOP = R + 6;
export const TAG_GAP = 7;
const PILL_PAD = 10;
const TAG_PAD = 7;
const TAG_HOLE = 8;

const LANE_H = 86;
const MIN_STEP = 34;
const LABEL_GAP = 14;
const BEND = 24;
const MSG_MAX = 104;
const MSG_MAX_V = 340;
const MAX_LINES = 2;

const LANE_W = 34;
const ROW = 34;
const BEND_AT = 0.38;
export const SUB_GAP = 8;

export interface CommitLabel {
  lines: string[];
  sub?: string;
  width: number;
}

export interface PlacedCommit {
  commit: GitCommit;
  lane: number;
  x: number;
  y: number;
  half: number;
  label: CommitLabel;
}

export interface Connector {
  points: Point[];
  lane: number;
}

/** A line from a commit to another one, with a bend. */
export interface Bend extends Connector {
  from: PlacedCommit;
  to: PlacedCommit;
}

export interface PlacedBranch {
  name: string;
  lane: number;
  pill: Box;
  /** Index of the `branch` action that created it (none for the main branch). */
  action?: number;
}

export interface GitLayout {
  vertical: boolean;
  commits: PlacedCommit[];
  connectors: Bend[];
  branches: PlacedBranch[];
  guides: Connector[];
  labelX: number;
  bounds: Box;
}

interface Region {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

interface Extent {
  y0: number;
  y1: number;
  x0: number;
  x1: number;
}

export const tagWidth = (tag: string): number => measure(tag, STYLE.tag) + TAG_PAD * 2 + TAG_HOLE;
export const pillWidth = (name: string): number => measure(name, STYLE.pill) + PILL_PAD * 2;

function clamp(lines: string[], maxWidth: number, style: TextStyle): string[] {
  if (lines.length <= MAX_LINES) return lines;
  const kept = lines.slice(0, MAX_LINES);
  const last = `${kept[MAX_LINES - 1] ?? ''} ${lines.slice(MAX_LINES).join(' ')}`;
  const cut = (letters: number): string => `${last.slice(0, letters).trimEnd()}…`;
  const fits = (line: string): boolean => measure(line, style) <= maxWidth;
  kept[MAX_LINES - 1] = fits(`${last}…`) ? `${last}…` : cut(longestThat(last.length, (n) => fits(cut(n))));
  return kept;
}

/** Horizontal labels stack the id under the message; vertical ones put it after the message, like `git log --oneline`. */
function labelOf(c: GitCommit, vertical: boolean): CommitLabel {
  const style = vertical ? STYLE.msgV : STYLE.msg;
  const maxWidth = vertical ? MSG_MAX_V : MSG_MAX;
  const message = c.message ?? (c.mergedFrom ? `merge ${c.mergedFrom}` : undefined);
  const lines = message ? clamp(wrap(message, maxWidth, style), maxWidth, style) : [];
  const sub = c.cherryOf ? `cherry-pick ${c.cherryOf}` : !c.autoId || !message ? c.id : undefined;
  const subW = sub ? measure(sub, STYLE.id) : 0;
  const widths = lines.map((l) => measure(l, style));
  if (!vertical) return { lines, sub, width: Math.max(0, ...widths, subW) };
  const tagW = c.tag ? tagWidth(c.tag) + TAG_GAP : 0;
  const lastW = widths[widths.length - 1] ?? -SUB_GAP;
  return { lines, sub, width: tagW + Math.max(0, ...widths, lastW + (sub ? SUB_GAP + subW : 0)) };
}

type OpenLayout = Omit<GitLayout, 'bounds'> & { minY: number; maxX: number; maxY: number };

const overlaps = (a0: number, a1: number, b0: number, b1: number): boolean => a0 < b1 && b0 < a1;

function bend(from: Point, mid: number, to: Point, vertical: boolean): Point[] {
  return vertical
    ? [from, { x: from.x, y: mid }, { x: to.x, y: mid }, to]
    : [from, { x: mid, y: from.y }, { x: mid, y: to.y }, to];
}

function layoutHorizontal(commits: GitCommit[], laneOf: Map<string, number>, names: string[]): OpenLayout {
  const pillW = Math.max(...names.map(pillWidth));
  const top = LABEL_TOP + TAG_GAP + TAG_H + 6;
  const laneY = (l: number): number => top + l * LANE_H;
  const x0 = pillW + 28;

  const laneById = new Map(commits.map((c) => [c.id, laneOf.get(c.branch) ?? 0]));
  const forks = new Map<string, number[]>();
  for (const c of commits) {
    const p = c.parents[0];
    const lane = laneById.get(c.id) ?? 0;
    if (p && laneById.get(p) !== lane) forks.set(p, [...(forks.get(p) ?? []), lane]);
  }

  const placed = new Map<string, PlacedCommit>();
  const extents: Extent[] = [];
  const regions: Region[] = [];
  const forkMid = new Map<string, number>();
  const connectors: Bend[] = [];
  const lastOnLane = new Map<number, PlacedCommit>();
  let prevX = x0;

  const extentOf = (c: GitCommit, y: number, label: CommitLabel): { y0: number; y1: number } => ({
    y0: y - (c.tag ? LABEL_TOP + TAG_GAP + TAG_H : R + 2),
    y1: y + LABEL_TOP + (label.lines.length + (label.sub ? 1 : 0)) * LINE_H,
  });

  for (const c of commits) {
    const lane = laneOf.get(c.branch) ?? 0;
    const y = laneY(lane);
    const label = labelOf(c, false);
    const half = Math.max(R + 2, label.width / 2, c.tag ? tagWidth(c.tag) / 2 : 0);
    const ext = extentOf(c, y, label);
    let x = Math.max(prevX + MIN_STEP, x0 + half);
    const same = lastOnLane.get(lane);
    if (same) x = Math.max(x, same.x + same.half + half + LABEL_GAP);
    for (const g of regions) if (overlaps(g.y0, g.y1, ext.y0, ext.y1)) x = Math.max(x, g.x1 + half + 6);

    const src = c.parents[1] ? placed.get(c.parents[1]) : undefined;
    const joins: Omit<Bend, 'to'>[] = [];
    if (src) {
      const y0 = Math.min(y, src.y);
      const y1 = Math.max(y, src.y);
      for (const e of extents) if (overlaps(e.y0, e.y1, y0, y1)) x = Math.max(x, e.x1 + 6 + BEND + 4 + half);
      for (const g of regions) if (overlaps(g.y0, g.y1, y0, y1)) x = Math.max(x, g.x1 + 4 + BEND + 4 + half);
      const mid = x - half - 4 - BEND / 2;
      regions.push({ x0: mid - BEND / 2, x1: mid + BEND / 2, y0, y1 });
      joins.push({ points: bend({ x: src.x, y: src.y }, mid, { x, y }, false), lane: src.lane, from: src });
    }

    const parent = c.parents[0] ? placed.get(c.parents[0]) : undefined;
    const mid = c.parents[0] ? forkMid.get(`${c.parents[0]}>${lane}`) : undefined;
    if (parent && mid !== undefined) joins.push({ points: bend({ x: parent.x, y: parent.y }, mid, { x, y }, false), lane, from: parent });

    const pc: PlacedCommit = { commit: c, lane, x, y, half, label };
    connectors.push(...joins.map((join) => ({ ...join, to: pc })));
    placed.set(c.id, pc);
    lastOnLane.set(lane, pc);
    extents.push({ ...ext, x0: x - half, x1: x + half });
    prevX = x;

    const targets = forks.get(c.id);
    if (targets) {
      const y1 = laneY(Math.max(...targets));
      let start = x + half + 4;
      for (const e of extents) if (overlaps(e.y0, e.y1, y, y1)) start = Math.max(start, e.x1 + 6);
      for (const g of regions) if (overlaps(g.y0, g.y1, y, y1)) start = Math.max(start, g.x1 + 4);
      regions.push({ x0: start, x1: start + BEND, y0: y, y1 });
      for (const t of targets) forkMid.set(`${c.id}>${t}`, start + BEND / 2);
    }
  }

  const list = [...placed.values()];
  const maxX = Math.max(...list.map((p) => p.x + p.half), ...regions.map((g) => g.x1)) + 16;
  const lanes = names.length;
  const branches = names.map((name, lane) => ({ name, lane, pill: { x: pillW - pillWidth(name), y: laneY(lane) - PILL_H / 2, width: pillWidth(name), height: PILL_H } }));
  const guides = names.map((_, lane) => ({ points: [{ x: pillW + 8, y: laneY(lane) }, { x: maxX, y: laneY(lane) }], lane }));
  const maxY = Math.max(laneY(lanes - 1) + PILL_H / 2, ...extents.map((e) => e.y1));
  const minY = Math.min(laneY(0) - PILL_H / 2, ...extents.map((e) => e.y0));
  return { vertical: false, commits: list, connectors, branches, guides, labelX: 0, minY, maxX, maxY };
}

function layoutVertical(commits: GitCommit[], laneOf: Map<string, number>, names: string[]): OpenLayout {
  const laneX = (l: number): number => l * LANE_W;
  const rows: { x0: number; x1: number }[][] = [];
  const branches: PlacedBranch[] = names.map((name, lane) => {
    const w = pillWidth(name);
    const x = laneX(lane) - w / 2;
    let row = rows.findIndex((occ) => occ.every((o) => !overlaps(o.x0, o.x1, x - 6, x + w + 6)));
    if (row < 0) row = rows.push([]) - 1;
    rows[row]?.push({ x0: x - 6, x1: x + w + 6 });
    return { name, lane, pill: { x, y: row * (PILL_H + 6), width: w, height: PILL_H } };
  });
  const top = rows.length * (PILL_H + 6) + 14;
  const labelX = laneX(names.length - 1) + 30;
  const placed = new Map<string, PlacedCommit>();
  const connectors: Bend[] = [];
  const rowY: number[] = [];
  let y = top + R;
  let prevH = 0;
  commits.forEach((c, i) => {
    const label = labelOf(c, true);
    const h = Math.max(1, label.lines.length) * LINE_H_V;
    const prevY = y;
    if (i > 0) y += Math.max(ROW, (prevH + h) / 2 + 12);
    rowY.push(y);
    const lane = laneOf.get(c.branch) ?? 0;
    const x = laneX(lane);
    const to: PlacedCommit = { commit: c, lane, x, y, half: R, label };
    const src = c.parents[1] ? placed.get(c.parents[1]) : undefined;
    if (src) connectors.push({ points: bend({ x: src.x, y: src.y }, y - (y - prevY) * BEND_AT, { x, y }, true), lane: src.lane, from: src, to });
    const parent = c.parents[0] ? placed.get(c.parents[0]) : undefined;
    if (parent && parent.lane !== lane) {
      const next = rowY[parent.commit.seq + 1] ?? y;
      connectors.push({ points: bend({ x: parent.x, y: parent.y }, parent.y + (next - parent.y) * BEND_AT, { x, y }, true), lane, from: parent, to });
    }
    placed.set(c.id, to);
    prevH = h;
  });

  const list = [...placed.values()];
  const maxY = y + R + 8;
  const guides = branches.map((b) => ({ points: [{ x: laneX(b.lane), y: b.pill.y + PILL_H }, { x: laneX(b.lane), y: maxY }], lane: b.lane }));
  const maxX = Math.max(labelX + Math.max(0, ...list.map((p) => p.label.width)), ...branches.map((b) => b.pill.x + b.pill.width));
  return { vertical: true, commits: list, connectors, branches, guides, labelX, minY: 0, maxX, maxY };
}

export function layoutGitGraph(spec: Pick<GitGraphSpec, 'mainBranch' | 'actions' | 'direction'>): GitLayout {
  const { commits, branches } = simulateGit(spec);
  const laneOf = new Map(branches.map((b) => [b.name, b.lane]));
  const names = branches.map((b) => b.name);
  const res = spec.direction === 'down' ? layoutVertical(commits, laneOf, names) : layoutHorizontal(commits, laneOf, names);
  const minX = Math.min(0, ...res.branches.map((b) => b.pill.x));
  const { minY, maxX, maxY, ...rest } = res;
  const actionOf = new Map(branches.map((b) => [b.name, b.action]));
  rest.branches = rest.branches.map((b) => ({ ...b, action: actionOf.get(b.name) }));
  const axis = res.vertical ? 'x' : 'y';
  const byReach = (c: Connector): number => Math.abs((c.points[0]?.[axis] ?? 0) - (c.points[c.points.length - 1]?.[axis] ?? 0));
  // Longest bends go underneath, so a trunk shared by several forks shows the nearest branch's colour.
  rest.connectors.sort((a, b) => byReach(b) - byReach(a));
  return { ...rest, bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY } };
}
