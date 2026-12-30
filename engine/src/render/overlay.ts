import { overlayIssues } from '../analysis/names/overlay.js';
import { refuseWrong } from '../analysis/names/refuse.js';
import { NOT_PIECES, allDocIds } from '../model/shapes.js';
import { BOXY_SHAPES, type EdgeMarker, type GeometryParams, type ShapeGeometry } from '../model/kinds.js';
import { catalogEntryOfShape, fallbackEntry, type CatalogEntry } from '../model/catalog.js';
import type { Comment, DiagramSpec, RenderedDiagram, Shape } from '../types.js';
import { angleIn, boxOf, dataBox, esc, r, reframe, roundedPathData, svgWithIconSymbols, text, viewBoxOf, type Frame } from '../svg.js';
import { rotatedCorners } from '../geometry-rotation.js';
import { boxesFromSvg } from './boxes.js';
import { labelClear, labelPad } from './edges.js';
import { effectsRoom, motionAttrs, opacityAttr, ownLayer, rotateAttr, withEffects } from './effects.js';
import { grown, type Box, type Point } from './geometry.js';
import { openHead, openMarker } from './open-head.js';
import { aheadGlyph, shortenLine, underHead } from './line-ends.js';
import { routeDrawing } from './corner-loops.js';
import { routeContext, routeEdges, type LaidEdge, type LayoutEdgeIn, type RouteContext, type RouteStyle } from './route.js';
import type { Turns } from './turn.js';
import { turnOf, turnsIn } from './turned.js';
import { lookAt, placedBox } from './place.js';
import { normalizeAngle } from '../geometry-rotation.js';
import type { PieceLooks } from '../specs/dress.js';
import { measure, wrap } from '../text.js';
import { SHAPE_WIDTH, headScale, isWide, weightPx } from './paint.js';
import { FORMAT_FIVE } from '../model/look/rules.js';
import { geometryParams } from './shape-geometry.js';
import { drawFittedLabel, type FittedLabel, type LabelBlock } from './text-fit.js';
import { SHAPE_TEXT, textLook, type TextLook } from './text-style.js';
import { definitionsIn } from '../model/look/definitions.js';
import { shapeKind } from '../model/shapes.js';
import { shapeIconId } from '../model/icons/index.js';
import { isOwnIcon } from '../model/icons/own.js';
import { drawnMarkerId, markerDef, markerGlyph } from './markers.js';
import { drawTableShape } from './table-shape.js';
import { arrowStroke, drawFittedShape, drawTextShape, lineParams, shapeLook, shapeTone } from './nodes/shape.js';
import { chartShapeSize, shapeMetrics, textShapeMetrics } from '../size/shape.js';
import { isObject, type JsonObject } from '../model/model.js';
import { drawChartShape } from './chart-shape.js';

const MARGIN = 16;
const ARROW_LABEL_W = 150;

interface ArrowLabel {
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
  lineH: number;
  /** What its box has around the text on each side. */
  pad: number;
}

interface Laid {
  box: Frame;
  lines: string[];
  fit?: FittedLabel;
  blocks?: LabelBlock[];
  entry?: CatalogEntry;
  geom?: ShapeGeometry;
  params?: GeometryParams;
  arrow?: {
    x: number;
    y: number;
    x2: number;
    y2: number;
    label?: ArrowLabel;
    start: EdgeMarker;
    end: EdgeMarker;
    dash?: 'dashed' | 'dotted';
    points: Point[];
    route?: RouteStyle;
  };
}

const look = (s: Shape): TextLook => textLook(s, SHAPE_TEXT.size);

function freeParams(entry: CatalogEntry, s: Shape): GeometryParams {
  const obj: Record<string, string | number | boolean | string[]> = {};
  if (s.radius !== undefined) obj.radius = s.radius;
  if (s.direction !== undefined) obj.direction = s.direction;
  if (s.start !== undefined) obj.start = s.start;
  if (s.end !== undefined) obj.end = s.end;
  if (s.header !== undefined) obj.header = s.header;
  if (s.listStyle !== undefined) obj.listStyle = s.listStyle;
  if (s.sides !== undefined) obj.sides = [...s.sides];
  return lineParams(geometryParams(entry, obj), s.line);
}

const endOf = (s: Shape): { x2: number; y2: number } => ({ x2: s.x2 ?? s.x, y2: s.y2 ?? s.y });

function arrowParams(s: Shape): { start: EdgeMarker; end: EdgeMarker; dash?: 'dashed' | 'dotted'; line: 'solid' | 'dashed' | 'dotted' } {
  const entry = catalogEntryOfShape(s);
  const entryStart = entry?.params?.start;
  const entryEnd = entry?.params?.end;
  const entryLine = entry?.params?.line;
  const start = s.start ?? (typeof entryStart === 'string' ? (entryStart as EdgeMarker) : 'none');
  const end = s.end ?? (typeof entryEnd === 'string' ? (entryEnd as EdgeMarker) : s.kind === 'arrow' ? 'arrow' : 'none');
  const line = s.line ?? (entryLine === 'dashed' || entryLine === 'dotted' ? entryLine : 'solid');
  return { start, end, line, ...(line === 'dashed' || line === 'dotted' ? { dash: line } : {}) };
}

function routedArrowLabelAt(points: Point[], width: number, height: number): { x: number; y: number } {
  const length = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);
  let a = points[0] as Point;
  let b = points[1] as Point;
  let share = 0.5;
  let left = points.slice(1).reduce((sum, p, i) => sum + length(points[i] as Point, p), 0) / 2;
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i] as Point;
    const end = points[i + 1] as Point;
    const len = length(start, end);
    if (len >= left && len > 0) {
      a = start;
      b = end;
      share = Math.min(0.75, Math.max(0.25, left / len));
      break;
    }
    left -= len;
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  let nx = len > 0 ? dy / len : 0;
  let ny = len > 0 ? -dx / len : -1;
  if (ny > 1e-6 || (Math.abs(ny) <= 1e-6 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  const reach = Math.abs(nx) * (width / 2 + 2) + Math.abs(ny) * (height / 2 + 2) + 8;
  const cx = a.x + dx * share + nx * reach;
  const cy = a.y + dy * share + ny * reach;
  return { x: cx - width / 2, y: cy - height / 2 };
}

function arrowPoints(s: Shape, x2: number, y2: number): Point[] {
  const start = { x: s.x, y: s.y };
  const end = { x: x2, y: y2 };
  if (s.route === undefined || s.route === 'straight' || (start.x === end.x && start.y === end.y)) return [start, end];
  const boxes = new Map<string, Box>([
    ['from', { x: start.x, y: start.y, width: 0, height: 0 }],
    ['to', { x: end.x, y: end.y, width: 0, height: 0 }],
  ]);
  const laid = routeEdges([{ id: 'arrow', from: 'from', to: 'to', route: s.route }], boxes, []);
  return laid.get('arrow')?.points ?? [start, end];
}

function arrowLabelAt(x: number, y: number, x2: number, y2: number, width: number, height: number): { x: number; y: number } {
  const dx = x2 - x;
  const dy = y2 - y;
  const len = Math.hypot(dx, dy);
  let nx = len > 0 ? dy / len : 0;
  let ny = len > 0 ? -dx / len : -1;
  if (ny > 1e-6 || (Math.abs(ny) <= 1e-6 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  const reach = Math.abs(nx) * (width / 2 + 2) + Math.abs(ny) * (height / 2 + 2) + 8;
  const cx = (x + x2) / 2 + nx * reach;
  const cy = (y + y2) / 2 + ny * reach;
  return { x: cx - width / 2, y: cy - height / 2 };
}

function arrowText(s: Shape): Omit<ArrowLabel, 'x' | 'y'> {
  const tl = look(s);
  const style = tl.measure(SHAPE_TEXT);
  const lines = s.text ? wrap(s.text, ARROW_LABEL_W, style) : [];
  const lineH = SHAPE_TEXT.size * tl.k * 1.25;
  const pad = labelPad(s.weight);
  return { lines, lineH, pad, width: Math.max(0, ...lines.map((l) => measure(l, style))) + 2 * pad, height: lines.length * lineH + 2 * pad };
}

/** `tie`: the route of an arrow tied to elements, which replaces the ends written in the shape. */
function layArrow(s: Shape, tie: LaidEdge | undefined): Laid {
  const own = endOf(s);
  const said = arrowText(s);
  const { lines, width, height } = said;
  const points = tie?.points ?? arrowPoints(s, own.x2, own.y2);
  const start = tie?.points[0] ?? { x: s.x, y: s.y };
  const end = tie?.points[tie.points.length - 1] ?? { x: own.x2, y: own.y2 };
  const { x: x2, y: y2 } = end;
  const xs = [start.x, x2, ...points.map((p) => p.x)];
  const ys = [start.y, y2, ...points.map((p) => p.y)];
  let label: ArrowLabel | undefined;
  if (lines.length > 0) {
    const at =
      tie?.label ??
      (s.route === 'ortho' || s.route === 'curved'
        ? routedArrowLabelAt(points, width, height)
        : arrowLabelAt(start.x, start.y, x2, y2, width, height));
    label = { ...said, x: at.x, y: at.y };
    xs.push(label.x - 2, label.x + label.width + 2);
    ys.push(label.y, label.y + label.height);
  }
  const x = Math.min(...xs) - 4;
  const y = Math.min(...ys) - 4;
  const box = { x, y, width: Math.max(...xs) + 4 - x, height: Math.max(...ys) + 4 - y };
  const ap = arrowParams(s);
  return {
    box,
    lines,
    arrow: {
      x: start.x,
      y: start.y,
      x2,
      y2,
      points,
      ...(s.route !== undefined ? { route: s.route } : {}),
      ...(label ? { label } : {}),
      start: ap.start,
      end: ap.end,
      ...(ap.dash ? { dash: ap.dash } : {}),
    },
  };
}

function layGeometry(s: Shape): Laid {
  const entry = catalogEntryOfShape(s) ?? fallbackEntry('free', shapeKind(s));
  const params = freeParams(entry, s);
  const { size, fit, blocks } = shapeMetrics(entry, s, params);
  return { box: { x: s.x, y: s.y, width: size.w, height: size.h }, lines: [...(fit.lines[0] ?? [])], fit, blocks, entry, geom: entry.geometry, params };
}

function layText(s: Shape): Laid {
  const { size, lines } = textShapeMetrics(s);
  return { box: { x: s.x, y: s.y, width: size.w, height: size.h }, lines };
}

function lay(s: Shape, tie?: LaidEdge): Laid {
  if (s.kind === 'arrow') return layArrow(s, tie);
  if (s.kind === 'text') return layText(s);
  if (s.kind === 'chart') {
    const { w, h } = chartShapeSize(s.width, s.height);
    return { box: { x: s.x, y: s.y, width: w, height: h }, lines: [] };
  }
  return layGeometry(s);
}

export function layShape(s: Shape): { box: Frame; lines: string[] } {
  const laid = lay(s);
  return { box: laid.box, lines: laid.lines };
}

const arrowCorners = (a: NonNullable<Laid['arrow']>): Point[] => (a.route === 'curved' || a.route === 'ortho' ? a.points : [{ x: a.x, y: a.y }, { x: a.x2, y: a.y2 }]);

function arrowBody(s: Shape, a: NonNullable<Laid['arrow']>, hasFormat: boolean, isFive: boolean): string {
  const tl = look(s);
  const scale = headScale(s.weight, s.headSize);
  const stroke = arrowStroke(s, a.dash, hasFormat);
  const width = (stroke.width === undefined ? '' : ` stroke-width="${stroke.width}"`) + (stroke.style.length > 0 ? ` style="${stroke.style.join(';')}"` : '');
  const dash = stroke.dash ? ` stroke-dasharray="${stroke.dash}"` : '';
  const px = weightPx(s.weight ?? 'normal', SHAPE_WIDTH);
  const underOf = (marker: EdgeMarker): number => (isFive && marker === 'open' ? openHead(px, s.headSize).under : underHead(marker, s.weight, s.headSize));
  const line = shortenLine(arrowCorners(a), { back: 0, under: underOf(a.start) }, { back: 0, under: underOf(a.end) });
  const defs = new Map<string, string>();
  // The arrows of a file with a `format` share their heads, out of their groups.
  const tone = hasFormat ? shapeTone(s.color) : 'var(--sh)';
  const color = `color:${tone}`;
  const marks: string[] = [];
  for (const which of ['start', 'end'] as const) {
    const marker = which === 'start' ? a.start : a.end;
    if (isFive && marker === 'open') {
      const { id, svg } = openMarker('shm', { width: px, headSize: s.headSize, color: tone, name: s.color ?? 'base' }, line[which]);
      defs.set(id, svg);
      marks.push(`marker-${which}="url(#${id})"`);
      continue;
    }
    const glyph = markerGlyph(marker);
    if (!glyph) continue;
    const id = drawnMarkerId('shm', marker, s.color, scale, line[which], s.headSize);
    defs.set(id, markerDef(id, aheadGlyph(glyph, line[which], scale), 'oak-mk-tone', color, scale, s.headSize));
    marks.push(`marker-${which}="${`url(#${id})`}"`);
  }
  let out = defs.size > 0 ? `<defs>${[...defs.values()].join('')}</defs>` : '';
  out += `<path class="sh-body" d="${roundedPathData(line.points, a.route === 'curved' ? undefined : 0)}" fill="none"${width} stroke-linejoin="round" stroke-linecap="round"${dash}${marks.length > 0 ? ` ${marks.join(' ')}` : ''}${opacityAttr(s.opacity)}/>`;
  if (a.label) {
    const label = a.label;
    const mx = label.x + label.width / 2;
    const box: Frame = { x: label.x - 2, y: label.y, width: label.width + 4, height: label.height };
    const attrs = tl.attr(SHAPE_TEXT.size);
    const lines = label.lines
      .map((line, i) => text(mx, label.y + label.pad + (i + 1) * label.lineH - label.lineH * 0.28, line, 'sh-t sh-halo', 'middle', false, attrs))
      .join('');
    out += `<g class="oak-arrow-label" ${dataBox(box)}>${ownLayer(s.opacity, lines)}</g>`;
  }
  return out;
}

/** All but a chart, which also has notices. */
function shapeBody(s: Shape, laid: Laid, datasets: DiagramSpec['datasets']): string {
  if (s.kind === 'text') return drawTextShape(s, laid.lines, laid.box);
  const fit = laid.fit;
  const geom = laid.geom;
  if (!fit || !geom) return '';
  const b = laid.box;
  const figure: Frame = { x: b.x + fit.figure.x, y: b.y + fit.figure.y, width: fit.figure.width, height: fit.figure.height };
  const tl = look(s);
  if (s.kind === 'table' || s.kind === 'list') {
    return drawTableShape(s, { x: b.x, y: b.y, width: b.width, height: b.height }, datasets);
  }
  if (s.kind === 'icon') {
    const id = s.icon ? shapeIconId(s.icon) : undefined;
    const use = id
      ? `<use href="#${id}" x="${r(figure.x)}" y="${r(figure.y)}" width="${r(figure.width)}" height="${r(figure.height)}"${isOwnIcon(s.icon) ? ' style="color:var(--sh)"' : ''}/>`
      : '';
    return use + drawFittedLabel(fit, laid.blocks ?? [], { x: b.x, y: b.y }, tl);
  }
  return drawFittedShape(s, { fit, blocks: laid.blocks ?? [], geom, params: laid.params ?? {} }, b);
}

const frameOf = (b: { x: number; y: number; w: number; h: number }): Frame => ({ x: b.x, y: b.y, width: b.w, height: b.h });

/** The path that a piece says beside its id, in the types whose pieces have one; its id in the others. */
function pathOf(svg: string, id: string): string {
  const at = svg.indexOf(` data-id="${esc(id)}"`);
  return (at < 0 ? undefined : / data-path="([^"]*)"/.exec(svg.slice(at, svg.indexOf('>', at)))?.[1]) ?? id;
}

/**
 * The routing of the arrows tied to elements (`from`, `to`), whatever the diagram type: a tied end goes to the side of
 * its element (a node, a zone, another shape), a loose one to its own point. An element that is gone leaves the end loose.
 */
function tiesOf(shapes: readonly Shape[], svg: string, looks: PieceLooks | undefined): RouteContext | undefined {
  const arrows = shapes.filter((s) => s.kind === 'arrow' && (s.from !== undefined || s.to !== undefined));
  if (arrows.length === 0) return undefined;
  const { nodes, groups } = boxesFromSvg(svg);
  const leaves = new Map<string, Box>(Object.entries(nodes).map(([id, b]) => [id, placedBox(lookAt(looks, id), frameOf(b))]));
  const turns: Turns = turnsIn(svg);
  /** A piece is drawn in its place and its look moves it after: an arrow goes to where it is seen. */
  const seen = (id: string, box: Box): Box => {
    const look = lookAt(looks, id) ?? lookAt(looks, pathOf(svg, id));
    if (look?.rotate !== undefined && !Object.hasOwn(turns, id)) turns[id] = { angle: normalizeAngle(look.rotate) };
    return placedBox(look, box);
  };
  const find = (id: string): Box | undefined => {
    const other = shapes.find((s) => s.id === id);
    if (other?.kind === 'arrow') return undefined;
    if (other) {
      const laid = lay(other);
      const turn = turnOf(other, laid.box, BOXY_SHAPES.has(other.kind) && other.kind !== 'icon' ? undefined : laid);
      if (turn) turns[id] = turn;
      return laid.box;
    }
    const b = [nodes, groups].find((boxes) => Object.hasOwn(boxes, id))?.[id];
    const box = b ? frameOf(b) : boxOf(svg, id);
    return box && looks ? seen(id, box) : box;
  };
  const end = (id: string | undefined, free: string, at: Point): string => {
    const box = id === undefined ? undefined : find(id);
    const key = box && id !== undefined ? id : free;
    leaves.set(key, box ?? { ...at, width: 0, height: 0 });
    return key;
  };
  const edges = arrows.flatMap((s): LayoutEdgeIn[] => {
    const { x2, y2 } = endOf(s);
    const from = end(s.from, `${s.id}:from`, { x: s.x, y: s.y });
    const to = end(s.to, `${s.id}:to`, { x: x2, y: y2 });
    const { lines, width, height } = arrowText(s);
    const route = s.route ?? 'straight';
    return from === to ? [] : [{ id: s.id, from, to, route, ...labelClear(s.weight, route), ...(s.exit ? { exit: s.exit } : {}), ...(s.enter ? { enter: s.enter } : {}), ...(lines.length > 0 ? { label: { width, height } } : {}) }];
  });
  /** On an outline that is not a box, only the middle of each side touches it. */
  const centered = shapes.filter((s) => !BOXY_SHAPES.has(s.kind) && leaves.has(s.id)).map((s) => s.id);
  return { ...routeContext(edges, leaves, [], new Set(centered), turns), ...(edges.some(({ route }) => route === 'ortho') ? { tidy: {} } : {}) };
}

/** What the widest head takes at each side of its line. */
const ARROW_HEAD_SIDE = 7;

/** The usual heads fit in the box of an arrow. */
const arrowRoom = (s: Shape): number => (isWide(s.weight) || (s.headSize ?? 1) > 1 ? ARROW_HEAD_SIDE * headScale(s.weight, s.headSize) : 0);

function drawShape(s: Shape, tie: LaidEdge | undefined, hasFormat: boolean, diagram: JsonObject): { svg: string; box: Frame; warnings: string[] } {
  const laid = lay(s, tie);
  const chart = s.kind === 'chart' ? drawChartShape(diagram, { ...s }, laid.box) : undefined;
  const { cls, style: vars } = shapeLook(s, laid.params);
  const style = vars ? ` style="${vars}"` : '';
  const group = s.group ? ` data-group="${esc(s.group)}"` : '';
  const a = laid.arrow;
  const tied = (s.from === undefined ? '' : ` data-from="${esc(s.from)}"`) + (s.to === undefined ? '' : ` data-to="${esc(s.to)}"`);
  const ends = a ? ` data-ends="${r(a.x)},${r(a.y)},${r(a.x2)},${r(a.y2)}"${tied}${motionAttrs(s)}` : '';
  return {
    svg: `<g class="${cls}" data-id="${esc(s.id)}" ${dataBox(laid.box)}${rotateAttr(s)} data-kind="${s.kind}"${group}${ends}${style}>${a ? arrowBody(s, a, hasFormat, Number(diagram.format) >= FORMAT_FIVE) : withEffects(s, laid.box, chart?.svg ?? shapeBody(s, laid, definitionsIn(diagram).datasets))}</g>`,
    warnings: chart?.warnings ?? [],
    box: effectsRoom(s, grown(laid.box, a ? arrowRoom(s) : isWide(s.weight) ? s.weight / 2 : 0)),
  };
}

const union = (a: Frame, b: Frame): Frame => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
};

/**
 * `<g class="oak-shapes">` with every shape, and the box that holds them all. `hasFormat`: they are of a file with `format`.
 * `diagram`: the one of the shapes, which has the datasets that its charts read.
 */
export function renderShapes(shapes: readonly Shape[], ties?: RouteContext, hasFormat = false, diagram: JsonObject = {}): { svg: string; bounds?: Frame; warnings?: string[] } {
  const routes = ties && routeDrawing(ties, null, hasFormat);
  const drawn = shapes.map((s) => drawShape(s, routes?.get(s.id), hasFormat, diagram));
  const warnings = drawn.flatMap((d) => d.warnings);
  const bounds = drawn.map((d) => d.box).reduce<Frame | undefined>((acc, b) => (acc ? union(acc, b) : b), undefined);
  return { svg: `<g class="oak-shapes">${drawn.map((d) => d.svg).join('')}</g>`, ...(bounds ? { bounds } : {}), ...(warnings.length > 0 ? { warnings } : {}) };
}

/** Every `id` the diagram itself declares (nodes, zones, lanes, tasks, participants…), not shapes or comments. */
export const diagramIds = (spec: DiagramSpec): Set<string> => allDocIds(spec, NOT_PIECES);

/** Reference checks the schema cannot do alone: shape ids apart from diagram ids, and `on` of each comment. */
export function checkOverlay(spec: DiagramSpec): void {
  refuseWrong(spec, overlayIssues);
}

/** Draws the shapes over the rendered diagram and grows its frame to hold them. Comments are never drawn. */
export function withOverlay(spec: DiagramSpec, out: RenderedDiagram): RenderedDiagram {
  const shapes = spec.shapes ?? [];
  const end = out.svg.lastIndexOf('</svg>');
  const frame = viewBoxOf(out.svg);
  if (shapes.length === 0 || end < 0 || !frame) return out;
  const ties = tiesOf(shapes, out.svg, spec.pieceLooks);
  const diagram: unknown = spec;
  const { svg, bounds, warnings } = renderShapes(shapes, ties, spec.format !== undefined, isObject(diagram) ? diagram : {});
  const noted = warnings ? { ...out, warnings: [...(out.warnings ?? []), ...warnings] } : out;
  const meta = ties ? `<metadata class="oak-arrows">${esc(JSON.stringify(ties))}</metadata>` : '';
  const body = svgWithIconSymbols(out.svg.slice(0, end) + svg + meta + out.svg.slice(end), svg);
  if (!bounds) return { ...noted, svg: body };
  const grown = union(frame, { x: bounds.x - MARGIN, y: bounds.y - MARGIN, width: bounds.width + 2 * MARGIN, height: bounds.height + 2 * MARGIN });
  return { ...noted, svg: reframe(body, grown), width: grown.width, height: grown.height };
}

export interface CommentAnchor {
  id: string;
  x: number;
  y: number;
  /** True when the position comes from the `on` element (its top-right corner) rather than the comment's own x, y. */
  attached: boolean;
  on?: string;
  resolved: boolean;
  comment: Comment;
}

/** Where each comment pin goes on the rendered drawing (same coordinate space as `positions` and shapes). */
export function commentAnchors(spec: DiagramSpec, rendered: RenderedDiagram): CommentAnchor[] {
  return (spec.comments ?? []).map((c) => {
    const box = c.on !== undefined ? boxOf(rendered.svg, c.on) : undefined;
    const at = box && c.on !== undefined ? rotatedCorners(box, angleIn(rendered.svg, c.on))[1] : { x: c.x, y: c.y };
    return { id: c.id, ...at, attached: box !== undefined, ...(c.on !== undefined ? { on: c.on } : {}), resolved: c.resolved, comment: c };
  });
}
