import type { SpecZoneKind } from '../model/kinds.js';
import { catalogEntryOf } from '../model/catalog.js';
import type { ArchNode, ArchSpec, ArchZone, RenderedDiagram } from '../types.js';
import { ICONS, dataBox, esc, legendBox, legendHtml, svgDoc, text, type LegendItem } from '../svg.js';
import { measure, wrap } from '../text.js';
import { isObject } from '../model/model.js';
import { lateSubtitles } from '../model/scene/late-subtitles.js';
import { word } from './lang.js';
import { holdShadows, layoutGraph, placesOf, type Box, type LayoutItem, type Places } from './graph.js';
import { edgeInputs, edgeLegend, prepareEdges, renderEdges, withLabelLooks, withMarks } from './edges.js';
import { nodeGroup } from './effects.js';
import { betweenBoxes, reachRows, rowOwners } from './row-ends.js';
import { tidied } from './tidy-rust.js';
import { turnIn } from './turn.js';
import { outlinesOf, turnOf } from './turned.js';
import { lookAt, placedLines } from './place.js';
import { isTitleOut, titleBox } from './zone-title.js';
import { drawGeometry, geometryMarkup } from './shape-geometry.js';
import { drawLabelLines } from './shape-label.js';
import { SHAPE_TEXT, TEXT_PAD, textLook } from './text-style.js';
import { archMetrics, worded, type ArchMetrics } from '../size/arch.js';
import { archPaint, drawArchNode } from './nodes/arch.js';
import { archIssues } from '../analysis/names/graphs.js';
import { refuseWrong } from '../analysis/names/refuse.js';
import { COMPOSITE_TITLE } from '../size/state.js';

/** `isOut`: its title is not inside, and leaves its room to the boxes. */
function zonePadTop(z: ArchZone, isOut = false): number {
  return (isOut ? 20 : 38) + (z.note ? 14 : 0);
}

const ZONE_CLASS: Record<ArchZone['kind'], string> = {
  gcp: 'z-gcp',
  country: 'z-country',
  store: 'z-store',
  plain: 'z-plain',
  boundary: 'c4-boundary',
  'enterprise-boundary': 'c4-boundary',
  'system-boundary': 'c4-boundary',
  'container-boundary': 'c4-boundary',
  'deployment-node': 'c4-deployment',
};
const ZONE_RX = 8;
const BOUNDARY_KINDS: ReadonlySet<SpecZoneKind> = new Set(['boundary', 'enterprise-boundary', 'system-boundary', 'container-boundary']);
const BOUNDARY_TYPE_LABEL: Partial<Record<SpecZoneKind, string>> = {
  'enterprise-boundary': 'Empresa',
  'system-boundary': 'Sistema de software',
  'container-boundary': 'Contenedor',
};

const paddedInner = (b: Box): Box => ({
  x: b.x + TEXT_PAD.x,
  y: b.y + TEXT_PAD.y,
  width: Math.max(0, b.width - 2 * TEXT_PAD.x),
  height: Math.max(0, b.height - 2 * TEXT_PAD.y),
});

const boundaryTypeLine = (z: ArchZone): string | undefined => {
  const label = BOUNDARY_TYPE_LABEL[z.kind];
  return label === undefined ? undefined : `[${word(label)}]`;
};

const boundaryBottomPad = (z: ArchZone): number => (boundaryTypeLine(z) ? 32 : 18);

function drawBoundaryZone(z: ArchZone, b: Box): string {
  const entry = catalogEntryOf('architecture', { kind: z.kind });
  const geom = entry?.geometry ?? 'boundary';
  const kindLabel = BOUNDARY_TYPE_LABEL[z.kind];
  const params = {
    labelAt: 'bottom-left',
    ...(kindLabel !== undefined ? { typeLabel: kindLabel } : {}),
    ...(entry?.params ?? {}),
  };
  const drawing = drawGeometry(geom, b, { params });
  const base = ZONE_CLASS[z.kind];
  let out = geometryMarkup(drawing, (role) => {
    if (role === 'body' || role === 'solid') return base;
    if (role === 'detail') return `${base} oak-detail`;
    return 'oak-shade';
  });
  const tl = textLook({}, 11);
  const area = paddedInner(drawing.inner);
  const style = tl.measure({ size: 11 });
  const rawType = typeof params.typeLabel === 'string' ? word(params.typeLabel) : undefined;
  const typeLine = rawType ? (rawType.startsWith('[') ? rawType : `[${rawType}]`) : undefined;
  const lines = wrap(z.title, Math.max(1, area.width), style);
  if (typeLine) lines.push(...wrap(typeLine, Math.max(1, area.width), style));
  out += drawLabelLines(lines, area, tl, 11, 'c4-boundary-t', { align: 'left', valign: 'bottom', lineH: 14 });
  return out;
}

function drawDeploymentZone(z: ArchZone, b: Box): string {
  const entry = catalogEntryOf('architecture', { kind: z.kind });
  const geom = entry?.geometry ?? 'c4-deployment';
  const drawing = drawGeometry(geom, b, { params: entry?.params ?? {} });
  const base = ZONE_CLASS[z.kind];
  let out = geometryMarkup(drawing, (role) => {
    if (role === 'body' || role === 'solid') return base;
    if (role === 'detail') return `${base} oak-detail`;
    return 'oak-shade';
  });
  const tl = textLook({}, SHAPE_TEXT.size);
  const area = paddedInner(drawing.inner);
  const lines = wrap(z.title, Math.max(1, area.width), tl.measure(SHAPE_TEXT));
  out += drawLabelLines(lines, area, tl, SHAPE_TEXT.size, 't-lbl', { align: 'left', valign: 'top', lineH: 14 });
  return out;
}

function drawZone(z: ArchZone, b: Box, isOut: boolean): string {
  if (BOUNDARY_KINDS.has(z.kind)) return drawBoundaryZone(z, b);
  if (z.kind === 'deployment-node') return drawDeploymentZone(z, b);
  const band = zonePadTop(z) - 8;
  const { x, y, width: w } = b;
  let out = isOut ? '' : `<path class="zb-${z.kind}" d="M${x} ${y + band}V${y + ZONE_RX}Q${x} ${y} ${x + ZONE_RX} ${y}H${x + w - ZONE_RX}Q${x + w} ${y} ${x + w} ${y + ZONE_RX}V${y + band}Z"/>`;
  out += `<rect class="${ZONE_CLASS[z.kind]}" x="${x}" y="${y}" width="${w}" height="${b.height}" rx="${ZONE_RX}"/>`;
  out += text(x + 14, y + 17, z.title, 't-zone');
  if (z.note) out += text(x + 14, y + (isOut ? 17 : 31), z.note, 't-sm');
  return out;
}

const HINT_MAX = 8;

function evidenceHint(evidence: string[] | undefined): string | undefined {
  if (!evidence?.length) return undefined;
  const more = evidence.length > HINT_MAX ? `\n… +${evidence.length - HINT_MAX}` : '';
  return evidence.slice(0, HINT_MAX).join('\n') + more;
}

export async function renderArch(spec: ArchSpec, near?: Places): Promise<RenderedDiagram> {
  refuseWrong(spec, archIssues);
  const nodes = new Map<string, ArchNode>();
  const zones = new Map<string, ArchZone>();
  const measured = new Map<string, ArchMetrics>();
  const lookOf = (id: string): ReturnType<typeof lookAt> => lookAt(spec.pieceLooks, id);
  /** The zones of C4 write their title under them. */
  const isOut = (z: ArchZone): boolean => !BOUNDARY_KINDS.has(z.kind) && z.kind !== 'deployment-node' && isTitleOut(lookOf(z.id));
  const late = isObject(spec) ? lateSubtitles(spec) : new Set<string>();

  const register = (raw: ArchNode): LayoutItem => {
    const n = worded(raw);
    nodes.set(n.id, n);
    const m = archMetrics(n, late.has(n.id));
    measured.set(n.id, m);
    return { kind: 'leaf', id: n.id, width: m.width, height: m.height, turn: turnOf(n, m, m) };
  };
  const registerZone = (z: ArchZone): LayoutItem => {
    zones.set(z.id, z);
    const typeLine = boundaryTypeLine(z);
    const minTitle = Math.max(
      measure(z.title, COMPOSITE_TITLE) + 28,
      typeLine ? measure(typeLine, { size: 11 }) + 28 : 0,
    );
    const children = [...z.nodes.map(register), ...z.zones.map(registerZone)];
    if (children.length === 0) children.push({ kind: 'leaf', id: `${z.id}__empty`, width: minTitle, height: 20 });
    const padBottom = BOUNDARY_KINDS.has(z.kind) ? boundaryBottomPad(z) : 0;
    return {
      kind: 'group',
      id: z.id,
      padTop: zonePadTop(z, isOut(z)),
      ...(padBottom > 0 ? { padBottom } : {}),
      minWidth: minTitle,
      children,
    };
  };

  const items = [...spec.nodes.map(register), ...spec.zones.map(registerZone)];
  const rows = rowOwners(nodes);
  const edges = withLabelLooks(withMarks(prepareEdges(betweenBoxes(spec.edges, rows)), spec), spec).map((e, i) => ({ ...e, hint: evidenceHint(spec.edges[i]?.evidence) }));
  const between = holdShadows(await layoutGraph(items, edgeInputs(edges), spec.direction ?? 'right', spec.aspect, spec.positions, undefined, false, near), nodes.values());
  const reached = reachRows(placedLines(between, spec.pieceLooks, 'architecture', spec.format !== undefined), edges, nodes, measured, between.boxes);
  const frames = [...zones.values()].flatMap((z) => {
    const box = between.boxes.get(z.id);
    if (!box) return [];
    const title = titleBox(isOut(z) ? lookOf(z.id) : undefined, box, measure(z.title, COMPOSITE_TITLE));
    const hasNote = z.note !== undefined && !BOUNDARY_KINDS.has(z.kind) && z.kind !== 'deployment-node';
    // Some room at the left, or a line beside its first letter reads as one more letter.
    const note = hasNote ? [{ x: box.x + 10, y: box.y + (isOut(z) ? 6 : 18), width: measure(z.note ?? '', { size: 11 }) + 8, height: 20 }] : [];
    return [{ box, titles: [title, ...note] }];
  });
  const outlines = outlinesOf(measured);
  const lined = tidied(reached, {
    frames: frames.map(({ box }) => box),
    titles: frames.flatMap(({ titles }) => titles),
    outlines,
    fixed: [...new Set(edges.flatMap((e) => (e.fromRow !== undefined || e.toRow !== undefined ? [e.id] : [])))],
  });
  // The boxes are drawn where the graph put them: their look moves them.
  const layout = { ...lined, boxes: between.boxes };

  let zonesSvg = '';
  const drawZones = (list: ArchZone[]): void => {
    for (const z of list) {
      const b = layout.boxes.get(z.id);
      if (b) zonesSvg += `<g class="oak-zone" data-id="${esc(z.id)}" ${dataBox(b)}>${drawZone(z, b, isOut(z))}</g>`;
      drawZones(z.zones);
    }
  };
  drawZones(spec.zones);

  let nodesSvg = '';
  for (const [id, n] of nodes) {
    const b = layout.boxes.get(id);
    const m = measured.get(id);
    const title = n.source ? `<title>${esc(n.source)}</title>` : '';
    if (b && m) nodesSvg += nodeGroup(n, b, archPaint(n), drawArchNode(n, m, b, ICONS, spec.iconColor === 'brand', spec.datasets), title, turnIn(outlines, id), ICONS);
  }

  const { lines, labels } = renderEdges(edges, lined);
  const svg = svgDoc(layout.width, layout.height, zonesSvg + lines + nodesSvg + labels, { x: layout.x, y: layout.y, kind: 'architecture', route: layout.route });

  const variants = new Set([...nodes.values()].map((n) => n.variant));
  const legend: LegendItem[] = [...edgeLegend(spec.edges)];
  if (variants.has('ext')) legend.push(legendBox('n-ext', 'Externo'));
  if (variants.has('prop')) legend.push(legendBox('n-prop', 'Elemento propuesto'));
  if (variants.has('risk')) legend.push(legendBox('n-risk', 'Riesgo'));

  return {
    svg,
    width: layout.width,
    height: layout.height,
    legend: spec.legend ? legendHtml(legend) : '',

    ...placesOf(layout),
  };
}
