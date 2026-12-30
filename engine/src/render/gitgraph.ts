import type { GitGraphSpec, RenderedDiagram } from '../types.js';
import type { PieceLooks } from '../specs/dress.js';
import { dataBox, esc, legendHtml, path, r, svgDoc, text, type LegendItem, type Point } from '../svg.js';
import { measure } from '../text.js';
import type { CommitShape } from './gitgraph-sim.js';
import {
  LABEL_TOP,
  LINE_H,
  LINE_H_V,
  PILL_H,
  R,
  STYLE,
  SUB_GAP,
  TAG_GAP,
  TAG_H,
  layoutGitGraph,
  tagWidth,
  type Bend,
  type GitLayout,
  type PlacedCommit,
} from './gitgraph-layout.js';
import { lookAt } from './place.js';

const MARGIN = 12;
const PALETTE_SIZE = 8;
const CORNER_R = 12;

const SHAPE_LABEL: Record<CommitShape, string> = {
  normal: 'Commit',
  highlight: 'Commit destacado',
  reverse: 'Commit revertido',
  merge: 'Merge',
  cherry: 'Cherry-pick',
};

const laneClass = (lane: number): string => `gg-c${lane % PALETTE_SIZE}`;

function commitShape(shape: CommitShape, x: number, y: number): string {
  const c = (rad: number, cls: string): string => `<circle class="${cls}" cx="${r(x)}" cy="${r(y)}" r="${rad}"/>`;
  switch (shape) {
    case 'normal':
      return c(R, 'gg-dot');
    case 'highlight':
      return `<rect class="gg-dot" x="${r(x - R)}" y="${r(y - R)}" width="${R * 2}" height="${R * 2}" rx="2.5"/>`;
    case 'reverse': {
      const k = R * 0.45;
      return c(R, 'gg-ring') + `<path class="gg-x" d="M${r(x - k)} ${r(y - k)}L${r(x + k)} ${r(y + k)}M${r(x + k)} ${r(y - k)}L${r(x - k)} ${r(y + k)}"/>`;
    }
    case 'merge':
      return c(R + 1.5, 'gg-ring') + c(R - 3.5, 'gg-core');
    case 'cherry':
      return c(R, 'gg-ring gg-dash') + c(2.6, 'gg-core');
  }
}

function tagShape(tag: string, left: number, top: number, pointer: 'down' | 'left'): string {
  const w = tagWidth(tag);
  const mid = top + TAG_H / 2;
  const tip =
    pointer === 'down'
      ? `<path class="gg-tag" d="M${r(left + w / 2 - 4)} ${r(top + TAG_H)}L${r(left + w / 2)} ${r(top + TAG_H + 4)}L${r(left + w / 2 + 4)} ${r(top + TAG_H)}Z"/>`
      : `<path class="gg-tag" d="M${r(left)} ${r(mid - 4)}L${r(left - 4)} ${r(mid)}L${r(left)} ${r(mid + 4)}Z"/>`;
  return (
    `<rect class="gg-tag" x="${r(left)}" y="${r(top)}" width="${r(w)}" height="${TAG_H}" rx="3"/>${tip}` +
    `<circle class="gg-tag-hole" cx="${r(left + 6.5)}" cy="${r(mid)}" r="1.8"/>` +
    text(left + 13, mid + STYLE.tag.size * 0.36, tag, 'gg-tag-t')
  );
}

function labelH(p: PlacedCommit): string {
  const { x, y, label, commit } = p;
  let out = label.lines.map((l, i) => text(x, y + LABEL_TOP + 8 + i * LINE_H, l, 'gg-msg', 'middle')).join('');
  if (label.sub) out += text(x, y + LABEL_TOP + 8 + label.lines.length * LINE_H, label.sub, 'gg-id', 'middle');
  if (commit.tag) out += tagShape(commit.tag, x - tagWidth(commit.tag) / 2, y - LABEL_TOP - TAG_GAP - TAG_H, 'down');
  return out;
}

function labelV(p: PlacedCommit, labelX: number): string {
  const { y, label, commit } = p;
  let out = `<path class="gg-leader" d="M${r(p.x + R + 4)} ${r(y)}H${r(labelX - 8)}"/>`;
  let x = labelX;
  if (commit.tag) {
    out += tagShape(commit.tag, x + 4, y - TAG_H / 2, 'left');
    x += 4 + tagWidth(commit.tag) + TAG_GAP;
  }
  const base = y + STYLE.msgV.size * 0.36;
  out += label.lines.map((l, i) => text(x, base + i * LINE_H_V, l, 'gg-msg-v')).join('');
  if (label.sub) {
    const last = label.lines[label.lines.length - 1];
    const sx = last === undefined ? x : x + measure(last, STYLE.msgV) + SUB_GAP;
    out += text(sx, base + Math.max(0, label.lines.length - 1) * LINE_H_V, label.sub, 'gg-id');
  }
  return out;
}

/** The middle of a commit where its look puts it. */
function seenAt(p: PlacedCommit, looks: PieceLooks | undefined): Point {
  const { shiftX = 0, shiftY = 0 } = lookAt(looks, `actions.${p.commit.action}`) ?? {};
  return { x: p.x + shiftX, y: p.y + shiftY };
}

/** A line with its two ends where their commits are seen; its bend stays between them. */
function seenBend({ points, from, to }: Bend, isVertical: boolean, looks: PieceLooks | undefined): Point[] {
  const [, out, into] = points;
  const [a, b] = [seenAt(from, looks), seenAt(to, looks)];
  if (!out || !into) return points;
  return isVertical ? [a, { x: a.x, y: out.y }, { x: b.x, y: into.y }, b] : [a, { x: out.x, y: a.y }, { x: into.x, y: b.y }, b];
}

function draw(layout: GitLayout, looks: PieceLooks | undefined): string {
  const guides = layout.guides.map((g) => path(g.points, 'gg-guide', 0)).join('');
  const byId = new Map(layout.commits.map((p) => [p.commit.id, p]));
  const bends = layout.connectors.map((c) => path(seenBend(c, layout.vertical, looks), `gg-line ${laneClass(c.lane)}`, CORNER_R)).join('');
  const straight = layout.commits
    .map((p) => {
      const parent = p.commit.parents[0] ? byId.get(p.commit.parents[0]) : undefined;
      return parent && parent.lane === p.lane ? path([seenAt(parent, looks), seenAt(p, looks)], `gg-line ${laneClass(p.lane)}`, 0) : '';
    })
    .join('');
  const commits = layout.commits
    .map((p) => {
      const box = { x: p.x - R, y: p.y - R, width: R * 2, height: R * 2 };
      const label = layout.vertical ? labelV(p, layout.labelX) : labelH(p);
      return `<g class="oak-node ${laneClass(p.lane)}" data-id="${esc(p.commit.id)}" data-path="actions.${p.commit.action}" ${dataBox(box)}>${commitShape(p.commit.shape, p.x, p.y)}${label}</g>`;
    })
    .join('');
  const pills = layout.branches
    .map(({ name, lane, pill, action }) => {
      const t = text(pill.x + pill.width / 2, pill.y + PILL_H / 2 + STYLE.pill.size * 0.36, name, 'gg-pill-t', 'middle');
      const hook = action === undefined ? `class="${laneClass(lane)}"` : `class="oak-node ${laneClass(lane)}" data-path="actions.${action}"`;
      return `<g ${hook} data-id="${esc(name)}" ${dataBox(pill)}><rect class="gg-pill" x="${r(pill.x)}" y="${r(pill.y)}" width="${r(pill.width)}" height="${PILL_H}" rx="${PILL_H / 2}"/>${t}</g>`;
    })
    .join('');
  return guides + bends + straight + commits + pills;
}

function legendItems(layout: GitLayout): LegendItem[] {
  const shapes = new Set(layout.commits.map((p) => p.commit.shape));
  const items: LegendItem[] = (Object.keys(SHAPE_LABEL) as CommitShape[])
    .filter((s) => shapes.has(s))
    .map((s) => ({ html: `<svg viewBox="0 0 54 18"><g class="gg-c0"><path class="gg-line" d="M2 9H52"/>${commitShape(s, 27, 9)}</g></svg>`, label: SHAPE_LABEL[s] }));
  if (layout.commits.some((p) => p.commit.tag)) {
    items.push({ html: `<svg viewBox="0 0 54 18">${tagShape('v1', 12, 1.5, 'left')}</svg>`, label: 'Etiqueta (tag)' });
  }
  return items;
}

export async function renderGitGraph(spec: GitGraphSpec): Promise<RenderedDiagram> {
  const layout = layoutGitGraph(spec);
  const { bounds } = layout;
  const width = Math.ceil(bounds.width + MARGIN * 2);
  const height = Math.ceil(bounds.height + MARGIN * 2);
  const svg = svgDoc(width, height, draw(layout, spec.pieceLooks), { x: bounds.x - MARGIN, y: bounds.y - MARGIN, kind: 'gitgraph' });
  return { svg, width, height, legend: spec.legend ? legendHtml(legendItems(layout)) : '' };
}
