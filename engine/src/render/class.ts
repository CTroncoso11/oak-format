import { CLASS_RELATION_KINDS } from '../model/kinds.js';
import { CLASS_RELATION_LOOK, type RelationLook } from '../model/catalog.js';
import type { ClassItem, ClassRelation, ClassRelationKind, ClassSpec, Namespace, RenderedDiagram } from '../types.js';
import { ICONS, dataBox, esc, legendBox, legendHtml, svgDoc, text, type LegendItem } from '../svg.js';
import { measure } from '../text.js';
import { edgeInputs, turnedBody, withLabelLooks } from './edges.js';
import { holdShadows, placesOf, type Box, type Layout, type LayoutItem, type Places } from './graph.js';
import { nodeGroup, ownLayer } from './effects.js';
import { tidied } from './tidy-rust.js';
import { turnOf } from './turned.js';
import { placedLines } from './place.js';
import { sideOver } from './paint.js';
import { endText, layoutRelations, legendGlyph, markLook, ownDefs, placedMark, relationEdges, renderMarkedEdges, type EndMark } from './er-edges.js';
import { markerDefs, markerGlyph, markerId } from './markers.js';
import { classMetrics, type BoxKind, type ClassMetrics, type Member, type Visibility } from '../size/class.js';
import { classPaint, drawClass } from './nodes/class.js';
import { classIssues } from '../analysis/names/class.js';
import { refuseWrong } from '../analysis/names/refuse.js';
import { COMPOSITE_TITLE } from '../size/state.js';

const NS_TAB = 20;
const NS_PAD_TOP = NS_TAB + 16;

const VIS_LABEL: Record<Visibility, string> = { '+': 'público', '-': 'privado', '#': 'protegido', '~': 'paquete' };
function drawNamespace(ns: Namespace, b: Box): string {
  const tabW = Math.min(b.width, measure(ns.title, COMPOSITE_TITLE) + 26);
  const top = b.y + NS_TAB - 2;
  return (
    `<path class="cls-ns-tab" d="M${b.x} ${top}V${b.y + 4}Q${b.x} ${b.y} ${b.x + 4} ${b.y}H${b.x + tabW - 4}Q${b.x + tabW} ${b.y} ${b.x + tabW} ${b.y + 4}V${top}Z"/>` +
    `<rect class="cls-ns" x="${b.x}" y="${top}" width="${b.width}" height="${b.height - (top - b.y)}" rx="4"/>` +
    text(b.x + 12, b.y + 14, ns.title, 't-zone')
  );
}

const relationLook = (kind: ClassRelationKind): RelationLook => CLASS_RELATION_LOOK[kind] ?? CLASS_RELATION_LOOK.association;

const markerPrefix = (suffix: string): string => `oak-cls${suffix}`;

function markers(relations: ClassRelation[]): string {
  const looks = new Map(relations.map((rel) => [markLook(rel).suffix, markLook(rel)]));
  return [...looks.values()]
    .map(({ suffix, style, scale, headSize }) => {
      const wanted = relations
        .filter((rel) => markLook(rel).suffix === suffix)
        .flatMap((rel) => [relationLook(rel.kind).start, relationLook(rel.kind).end])
        .filter((m) => m !== undefined);
      return markerDefs(wanted, 'cls-tone', markerPrefix(suffix), style, scale, headSize);
    })
    .join('');
}

const SHORT_LINE = 34;

function cardinalities(relations: ClassRelation[], layout: Layout): string {
  let out = '';
  relations.forEach((rel, i) => {
    const laid = layout.edges.get(`e${i}`);
    if (!laid || laid.points.length < 2 || rel.from === rel.to) return;
    const lk = relationLook(rel.kind);
    const { scale } = markLook(rel);
    const gap = (marker: RelationLook['start']): number => {
      const glyph = marker ? markerGlyph(marker) : undefined;
      return glyph ? (glyph.h / 2) * scale + 1 : 2 + sideOver(rel.weight);
    };
    const ends: [string, string | undefined, string | undefined, boolean][] = [
      [rel.from, rel.fromCard, rel.fromRole, !lk.reversed],
      [rel.to, rel.toCard, rel.toRole, lk.reversed],
    ];
    // In a line this short the mark of one end is beside the text of the other one.
    const [a, b] = laid.points;
    const isShort = laid.points.length === 2 && a !== undefined && b !== undefined && Math.hypot(b.x - a.x, b.y - a.y) < SHORT_LINE;
    const both = Math.max(gap(lk.start), gap(lk.end));
    const parts: string[] = [];
    for (const [id, card, role, atStart] of ends) {
      const body = turnedBody(layout, id);
      const aside = isShort ? both : gap(atStart ? lk.start : lk.end);
      if (card !== undefined) parts.push(endText(laid.points, atStart, card, aside, 't-edge cls-mult', body));
      if (role !== undefined) parts.push(endText(laid.points, atStart, role, -(aside + 9), 't-edge cls-role', body));
    }
    if (parts.length > 0) out += `<g class="oak-ecard" data-index="${i}">${ownLayer(rel.opacity, parts.join(''))}</g>`;
  });
  return out;
}

function legend(spec: ClassSpec, kinds: Set<BoxKind>, used: Member[]): LegendItem[] {
  const present = new Set(spec.relations.map((rel) => rel.kind));
  const items = CLASS_RELATION_KINDS.filter((k) => present.has(k)).map((k) => {
    const lk = relationLook(k);
    const marker = lk.start ?? lk.end;
    const glyph = marker ? markerGlyph(marker) : undefined;
    return legendGlyph(glyph, `cls-line${lk.line !== 'solid' ? ' cls-dash' : ''}`, 'cls-tone', lk.label, lk.start !== undefined && lk.start !== 'triangle');
  });
  if (kinds.has('interface')) items.push(legendBox('cls-head-interface cls-frame-interface', 'Interfaz'));
  if (kinds.has('abstract')) items.push({ html: '<svg viewBox="0 0 36 12"><text x="18" y="10" class="cls-mem cls-italic" text-anchor="middle">Abc</text></svg>', label: 'Abstracta (cursiva)' });
  const vis = (['+', '-', '#', '~'] as const).filter((v) => used.some((m) => m.vis === v));
  if (vis.length > 0) items.push({ html: '', label: vis.map((v) => `${v} ${VIS_LABEL[v]}`).join(' · ') });
  const statuses = new Set(spec.classes.map((c) => c.status));
  if (statuses.has('prop')) items.push(legendBox('n-prop', 'Elemento propuesto'));
  if (statuses.has('risk')) items.push(legendBox('n-risk', 'Riesgo'));
  return items;
}

function reversedRelation(rel: ClassRelation): ClassRelation & { backwards: true } {
  return {
    ...rel,
    backwards: true,
    from: rel.to,
    to: rel.from,
    via: rel.via ? [...rel.via].reverse() : undefined,
    exit: rel.enter,
    enter: rel.exit,
    exitAt: rel.enterAt,
    enterAt: rel.exitAt,
    labelAt: rel.labelAt === undefined ? undefined : 1 - rel.labelAt,
  };
}

export async function renderClass(spec: ClassSpec, near?: Places): Promise<RenderedDiagram> {
  refuseWrong(spec, classIssues);
  const classes = new Map<string, ClassItem>();
  const measured = new Map<string, ClassMetrics>();
  for (const c of spec.classes) {
    classes.set(c.id, c);
    measured.set(c.id, classMetrics(c));
  }

  const namespaces = spec.namespaces ?? [];
  const nsOf = new Map<string, Namespace>();
  for (const ns of namespaces) {
    for (const id of ns.classes) nsOf.set(id, ns);
  }

  const leaf = (id: string): LayoutItem => {
    const m = measured.get(id);
    const size = { width: m?.width ?? 0, height: m?.height ?? 0 };
    return { kind: 'leaf', id, ...size, turn: turnOf(classes.get(id) ?? {}, size, m?.label ?? m) };
  };
  const items: LayoutItem[] = [];
  const placed = new Set<string>();
  for (const c of spec.classes) {
    const ns = nsOf.get(c.id);
    if (!ns) items.push(leaf(c.id));
    else if (!placed.has(ns.id)) {
      placed.add(ns.id);
      items.push({ kind: 'group', id: ns.id, padTop: NS_PAD_TOP, minWidth: measure(ns.title, COMPOSITE_TITLE) + 40, children: ns.classes.map(leaf) });
    }
  }
  for (const ns of namespaces) {
    if (ns.classes.length === 0) items.push({ kind: 'group', id: ns.id, padTop: NS_PAD_TOP, minWidth: measure(ns.title, COMPOSITE_TITLE) + 40, children: [{ kind: 'leaf', id: `${ns.id}__empty`, width: 80, height: 20 }] });
  }

  const relations = spec.relations;
  const oriented = relations.map((rel) => {
    const lk = relationLook(rel.kind);
    const labelled: ClassRelation = rel.label === undefined && lk.text !== undefined ? { ...rel, label: lk.text } : rel;
    return { ...(lk.reversed ? reversedRelation(labelled) : labelled), start: lk.start, end: lk.end };
  });
  const edges = withLabelLooks(relationEdges(oriented), spec);
  const inputs = edgeInputs(edges);
  const layout = holdShadows(await layoutRelations(items, inputs, spec.direction ?? 'down', spec, near), classes.values());
  const frames = namespaces.flatMap((ns) => {
    const box = layout.boxes.get(ns.id);
    return box ? [{ box, title: { x: box.x + 14, y: box.y + 6, width: measure(ns.title, COMPOSITE_TITLE), height: 14 } }] : [];
  });
  const lined = tidied(placedLines(layout, spec.pieceLooks, 'class', spec.format !== undefined), { frames: frames.map(({ box }) => box), titles: frames.map(({ title }) => title) });

  let zonesSvg = '';
  for (const ns of namespaces) {
    const b = layout.boxes.get(ns.id);
    if (b) zonesSvg += `<g class="oak-zone" data-id="${esc(ns.id)}" ${dataBox(b)}>${drawNamespace(ns, b)}</g>`;
  }
  let nodesSvg = '';
  for (const [id, c] of classes) {
    const b = layout.boxes.get(id);
    const m = measured.get(id);
    if (b && m) nodesSvg += nodeGroup(c, b, classPaint(c, m), drawClass(c, m, b), '', undefined, ICONS);
  }

  const ahead = new Map<string, string>();
  const mark = (rel: ClassRelation, marker: RelationLook['start']): EndMark | undefined => {
    const glyph = marker && markerGlyph(marker);
    if (!marker || !glyph) return undefined;
    const own = markLook(rel);
    return { marker, id: (px) => placedMark(ahead, markerId(marker, markerPrefix(own.suffix)), glyph, px, 'cls-tone', own) };
  };
  const { lines, labels } = renderMarkedEdges(edges, lined, (i) => {
    const rel = relations[i];
    const lk = rel ? relationLook(rel.kind) : CLASS_RELATION_LOOK.association;
    return {
      cls: `cls-line cls-tone${lk.line !== 'solid' ? ' cls-dash' : ''}`,
      start: rel && mark(rel, lk.start),
      end: rel && mark(rel, lk.end),
    };
  });

  const body = markers(relations) + ownDefs(ahead) + zonesSvg + lines + nodesSvg + labels + cardinalities(relations, lined);
  const svg = svgDoc(layout.width, layout.height, body, { x: layout.x, y: layout.y, kind: 'class', route: lined.route });
  const boxed = [...measured.values()].filter((m) => !m.label);
  return {
    svg,
    width: layout.width,
    height: layout.height,
    legend: spec.legend ? legendHtml(legend(spec, new Set(boxed.map((m) => m.kind)), boxed.flatMap((m) => [...m.attrs, ...m.meths]))) : '',

    ...placesOf(layout),
  };
}
