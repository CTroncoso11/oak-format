import { sankeyWords } from '../i18n/sankey.js';
import { flows } from '../model/data/query.js';
import type { Dataset } from '../model/data/types.js';
import { SANKEY_LIMITS } from '../model/parts/sankey.js';
import { PALETTE, isPaletteName } from '../specs/color.js';
import type { SankeySpec } from '../specs/sankey.js';
import { dataBox, esc, legendHtml, r, svgDoc, text, type LegendItem } from '../svg.js';
import type { RenderedDiagram } from '../types.js';
import { paintHex } from './paint.js';
import { lookAt, placedPoint } from './place.js';
import { colorClass, formatNumber, decimalsOf, withUnit } from './chart-common.js';
import type { Datasets } from './chart-data.js';
import {
  BAR,
  TITLE_LINE,
  TITLE_STYLE,
  VALUE_STYLE,
  layoutSankey,
  nodeIds,
  type FlowLink,
  type FlowNode,
  type PlacedBand,
  type PlacedNode,
  type SankeyLayout,
} from './sankey-layout.js';

const MARGIN = 12;
const HEAD_GAP = 12;
const BAND_OPACITY = 0.45;
const EMPTY = { width: 600, height: 120 };
const INK = 'style="color:var(--ink)"';

export interface SankeyContent {
  nodes: FlowNode[];
  links: FlowLink[];
  /** Values of the `color` step, in the order of their palette colours. */
  groups: string[];
  /** The level whose nodes are the groups. */
  groupLevel?: number;
  heads: string[];
}

function subset(set: Dataset, column: number, value: string): Dataset {
  return { ...set, rows: set.rows.filter((row) => String(row[column] ?? '') === value) };
}

/** What is drawn: the written links, or the ones that the query takes from its dataset. */
export function sankeyContent(spec: SankeySpec, datasets?: Datasets): SankeyContent {
  const q = spec.data;
  if (!q) return { nodes: spec.nodes, links: spec.links, groups: [], heads: [] };
  const set = datasets && Object.hasOwn(datasets, q.from) ? datasets[q.from] : undefined;
  if (!set) return { nodes: [], links: [], groups: [], heads: [] };
  const made = flows(set, q);
  const column = q.avg === undefined ? set.columns.findIndex((c) => c.name === q.color) : -1;
  const groups = column < 0 ? [] : [...new Set(set.rows.map((row) => String(row[column] ?? '')))];
  const links: FlowLink[] = groups.length ? groups.flatMap((group) => flows(subset(set, column, group), q).links.map((l) => ({ ...l, group }))) : made.links;
  const linked = new Set(links.flatMap((l) => [l.from, l.to]));
  const written = new Map(spec.nodes.map((n) => [n.id, n]));
  const nodes = made.nodes.filter((n) => linked.has(n.id)).map((n) => ({ ...n, title: written.get(n.title)?.title ?? n.title }));
  const steps = q.steps?.length ? q.steps : [q.by ?? '', q.split ?? ''];
  const at = column < 0 ? -1 : steps.indexOf(q.color ?? '');
  return { nodes, links, groups, groupLevel: at < 0 ? undefined : at, heads: steps };
}

const percent = (share: number): string => (share > 0 && share < 0.005 ? '<1' : String(Math.round(share * 100)));

const amount = (value: number, unit: string | undefined): string => withUnit(formatNumber(value, Math.min(2, decimalsOf(value))), unit);

const written = (color: string): string | undefined => {
  if (isPaletteName(color)) return `style="color:var(--c-${color},${PALETTE[color]})"`;
  const hex = paintHex(color);
  return hex && `style="color:${hex}"`;
};

/** The colour of each node and band, as the attributes that set `currentColor`. */
function paints(spec: SankeySpec, content: SankeyContent): { node: (n: PlacedNode) => string; band: (b: PlacedBand) => string } {
  const groupPaint = (group: string): string => `class="${colorClass(content.groups.indexOf(group))}"`;
  const colors = new Map(spec.nodes.flatMap((n) => (n.color ? [[n.id, n.color] as const] : [])));
  const order = new Map(nodeIds(content.nodes, content.links).map((id, i) => [id, i]));
  /** With data an id is `level:value`, and a written node names the value. */
  const key = (id: string): string => (spec.data ? id.slice(id.indexOf(':') + 1) : id);
  const own = (id: string): string => {
    const color = colors.get(key(id));
    return (color && written(color)) || `class="${colorClass(order.get(id) ?? 0)}"`;
  };
  if (!content.groups.length) return { node: (n) => own(n.id), band: (b) => own(b.from) };
  return {
    node: (n) => (n.level === content.groupLevel ? groupPaint(key(n.id)) : colors.has(key(n.id)) ? own(n.id) : INK),
    band: (b) => groupPaint(b.group ?? ''),
  };
}

function drawBand(band: PlacedBand, paint: string, label: string): string {
  return (
    `<g class="oak-edge" data-index="${band.index}" data-from="${esc(band.from)}" data-to="${esc(band.to)}" data-kind="flow" role="img" aria-label="${esc(label)}">` +
    `<title>${esc(label)}</title><g ${paint}><path d="${band.path}" fill="currentColor" fill-opacity="${BAND_OPACITY}"/></g></g>`
  );
}

function drawNode(node: PlacedNode, paint: string, index: number, label: string): string {
  const { box, lines, detail } = node;
  const { x, y, anchor } = node.label;
  const titles = lines.map((line, i) => text(x, y + TITLE_STYLE.size + i * TITLE_LINE - 2, line, 'ch-name ch-val-halo', anchor)).join('');
  const second = text(x, y + lines.length * TITLE_LINE + VALUE_STYLE.size - 1, detail, 'ch-tick ch-val-halo', anchor);
  const path = index < 0 ? '' : ` data-path="nodes.${index}"`;
  return (
    `<g class="oak-node" data-id="${esc(node.id)}"${path} ${dataBox(box)}><title>${esc(label)}</title>` +
    `<g ${paint}><rect x="${r(box.x)}" y="${r(box.y)}" width="${r(box.width)}" height="${r(box.height)}" rx="2" fill="currentColor"/></g>${titles}${second}</g>`
  );
}

/** The name of each step above its column; only a drawing to the right has columns. */
function drawHeads(layout: SankeyLayout, heads: readonly string[], y: number): string {
  const last = Math.max(...layout.nodes.map((n) => n.level));
  return heads
    .map((head, level) => {
      const node = layout.nodes.find((n) => n.level === level);
      if (!node) return '';
      const end = level === last;
      return text(end ? node.box.x + BAR : node.box.x, y, head, 'ch-caption', end ? 'end' : 'start');
    })
    .join('');
}

function notice(message: string): RenderedDiagram {
  const { width, height } = EMPTY;
  const body = text(width / 2, height / 2, message, 'ch-tick', 'middle');
  return { svg: svgDoc(width, height, body, { kind: 'sankey' }), width, height, legend: '' };
}

export async function renderSankey(spec: SankeySpec & { datasets?: Datasets }): Promise<RenderedDiagram> {
  const words = sankeyWords();
  const content = sankeyContent(spec, spec.datasets);
  if (!content.nodes.length && !content.links.length) return notice(words.noData);
  if (nodeIds(content.nodes, content.links).length > SANKEY_LIMITS.nodes) return notice(words.tooManyNodes(SANKEY_LIMITS.nodes));
  if (content.links.length > SANKEY_LIMITS.links) return notice(words.tooManyLinks(SANKEY_LIMITS.links));
  const direction = spec.direction ?? 'right';
  const index = new Map(spec.data ? [] : spec.nodes.map((n, i) => [n.id, i]));
  const layout = layoutSankey({
    ...content,
    direction,
    seen: (id, box, p) => placedPoint(lookAt(spec.pieceLooks, `nodes.${index.get(id) ?? -1}`), box, p),
    detail: (value, share) => `${amount(value, spec.unit)} · ${percent(share)} %`,
  });
  const paint = paints(spec, content);
  const titles = new Map(layout.nodes.map((n) => [n.id, n.title]));
  const bands = layout.bands
    .map((b) => {
      const from = titles.get(b.from) ?? b.from;
      const label = words.band(b.group ? `${b.group}, ${from}` : from, titles.get(b.to) ?? b.to, amount(b.value, spec.unit), percent(layout.total ? b.value / layout.total : 0));
      return drawBand(b, paint.band(b), label);
    })
    .join('');
  const nodes = layout.nodes.map((n) => drawNode(n, paint.node(n), index.get(n.id) ?? -1, words.node(n.title, amount(n.value, spec.unit), percent(n.share)))).join('');
  const { bounds } = layout;
  const headRoom = direction === 'right' && content.heads.length ? HEAD_GAP * 2 : 0;
  const heads = headRoom ? drawHeads(layout, content.heads, bounds.y - HEAD_GAP) : '';
  const width = Math.ceil(bounds.width + MARGIN * 2);
  const height = Math.ceil(bounds.height + headRoom + MARGIN * 2);
  const svg = svgDoc(width, height, heads + bands + nodes, { x: bounds.x - MARGIN, y: bounds.y - headRoom - MARGIN, kind: 'sankey' });
  const items: LegendItem[] = content.groups.map((group) => ({
    html: `<svg viewBox="0 0 36 12"><g class="${colorClass(content.groups.indexOf(group))}"><rect x="2" y="1" width="30" height="10" fill="currentColor"/></g></svg>`,
    label: group,
  }));
  return { svg, width, height, legend: spec.legend ? legendHtml(items) : '' };
}
