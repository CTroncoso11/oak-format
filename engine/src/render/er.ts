import type { EdgeMarker } from '../model/kinds.js';
import type { Cardinality, ColumnKey, ErEntity, ErRelation, ErSpec, RenderedDiagram } from '../types.js';
import { legendBox, legendHtml, svgDoc, type LegendItem } from '../svg.js';
import { edgeInputs, markShift, turnedBody, withLabelLooks } from './edges.js';
import { holdShadows, placesOf, type LayoutItem, type Places } from './graph.js';
import { nodeGroup } from './effects.js';
import { tidied } from './tidy-rust.js';
import { turnOf } from './turned.js';
import { placedLines } from './place.js';
import { word } from './lang.js';
import { layoutRelations, legendGlyph, markLook, markerDef, ownDefs, placedMark, relationEdges, renderMarkedEdges, type EndMark, type Glyph } from './er-edges.js';
import { markerGlyph } from './markers.js';
import { erMetrics, type EntityMetrics } from '../size/er.js';
import { erIssues } from '../analysis/names/graphs.js';
import { refuseWrong } from '../analysis/names/refuse.js';
import { KEY_LABEL, drawEntity, entityPaint, tone, type Tone } from './nodes/er.js';

const KEY_NAME: Record<ColumnKey, string> = { pk: 'Clave primaria', fk: 'Clave foránea', uk: 'Clave única' };

const CARD_LABEL: Record<Cardinality, string> = {
  one: 'Exactamente uno',
  'zero-one': 'Cero o uno',
  many: 'Uno o muchos',
  'zero-many': 'Cero o muchos',
  none: 'Ninguna',
};

export const CARD_MARKER: Record<Exclude<Cardinality, 'none'>, EdgeMarker> = {
  one: 'cf-one',
  'zero-one': 'cf-zero-one',
  many: 'cf-many',
  'zero-many': 'cf-zero-many',
};

const markerId = (card: Exclude<Cardinality, 'none'>, t: Tone, suffix: string): string => `oak-er-${card}-${t}${suffix}`;
const cardMarker = (card: Cardinality): EdgeMarker => (card === 'none' ? 'none' : CARD_MARKER[card]);
const cardGlyph = (card: Cardinality): Glyph | undefined => markerGlyph(cardMarker(card));

function relationClass(rel: ErRelation): string {
  return `er-line er-tone-${tone(rel.status)}${rel.identifying ? '' : ' er-nonid'}`;
}

function markers(relations: ErRelation[]): string {
  const ids = new Map<string, string>();
  for (const rel of relations) {
    const t = tone(rel.status);
    const { suffix, style, scale, headSize } = markLook(rel);
    for (const card of [rel.fromCard, rel.toCard]) {
      const glyph = cardGlyph(card);
      if (!glyph || card === 'none') continue;
      const id = markerId(card, t, suffix);
      ids.set(id, markerDef(id, glyph, `er-tone-${t}`, style, scale, headSize));
    }
  }
  return ids.size > 0 ? `<defs>${[...ids.values()].join('')}</defs>` : '';
}

function legend(spec: ErSpec): LegendItem[] {
  const items: LegendItem[] = [];
  const rels = spec.relations;
  if (rels.some((x) => x.identifying)) items.push(legendGlyph(undefined, 'er-line', 'er-tone-base', 'Relación identificadora'));
  if (rels.some((x) => !x.identifying)) items.push(legendGlyph(undefined, 'er-line er-nonid', 'er-tone-base', 'Relación no identificadora'));
  const cards = new Set(rels.flatMap((x) => [x.fromCard, x.toCard]));
  for (const card of ['one', 'zero-one', 'many', 'zero-many'] as const) {
    if (cards.has(card)) items.push(legendGlyph(markerGlyph(CARD_MARKER[card]), 'er-line', 'er-tone-base', CARD_LABEL[card]));
  }
  const cols = spec.entities.flatMap((x) => x.columns);
  const keys = new Set(cols.flatMap((c) => (c.key ? [c.key] : [])));
  for (const k of ['pk', 'fk', 'uk'] as const) {
    if (keys.has(k)) {
      items.push({
        html: `<svg viewBox="0 0 36 12"><rect class="er-key er-key-${k}" x="8" y="0.5" width="20" height="11" rx="2.5"/><text x="18" y="8.6" class="er-key-t er-key-t-${k}" text-anchor="middle">${KEY_LABEL[k]}</text></svg>`,
        label: KEY_NAME[k],
      });
    }
  }
  if (cols.some((c) => c.nullable)) items.push({ html: `<svg viewBox="0 0 36 12"><text x="18" y="10" class="er-type" text-anchor="middle">${word('tipo')}<tspan class="er-null">?</tspan></text></svg>`, label: 'Admite nulos' });
  const statuses = new Set([...spec.entities.map((x) => x.status), ...rels.map((x) => x.status)]);
  if (statuses.has('prop')) items.push(legendBox('n-prop', 'Elemento propuesto'));
  if (statuses.has('risk')) items.push(legendBox('n-risk', 'Riesgo'));
  return items;
}

export async function renderEr(spec: ErSpec, near?: Places): Promise<RenderedDiagram> {
  refuseWrong(spec, erIssues);
  const entities = new Map<string, ErEntity>();
  const measured = new Map<string, EntityMetrics>();
  const items: LayoutItem[] = spec.entities.map((e) => {
    entities.set(e.id, e);
    const m = erMetrics(e);
    measured.set(e.id, m);
    return { kind: 'leaf', id: e.id, width: m.width, height: m.height, turn: turnOf(e, m, m.chen ?? m) };
  });
  const relations = spec.relations;
  const edges = withLabelLooks(relationEdges(relations.map((rel) => ({ ...rel, start: cardMarker(rel.fromCard), end: cardMarker(rel.toCard) }))), spec);
  const inputs = edgeInputs(edges);
  const layout = holdShadows(await layoutRelations(items, inputs, spec.direction ?? 'right', spec, near), entities.values());
  const lined = tidied(placedLines(layout, spec.pieceLooks, 'er', spec.format !== undefined));

  let nodesSvg = '';
  for (const [id, e] of entities) {
    const b = layout.boxes.get(id);
    const m = measured.get(id);
    if (b && m) nodesSvg += nodeGroup(e, b, entityPaint(e, m), drawEntity(e, m, b));
  }

  const setBack = new Map<string, string>();
  /** The mark of one end; on a turned table, set back until the slanted side does not cover it. */
  const mark = (index: number, rel: ErRelation, atStart: boolean): EndMark | undefined => {
    const [id, card] = atStart ? [rel.from, rel.fromCard] : [rel.to, rel.toCard];
    const glyph = cardGlyph(card);
    if (!glyph || card === 'none') return undefined;
    const t = tone(rel.status);
    const own = markLook(rel);
    const body = turnedBody(lined, id);
    const shift = body ? markShift(lined.edges.get(`e${index}`)?.points ?? [], atStart, (glyph.h / 2) * own.scale, body) : 0;
    return { marker: CARD_MARKER[card], id: (ahead) => placedMark(setBack, markerId(card, t, own.suffix), glyph, ahead - shift, `er-tone-${t}`, own) };
  };
  const { lines, labels } = renderMarkedEdges(edges, lined, (i) => {
    const rel = relations[i];
    if (!rel) return { cls: 'er-line er-tone-base' };
    return { cls: relationClass(rel), start: mark(i, rel, true), end: mark(i, rel, false) };
  });

  const svg = svgDoc(layout.width, layout.height, markers(relations) + ownDefs(setBack) + lines + nodesSvg + labels, { x: layout.x, y: layout.y, kind: 'er', route: lined.route });
  return { svg, width: layout.width, height: layout.height, legend: spec.legend ? legendHtml(legend(spec)) : '', ...placesOf(layout) };
}
