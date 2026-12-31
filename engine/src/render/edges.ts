import { isArrowMotion } from '../model/kinds.js';
import { atEdge } from '../model/look/pieces.js';
import { FORMAT_FIVE } from '../model/look/rules.js';
import type { EdgeMarker, EdgePath, EdgeWeight } from '../specs/common.js';
import type { DiagramSpec, Edge, EdgeKind } from '../types.js';
import { bodyMark, bodyMarkSize, bodyOf } from './body-mark.js';
import { EDGE_CLASS, EDGE_LINE_H, EDGE_TEXT, dataBox, edgeLabel, esc, legendEdge, r, roundedPathData, type LegendItem, type Point } from '../svg.js';
import { measure, wrap } from '../text.js';
import { motionAttrs, opacityAttr, ownLayer } from './effects.js';
import type { Box, Layout, LayoutEdgeIn, Size } from './graph.js';
import { drawnMarkerId, markerDef, markerGlyph } from './markers.js';
import { openHead, openMarker } from './open-head.js';
import { aheadGlyph, headLength, shortenLine, underHead, wholeEnd, type HeadName } from './line-ends.js';
import { HEAD, KIND_COLOR, KIND_LINE, KIND_WIDTH, WEIGHT_WIDTH, edgeLook, headScale, isWide, paintHex, sideOver, weightPx } from './paint.js';
import type { RouteStyle } from './route.js';
import { touchesBody, turnIn, type Turn } from './turn.js';
import type { LineEnd } from './geometry.js';

const LABEL_MAX = 150;

/** The endpoint rows that a connection was written with, when its ends are inside a box. */
export interface RowEnds {
  fromRow?: string;
  toRow?: string;
}

export interface PreparedEdge extends Edge, RowEnds {
  id: string;
  lines: string[];
  /** The body that it carries, which has a mark under its text. */
  mark?: NonNullable<ReturnType<typeof bodyOf>>;
  /** The label as its look draws it, when it has one: all that its plate takes, and where its first line starts. */
  dressed?: Size & { left: number; base: number };
  /** The marks around its ends are seen whole: since `format 5`. */
  isWhole?: true;
  /** Hover text, shown as the SVG <title>. */
  hint?: string;
  /** Laid from its target to its origin: what moves along it goes the other way. */
  backwards?: boolean;
}

export function prepareEdges(edges: (Edge & RowEnds)[], formatLabel: (e: Edge) => string | undefined = (e) => e.label): PreparedEdge[] {
  return edges.map((e, i) => {
    const label = formatLabel(e);
    return { ...e, id: `e${i}`, lines: label ? wrap(label, LABEL_MAX, EDGE_TEXT) : [] };
  });
}

/** With the mark of the body that each one names. */
export const withMarks = (edges: readonly PreparedEdge[], { bodies, format = 1 }: Pick<DiagramSpec, 'bodies' | 'format'>): PreparedEdge[] =>
  edges.map((edge) => {
    const mark = bodyOf(edge.body, bodies);
    const e: PreparedEdge = format >= FORMAT_FIVE ? { ...edge, isWhole: true } : edge;
    return mark ? { ...e, mark } : e;
  });

/** What the plate of a label leaves around its letters, with its border: `dressLabel` in dress.ts draws it so. */
const PLATE = { side: 7.5, top: 4.5, bottom: 5.5 };

/** With the size of the labels that have a look of their own, so that nothing is put under their plates. */
export const withLabelLooks = (edges: readonly PreparedEdge[], { pieceLooks, pageLook }: Pick<DiagramSpec, 'pieceLooks' | 'pageLook'>): PreparedEdge[] =>
  edges.map((e) => {
    const { labelFill, labelStroke, labelSize: size = EDGE_TEXT.size, labelFont = pageLook?.font } = pieceLooks?.[atEdge(Number(e.id.slice(1)))] ?? {};
    const hasPlate = labelFill !== undefined || labelStroke !== undefined;
    if (e.lines.length === 0 || e.mark || (!hasPlate && size === EDGE_TEXT.size && labelFont === undefined)) return e;
    const letters = Math.max(...e.lines.map((l) => measure(l, { ...EDGE_TEXT, size, mono: labelFont === 'mono' }))) * (labelFont === 'hand' ? 1.14 : 1);
    const [side, top, bottom] = hasPlate ? [PLATE.side, PLATE.top, PLATE.bottom] : [2, 2, 2];
    return { ...e, dressed: { width: Math.ceil(letters + 2 * side), height: Math.ceil(size + top + bottom + (e.lines.length - 1) * EDGE_LINE_H), left: side, base: top + 0.8 * size } };
  });

/** The room around the text of a label: a wide line takes it of the gap that is counted from its middle. */
export const labelPad = (weight: EdgeWeight | undefined): number => Math.ceil(sideOver(weight));

/** What keeps the labels off a wide line: the ones of the others off its sides, and its own off its slanted parts too. */
export function labelClear(weight: EdgeWeight | undefined, route: RouteStyle | undefined): Pick<LayoutEdgeIn, 'clear' | 'side'> {
  const side = labelPad(weight);
  if (side === 0) return {};
  return { side, ...(route !== undefined && route !== 'ortho' ? { clear: true } : {}) };
}

/** Real letters are up to this much longer than `measure` says, which the gap of a usual line hides. */
export const TEXT_OVER = 1.05;

const textSize = ({ lines, weight }: PreparedEdge): Size => {
  const text = Math.max(0, ...lines.map((l) => measure(l, EDGE_TEXT)));
  return { width: Math.ceil(isWideLabel(weight) ? text * TEXT_OVER : text) + 4, height: lines.length * EDGE_LINE_H + 2 };
};
const isWideLabel = (weight: EdgeWeight | undefined): boolean => labelPad(weight) > 0;

export function labelSize(e: PreparedEdge): Size | undefined {
  if (e.lines.length === 0 && !e.mark) return undefined;
  const pad = 2 * labelPad(e.weight);
  if (e.dressed) return { width: e.dressed.width + pad, height: e.dressed.height + pad };
  const text = textSize(e);
  if (!e.mark) return { width: text.width + pad, height: text.height + pad };
  const mark = bodyMarkSize(e.mark.format);
  return { width: Math.max(e.lines.length > 0 ? text.width : 0, mark.width + 2) + pad, height: (e.lines.length > 0 ? text.height : 0) + mark.height + 2 + pad };
}

/** The text of a connection over the mark of what it carries. */
function drawLabel(e: PreparedEdge, box: Point & Size): string {
  const pad = labelPad(e.weight);
  if (e.dressed) return edgeLabel(r(box.x + pad + e.dressed.left), r(box.y + pad + e.dressed.base), e.lines, 'start');
  if (!e.mark) return edgeLabel(box.x + pad + 2, box.y + pad + 10, e.lines, 'start');
  const { width, height } = bodyMarkSize(e.mark.format);
  const whole = labelSize(e) ?? box;
  const aside = Math.max(0, (width + 2 - textSize(e).width) / 2);
  const words = e.lines.length > 0 ? edgeLabel(box.x + pad + 2 + aside, box.y + pad + 10, e.lines, 'start') : '';
  return words + bodyMark(e.mark, { x: box.x + whole.width / 2, y: box.y + whole.height - pad - 1 - height / 2 });
}

const rowData = ({ fromRow, toRow }: RowEnds): string => (fromRow === undefined ? '' : `data-from-row="${esc(fromRow)}" `) + (toRow === undefined ? '' : `data-to-row="${esc(toRow)}" `);

/** Endpoints and kind of an edge, so a viewer can follow its relation without the spec. */
export const edgeData = (e: PreparedEdge): string => `data-from="${esc(e.from)}" data-to="${esc(e.to)}" ${rowData(e)}data-kind="${esc(e.kind)}"${motionAttrs(e)}${e.backwards && isArrowMotion(e.motion) ? ' data-motion-way="back"' : ''}`;

/** Only the manual routing fields that are set. */
export function edgePath(e: EdgePath): EdgePath {
  return {
    ...(e.via && e.via.length > 0 ? { via: e.via } : {}),
    ...(e.exit ? { exit: e.exit } : {}),
    ...(e.enter ? { enter: e.enter } : {}),
    ...(e.exitAt !== undefined ? { exitAt: e.exitAt } : {}),
    ...(e.enterAt !== undefined ? { enterAt: e.enterAt } : {}),
    ...(e.labelAt !== undefined ? { labelAt: e.labelAt } : {}),
  };
}

/** What the leg of a loop is longer than the head at its end. */
const LOOP_SPARE = 4;

/** What a loop over its own box leaves free for a head bigger than the usual ones, which would fall on its label. */
function loopRoom(e: PreparedEdge): Pick<LayoutEdgeIn, 'loop'> {
  const { from, to, weight, headSize = 1 } = e;
  if (from !== to || (!isWide(weight) && headSize <= 1)) return {};
  const width = weightPx(weight ?? 'normal', WEIGHT_WIDTH);
  const longest = Math.max(0, ...Object.values(headsOf(e)).map((head) => (head === undefined ? 0 : headLength(head, weight, width, headSize))));
  return { loop: Math.ceil(longest) + LOOP_SPARE };
}

export function edgeInputs(edges: PreparedEdge[]): LayoutEdgeIn[] {
  return edges.map((e) => ({
    id: e.id,
    from: e.from,
    to: e.to,
    label: labelSize(e),
    ...labelClear(e.weight, e.route),
    ...loopRoom(e),
    ...(e.route && e.route !== 'ortho' ? { route: e.route } : {}),
    ...edgePath(e),
  }));
}

const markerColor = (e: Edge): string => paintHex(e.color) ?? KIND_COLOR[e.kind];

interface EndSpot {
  x: number;
  y: number;
  anchor: LineEnd;
}

/** The element an end reaches, when it is turned. */
interface TurnedBody {
  box: Box;
  turn: Turn;
}

export function turnedBody(layout: Layout, id: string): TurnedBody | undefined {
  const box = layout.boxes.get(id);
  const turn = turnIn(layout.route?.turns, id);
  return box && turn ? { box, turn } : undefined;
}

const END_STEP = 3;
const END_STEPS = 60;
const END_UP = 9;
const END_DOWN = 3;

/** A slanted body may lie under a text placed at its end: the text goes back along the line until it is clear. */
function clearOf({ box, turn }: TurnedBody, spot: EndSpot, content: string, back: Point): EndSpot {
  const width = measure(content, EDGE_TEXT);
  const covered = (i: number): boolean => {
    const left = spot.x + back.x * i * END_STEP - (spot.anchor === 'end' ? width : 0);
    return touchesBody({ x: left, y: spot.y + back.y * i * END_STEP - END_UP, width, height: END_UP + END_DOWN }, box, turn);
  };
  let i = 0;
  while (i < END_STEPS && covered(i)) i++;
  return { ...spot, x: spot.x + back.x * i * END_STEP, y: spot.y + back.y * i * END_STEP };
}

/** How far back along the line the tip of an end mark goes so that a slanted body does not cover its arms. */
export function markShift(points: readonly Point[], atStart: boolean, halfHeight: number, { box, turn }: TurnedBody): number {
  const tip = points[atStart ? 0 : points.length - 1];
  const next = points[atStart ? 1 : points.length - 2];
  const len = tip && next ? Math.hypot(next.x - tip.x, next.y - tip.y) : 0;
  if (!tip || !next || len === 0) return 0;
  const back = { x: (next.x - tip.x) / len, y: (next.y - tip.y) / len };
  const covered = (i: number): boolean =>
    [halfHeight, -halfHeight].some((side) => touchesBody({ x: tip.x + back.x * i - back.y * side, y: tip.y + back.y * i + back.x * side, width: 0, height: 0 }, box, turn));
  let i = 0;
  while (i < Math.min(len, END_STEPS) && covered(i)) i++;
  return i;
}

/** Text hugging the box edge at one end of a routed edge, offset sideways by `aside` so it clears the end glyph. */
export function endText(points: Point[], atStart: boolean, content: string, aside: number, cls: string, body?: TurnedBody): string {
  const p = atStart ? points[0] : points[points.length - 1];
  const q = atStart ? points[1] : points[points.length - 2];
  if (!p || !q) return '';
  const dx = Math.sign(q.x - p.x);
  const dy = Math.sign(q.y - p.y);
  const beside: EndSpot =
    dx === 0
      ? { x: atStart ? p.x + aside + 3 : p.x - aside - 3, y: dy > 0 ? p.y + 11 : p.y - 4, anchor: atStart ? 'start' : 'end' }
      : { x: p.x + dx * 4, y: atStart ? p.y - aside - 3 : p.y + aside + 10, anchor: dx > 0 ? 'start' : 'end' };
  const { x, y, anchor } = body ? clearOf(body, beside, content, { x: dx, y: dx === 0 ? dy : 0 }) : beside;
  return `<text x="${r(x)}" y="${r(y)}" class="${cls}"${anchor === 'start' ? '' : ' text-anchor="end"'}>${esc(content)}</text>`;
}

/** The heads of a line, by its own ends or by its kind. */
function headsOf(e: Edge): { start: HeadName | undefined; end: HeadName | undefined } {
  const head = HEAD[e.kind];
  const kind = head === 'none' ? undefined : (`kind-${head}` as const);
  return { start: e.start ?? (e.kind === 'both' ? kind : undefined), end: e.end ?? (e.kind === 'message' ? 'open' : kind) };
}

/** From format 5 the kinds with an open head say it as an end of their own, to have the one of `open-head.ts`. */
const ownOpen = (e: PreparedEdge): PreparedEdge => (e.isWhole && HEAD[e.kind] === 'open' && e.end === undefined ? { ...e, end: 'open' } : e);

/** What the biggest end of a connection with its own `headSize` takes at each side beyond one of the usual size. */
const HEAD_SIDE = 7;
const headOver = (e: Edge): number => (e.headSize === undefined ? 0 : Math.max(0, HEAD_SIDE * (headScale(e.weight, e.headSize) - 1)));

export const borderOf = (layout: Layout, id: string): number => layout.borders?.get(id) ?? 0;

export function renderEdges(edges: PreparedEdge[], layout: Layout): { lines: string; labels: string } {
  let lines = '';
  let labels = '';
  const markers = new Map<string, string>();
  for (const edge of edges) {
    const laid = layout.edges.get(edge.id);
    if (!laid) continue;
    const e = ownOpen(edge);
    const index = e.id.slice(1);
    const d = roundedPathData(laid.points);
    const heads = headsOf(e);
    const width = e.weight === undefined ? KIND_WIDTH[e.kind] : weightPx(e.weight, WEIGHT_WIDTH);
    const underOf = (head: HeadName | undefined): number => (e.isWhole && head === 'open' ? openHead(width, e.headSize).under : underHead(head, e.weight, e.headSize));
    const under = { start: underOf(heads.start), end: underOf(heads.end) };
    const drawnScale = headScale(e.weight, e.headSize);
    const room = (head: HeadName | undefined): number => (e.isWhole ? wholeEnd(head, drawnScale) : 0);
    const starts = e.start ?? (e.kind === 'message' ? 'circle' : undefined);
    const seen = shortenLine(laid.points, { back: borderOf(layout, e.from) + room(starts), under: under.start }, { back: borderOf(layout, e.to) + room(heads.end), under: under.end });
    const drawn = seen.points === laid.points ? d : roundedPathData(seen.points);
    const look = edgeLook(e, seen.end);
    const fade = opacityAttr(e.opacity);
    if (look.marker) markers.set(look.marker.id, look.marker.svg);
    const classes = [EDGE_CLASS[e.kind], look.cls];
    const swapMarkers = e.kind === 'message' || e.kind === 'association';
    if (!swapMarkers && e.start === undefined && e.end === undefined) {
      const cls = classes.filter(Boolean).join(' ');
      const line = laid.points.length < 2 ? '' : `<path class="${cls}"${look.style} d="${drawn}"${fade}/>`;
      const title = e.hint ? `<title>${esc(e.hint)}</title>` : '';
      lines += `<g class="oak-edge" data-index="${index}" ${edgeData(e)}>${title}${line}<path class="oak-hit" d="${d}"/></g>`;
    } else {
      if (e.line === undefined && KIND_LINE[e.kind]) classes.push(`el-${KIND_LINE[e.kind]}`);
      const styles: string[] = [];
      if (look.style) styles.push(look.style.replace(/^ style="|"$/g, ''));
      const color = markerColor(e);
      const scale = headScale(e.weight, e.headSize);
      const side = (which: LineEnd): EdgeMarker | undefined => {
        const explicit = which === 'start' ? e.start : e.end;
        if (swapMarkers) {
          if (explicit !== undefined) return explicit;
          return e.kind === 'message' ? (which === 'start' ? 'circle' : 'open') : 'none';
        }
        return explicit;
      };
      for (const which of ['start', 'end'] as const) {
        if (which === 'start' && !swapMarkers && e.start === undefined) continue;
        if (which === 'end' && !swapMarkers && e.end === undefined) continue;
        const marker = side(which);
        if (marker === undefined) continue;
        if (e.isWhole && marker === 'open') {
          const { id, svg } = openMarker('oak-ed', { width, headSize: e.headSize, color }, seen[which]);
          markers.set(id, svg);
          styles.push(`marker-${which}:url(#${id})`);
          continue;
        }
        const glyph = markerGlyph(marker);
        if (!glyph) {
          styles.push(`marker-${which}:none`);
          continue;
        }
        const id = typeof e.weight === 'number' || e.headSize ? drawnMarkerId('oak-ed', marker, color, scale, seen[which], e.headSize) : `oak-ed-${index}-${which}`;
        markers.set(id, markerDef(id, aheadGlyph(glyph, seen[which], scale), 'oak-mk-tone', `color:${color}`, scale, e.headSize));
        styles.push(`marker-${which === 'start' ? 'start' : 'end'}:url(#${id})`);
      }
      const cls = classes.filter(Boolean).join(' ');
      const style = styles.length > 0 ? ` style="${styles.join(';')}"` : '';
      const line = laid.points.length < 2 ? '' : `<path class="${cls}"${style} d="${drawn}"${fade}/>`;
      const title = e.hint ? `<title>${esc(e.hint)}</title>` : '';
      lines += `<g class="oak-edge" data-index="${index}" ${edgeData(e)}>${title}${line}<path class="oak-hit" d="${d}"/></g>`;
    }
    if (laid.label && (e.lines.length > 0 || e.mark)) {
      labels += `<g class="oak-elabel" data-index="${index}" ${dataBox(laid.label)}>${ownLayer(e.opacity, drawLabel(e, laid.label))}</g>`;
    }
    if (laid.points.length >= 2) {
      const endParts: string[] = [];
      const over = Math.max(sideOver(e.weight), headOver(e));
      const [from, to] = [turnedBody(layout, e.from), turnedBody(layout, e.to)];
      if (e.fromCard !== undefined) endParts.push(endText(laid.points, true, e.fromCard, 2 + over, 't-edge cls-mult', from));
      if (e.toCard !== undefined) endParts.push(endText(laid.points, false, e.toCard, 2 + over, 't-edge cls-mult', to));
      if (e.fromRole !== undefined) endParts.push(endText(laid.points, true, e.fromRole, -11 - over, 't-edge cls-role', from));
      if (e.toRole !== undefined) endParts.push(endText(laid.points, false, e.toRole, -11 - over, 't-edge cls-role', to));
      if (endParts.length > 0) labels += `<g class="oak-eend" data-index="${index}">${ownLayer(e.opacity, endParts.join(''))}</g>`;
    }
  }
  const defs = markers.size > 0 ? `<defs>${[...markers.values()].join('')}</defs>` : '';
  return { lines: defs + lines, labels };
}

export function edgeLegend(edges: Edge[]): LegendItem[] {
  const order: EdgeKind[] = ['flow', 'both', 'sync', 'async', 'ret', 'prop', 'risk', 'plain', 'message', 'association'];
  const used = new Set(edges.map((e) => e.kind));
  return order.filter((k) => used.has(k)).map(legendEdge);
}
