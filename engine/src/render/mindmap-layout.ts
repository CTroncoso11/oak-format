import type { MindNode, MindmapSpec } from '../types.js';
import { TAG_HEIGHT, tagWidth } from '../size/tag.js';
import { measure, wrap, type TextStyle } from '../text.js';
import { maxOf, minOf } from './extremes.js';
import type { Box, Point } from './geometry.js';
import { evenUp } from '../round.js';

export type Side = 1 | -1;

interface LevelStyle {
  font: TextStyle;
  lineH: number;
  padX: number;
  padY: number;
  maxText: number;
  minW: number;
  tile: number;
  icon: number;
}

const LEVELS: readonly LevelStyle[] = [
  { font: { size: 15, weight: 700 }, lineH: 18, padX: 18, padY: 13, maxText: 200, minW: 120, tile: 30, icon: 18 },
  { font: { size: 13, weight: 600 }, lineH: 16, padX: 12, padY: 10, maxText: 170, minW: 90, tile: 26, icon: 16 },
  { font: { size: 11.5, weight: 600 }, lineH: 14, padX: 10, padY: 8, maxText: 170, minW: 60, tile: 22, icon: 14 },
  { font: { size: 11.5 }, lineH: 14, padX: 9, padY: 6, maxText: 170, minW: 40, tile: 20, icon: 13 },
];

export const NOTE = { size: 9.5 } as const;
export const NOTE_LINE_H = 12;
export const NOTE_GAP = 3;
export const TAG_GAP = 5;
export const TILE_GAP = 8;

const H_GAP = [64, 44, 34] as const;
const V_GAP = [22, 12, 8] as const;
const ROOT_GAP_SLOPE = 0.1;
const ROOT_GAP_MAX = 130;

export const hasTag = (n: MindNode): boolean => n.status === 'exist' || n.status === 'open';

export const levelStyle = (depth: number): LevelStyle => LEVELS[Math.min(depth, LEVELS.length - 1)] as LevelStyle;

export interface MindBox extends Box {
  node: MindNode;
  path: string;
  depth: number;
  color: number;
  side: Side;
  lines: string[];
  noteLines: string[];
  textH: number;
  children: MindBox[];
  band: number;
}

export interface MindLink {
  /** The two ideas that it joins. */
  parent: MindBox;
  child: MindBox;
  from: Point;
  to: Point;
  depth: number;
  color: number;
}

export interface MindLayout {
  boxes: MindBox[];
  links: MindLink[];
  bounds: Box;
}

function measureNode(node: MindNode, depth: number, path: string, color: number): MindBox {
  const st = levelStyle(depth);
  const tileW = node.icon ? st.tile + TILE_GAP : 0;
  const wrapW = node.w !== undefined ? Math.max(1, node.w - st.padX * 2 - tileW) : st.maxText - tileW;
  const lines = wrap(node.label, wrapW, st.font);
  const noteLines = node.note ? wrap(node.note, wrapW, NOTE) : [];
  const tagged = hasTag(node);
  const textW = Math.max(
    ...lines.map((l) => measure(l, st.font)),
    ...noteLines.map((l) => measure(l, NOTE)),
    tagged && node.status ? tagWidth(node.status) : 0,
  );
  const textH =
    lines.length * st.lineH + (noteLines.length > 0 ? NOTE_GAP + noteLines.length * NOTE_LINE_H : 0) + (tagged ? TAG_GAP + TAG_HEIGHT : 0);
  const naturalW = evenUp(Math.max(st.minW, st.padX * 2 + tileW + textW));
  const naturalH = evenUp(st.padY * 2 + Math.max(node.icon ? st.tile : 0, textH));
  const width = Math.max(naturalW, node.w ?? 0);
  const height = Math.max(naturalH, node.h ?? 0);
  const children = node.children.map((c, i) => measureNode(c, depth + 1, `${path}.${i}`, depth === 0 ? i : color));
  const gap = V_GAP[Math.min(depth, V_GAP.length - 1)] ?? 8;
  const block = stackHeight(children, gap);
  return { node, path, depth, color, side: 1, lines, noteLines, textH, children, x: 0, y: 0, width, height, band: Math.max(height, block) };
}

function stackHeight(list: MindBox[], gap: number): number {
  return list.reduce((s, c) => s + c.band, 0) + gap * Math.max(0, list.length - 1);
}

function place(b: MindBox, side: Side, edgeX: number, bandTop: number, out: MindBox[], links: MindLink[]): void {
  b.side = side;
  b.x = side > 0 ? edgeX : edgeX - b.width;
  b.y = bandTop + (b.band - b.height) / 2;
  out.push(b);
  placeChildren(b, b.children, side, out, links);
}

function placeChildren(parent: MindBox, list: MindBox[], side: Side, out: MindBox[], links: MindLink[]): void {
  if (list.length === 0) return;
  const gap = V_GAP[Math.min(parent.depth, V_GAP.length - 1)] ?? 8;
  const stack = stackHeight(list, gap);
  const base = H_GAP[Math.min(parent.depth, H_GAP.length - 1)] ?? 34;
  const hGap = parent.depth === 0 ? Math.min(ROOT_GAP_MAX, Math.max(base, stack * ROOT_GAP_SLOPE)) : base;
  const cy = parent.y + parent.height / 2;
  let top = cy - stack / 2;
  const edge = side > 0 ? parent.x + parent.width : parent.x;
  const inset = parent.depth === 0 ? 10 : 0;
  for (const c of list) {
    place(c, side, edge + side * hGap, top, out, links);
    links.push({
      parent,
      child: c,
      from: { x: edge - side * inset, y: cy },
      to: { x: side > 0 ? c.x : c.x + c.width, y: c.y + c.height / 2 },
      depth: parent.depth,
      color: c.color,
    });
    top += c.band + gap;
  }
}

/** Splits level-1 branches into a right and a left run (kept in order) with the most similar total height. */
export function splitBranches(bands: number[]): number {
  if (bands.length < 2) return bands.length;
  const total = bands.reduce((s, v) => s + v, 0);
  let best = bands.length;
  let bestDiff = Number.POSITIVE_INFINITY;
  let acc = 0;
  for (let k = 1; k < bands.length; k++) {
    acc += bands[k - 1] ?? 0;
    const diff = Math.abs(acc - (total - acc));
    if (diff <= bestDiff) {
      bestDiff = diff;
      best = k;
    }
  }
  return best;
}

export function layoutMindmap(spec: Pick<MindmapSpec, 'root' | 'layout'>): MindLayout {
  const root = measureNode(spec.root, 0, '0', 0);
  root.x = -root.width / 2;
  root.y = -root.height / 2;
  const boxes: MindBox[] = [root];
  const links: MindLink[] = [];
  const k = spec.layout === 'both' ? splitBranches(root.children.map((c) => c.band)) : root.children.length;
  placeChildren(root, root.children.slice(0, k), 1, boxes, links);
  placeChildren(root, root.children.slice(k).reverse(), -1, boxes, links);

  const minX = minOf(boxes.map((b) => b.x));
  const minY = minOf(boxes.map((b) => b.y));
  const maxX = maxOf(boxes.map((b) => b.x + b.width));
  const maxY = maxOf(boxes.map((b) => b.y + b.height));
  return { boxes, links, bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY } };
}
