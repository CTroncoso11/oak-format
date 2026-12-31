import { NOTE_SUFFIX } from '../model/kinds.js';
import { declaredZ, hasBoxes, sortByZ } from '../stacking.js';
import type { DiagramSpec } from '../types.js';

type Kind = 'node' | 'shape';

interface Group {
  id: string;
  kind: Kind;
  start: number;
  end: number;
}

interface Item extends Group {
  z: number;
}

const TAG = /<g\b[^>]*>|<\/g>/g;
const EDGE_OPEN = '<g class="oak-edge"';
const SHAPES_OPEN = '<g class="oak-shapes">';
const CLOSE = '</g>';

function kindOf(tag: string): Kind | undefined {
  const cls = /\bclass="([^"]*)"/.exec(tag)?.[1]?.split(/\s+/) ?? [];
  if (cls.includes('oak-node')) return 'node';
  return cls.includes('oak-shape') ? 'shape' : undefined;
}

/** Outermost `g.oak-node` / `g.oak-shape` groups in document order. */
function groupsOf(svg: string): Group[] {
  const found: Group[] = [];
  const open: { group?: Omit<Group, 'end'> }[] = [];
  let inside = false;
  for (const m of svg.matchAll(TAG)) {
    const tag = m[0];
    if (tag === CLOSE) {
      const top = open.pop();
      if (top?.group) {
        found.push({ ...top.group, end: m.index + CLOSE.length });
        inside = false;
      }
      continue;
    }
    if (tag.endsWith('/>')) continue;
    const kind = inside ? undefined : kindOf(tag);
    const id = kind ? /\bdata-id="([^"]*)"/.exec(tag)?.[1] : undefined;
    if (kind && id !== undefined) {
      inside = true;
      open.push({ group: { id, kind, start: m.index } });
    } else open.push({});
  }
  return found.sort((a, b) => a.start - b.start);
}

const owner = (id: string): string => (id.endsWith(NOTE_SUFFIX) ? id.slice(0, -NOTE_SUFFIX.length) : id);

const isContiguous = (svg: string, groups: readonly Group[]): boolean => groups.every((g, i) => i === 0 || svg.slice(groups[i - 1]?.end, g.start).trim() === '');

/**
 * Paints nodes and free shapes in one stack ordered by `z` (equal `z` keeps nodes in their order, then shapes).
 * Nodes are flat siblings in every renderer (zones and lanes are separate groups drawn first), so the sort happens
 * among them: shapes below the lowest node go under the connectors, shapes in between join the node run, and the
 * rest stay in the shapes layer over the labels. Without any `z` the SVG is returned untouched.
 */
export function applyStack(spec: DiagramSpec, svg: string): string {
  const z = declaredZ(spec);
  if (z.size === 0) return svg;
  const groups = groupsOf(svg);
  const nodes = hasBoxes(spec.type) ? groups.filter((g) => g.kind === 'node') : [];
  const shapes = groups.filter((g) => g.kind === 'shape');
  if (shapes.length === 0 && nodes.length === 0) return svg;
  if (!isContiguous(svg, nodes) || !isContiguous(svg, shapes)) return svg;

  const items: Item[] = [...nodes, ...shapes].map((g) => ({ ...g, z: z.get(owner(g.id)) ?? 0 }));
  const sorted = sortByZ(items);
  const raw = (list: readonly Item[]): string => list.map((g) => svg.slice(g.start, g.end)).join('');
  const firstNode = sorted.findIndex((g) => g.kind === 'node');
  const lastNode = sorted.reduce((last, g, i) => (g.kind === 'node' ? i : last), -1);
  const under = firstNode < 0 ? [] : sorted.slice(0, firstNode);
  const among = firstNode < 0 ? [] : sorted.slice(firstNode, lastNode + 1);
  const over = sorted.slice(firstNode < 0 ? 0 : lastNode + 1);

  const edits: { start: number; end: number; text: string }[] = [];
  const firstShape = shapes[0];
  const lastShape = shapes[shapes.length - 1];
  const layer = firstShape ? svg.lastIndexOf(SHAPES_OPEN, firstShape.start) : -1;
  if (firstShape && lastShape && layer >= 0) edits.push({ start: layer, end: lastShape.end + CLOSE.length, text: `${SHAPES_OPEN}${raw(over)}${CLOSE}` });
  const firstRun = nodes[0];
  const lastRun = nodes[nodes.length - 1];
  if (firstRun && lastRun) {
    const edge = svg.indexOf(EDGE_OPEN);
    const beforeEdges = under.length > 0 && edge >= 0 && edge < firstRun.start;
    edits.push({ start: firstRun.start, end: lastRun.end, text: (beforeEdges ? '' : raw(under)) + raw(among) });
    if (beforeEdges) edits.push({ start: edge, end: edge, text: raw(under) });
  }
  if (edits.length === 0) return svg;
  return edits.sort((a, b) => b.start - a.start).reduce((acc, e) => acc.slice(0, e.start) + e.text + acc.slice(e.end), svg);
}
