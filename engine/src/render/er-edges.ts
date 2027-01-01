import type { EdgeMarker, EdgeStyle as ConnectorStyle } from '../specs/common.js';
import type { ClassSpec, Direction, Edge, EdgePath, ErSpec } from '../types.js';
import { r, roundedPathData, type LegendItem } from '../svg.js';
import { cornerRoom, withCornerLoops } from './corner-loops.js';
import { boxAround } from './geometry.js';
import { borderOf, edgeData, edgePath, prepareEdges, renderEdges, type PreparedEdge } from './edges.js';
import { opacityAttr } from './effects.js';
import { bounds, layoutGraph, leavesOf, type Layout, type LayoutEdgeIn, type LayoutItem, type Places } from './graph.js';
import { markerDef, sizeMark, type Glyph } from './markers.js';
import { aheadGlyph, shortenLine, underHead } from './line-ends.js';
import { edgeLook, headScale, idNumber, paintHex } from './paint.js';

export type { Glyph } from './markers.js';
export { markerDef };

/** The mark at one end of a relation. */
export interface EndMark {
  marker: EdgeMarker;
  /** Id of its marker, drawn `ahead` pixels after the end of the line. */
  id: (ahead: number) => string;
}

export interface EdgeStyle {
  cls: string;
  start?: EndMark;
  end?: EndMark;
}

/** The id of a marker of a relation, keeping in `own` the definition of one that does not sit at the end of its line. */
export function placedMark(own: Map<string, string>, id: string, glyph: Glyph, ahead: number, cls: string, { style, scale, headSize }: MarkLook): string {
  if (ahead === 0) return id;
  const moved = `${id}-${ahead < 0 ? idNumber(-ahead) : `u${idNumber(ahead)}`}`;
  own.set(moved, markerDef(moved, aheadGlyph(glyph, ahead, scale), cls, style, scale, headSize));
  return moved;
}

export const ownDefs = (own: ReadonlyMap<string, string>): string => (own.size > 0 ? `<defs>${[...own.values()].join('')}</defs>` : '');

/** What a relation takes of the look of a connection. */
type RelationStyle = Pick<ConnectorStyle, 'route' | 'color' | 'weight' | 'opacity' | 'headSize' | 'motion' | 'speed' | 'travel'>;

/** The end marks of a relation with its own colour or width: they need markers apart from the shared ones. */
export interface MarkLook {
  /** Added to the id of each marker; '' for the shared ones. */
  suffix: string;
  style: string | undefined;
  scale: number;
  headSize: number;
}

export function markLook({ color, weight, headSize = 1 }: RelationStyle): MarkLook {
  const hex = paintHex(color);
  const scale = headScale(weight, headSize);
  const suffix = (hex ? `-${hex.slice(1)}` : '') + (scale === 1 ? '' : `-${idNumber(scale)}`) + sizeMark(headSize);
  return { suffix, style: hex && `color:${hex}`, scale, headSize };
}

export function relationEdges(list: (EdgePath & RelationStyle & Pick<Edge, 'start' | 'end'> & { from: string; to: string; label?: string; backwards?: boolean })[]): PreparedEdge[] {
  const edges: Edge[] = list.map((e) => ({
    from: e.from,
    to: e.to,
    label: e.label,
    kind: 'plain',
    ...edgePath(e),
    ...(e.start !== undefined ? { start: e.start } : {}),
    ...(e.end !== undefined ? { end: e.end } : {}),
    ...(e.route !== undefined ? { route: e.route } : {}),
    ...(e.motion !== undefined ? { motion: e.motion } : {}),
    ...(e.speed !== undefined ? { speed: e.speed } : {}),
    ...(e.travel !== undefined ? { travel: e.travel } : {}),
    ...(e.color !== undefined ? { color: e.color } : {}),
    ...(e.weight !== undefined ? { weight: e.weight } : {}),
    ...(e.opacity !== undefined ? { opacity: e.opacity } : {}),
    ...(e.headSize !== undefined ? { headSize: e.headSize } : {}),
  }));
  return prepareEdges(edges).map((e, i) => (list[i]?.backwards ? { ...e, backwards: true } : e));
}

/** The layout draws self-loops tight against the box, leaving no room for end glyphs. */
function withRoomySelfLoops(layout: Layout, hasFormat: boolean): Layout {
  const loops = new Set(layout.route?.edges.flatMap((e) => (e.from === e.to ? [e.id] : [])));
  if (!layout.route || loops.size === 0) return layout;
  const edges = withCornerLoops(layout.route, layout.edges, hasFormat);
  const extents = [...edges.values()].flatMap(({ id, points, label }) => [...(loops.has(id) ? [boxAround(points)] : []), ...(label && (hasFormat || loops.has(id)) ? [label] : [])]);
  return { ...layout, ...bounds([layout, bounds(extents)], 0), edges };
}

/** The layout of a drawing of er or class, with its loops. */
export async function layoutRelations(items: LayoutItem[], edges: LayoutEdgeIn[], direction: Direction, { format, aspect, positions }: Pick<ErSpec | ClassSpec, 'format' | 'aspect' | 'positions'>, near?: Places): Promise<Layout> {
  const hasFormat = format !== undefined;
  return withRoomySelfLoops(await layoutGraph(items, edges, direction, aspect, positions, hasFormat ? cornerRoom(items.flatMap(leavesOf), edges) : undefined, false, near), hasFormat);
}

export function renderMarkedEdges(edges: PreparedEdge[], layout: Layout, style: (index: number) => EdgeStyle): { lines: string; labels: string } {
  let lines = '';
  for (const e of edges) {
    const laid = layout.edges.get(e.id);
    if (!laid || laid.points.length < 2) continue;
    const index = Number(e.id.slice(1));
    const s = style(index);
    const radius = e.route === 'ortho' ? 0 : undefined;
    const d = roundedPathData(laid.points, radius);
    const seen = shortenLine(
      laid.points,
      { back: borderOf(layout, e.from), under: underHead(s.start?.marker, e.weight, e.headSize) },
      { back: borderOf(layout, e.to), under: underHead(s.end?.marker, e.weight, e.headSize) },
    );
    const marks = (s.start ? ` marker-start="url(#${s.start.id(seen.start)})"` : '') + (s.end ? ` marker-end="url(#${s.end.id(seen.end)})"` : '');
    const look = edgeLook(e);
    lines += `<g class="oak-edge" data-index="${index}" ${edgeData(e)}><path class="${[s.cls, look.cls].filter(Boolean).join(' ')}"${look.style} d="${roundedPathData(seen.points, radius)}"${marks}${opacityAttr(e.opacity)}/><path class="oak-hit" d="${d}"/></g>`;
  }
  return { lines, labels: renderEdges(edges, layout).labels };
}

export { endText } from './edges.js';

/** Legend swatch: a line with the glyph at its right end (or left end for `atStart`). */
export function legendGlyph(glyph: Glyph | undefined, lineCls: string, tone: string, label: string, atStart = false): LegendItem {
  let g = '';
  if (glyph) {
    const s = Math.round(Math.min(1, 11 / glyph.h) * 100) / 100;
    const ty = r(6 - (glyph.h * s) / 2);
    g = atStart
      ? `<g transform="translate(${r(1 + glyph.w * s)} ${ty}) scale(${-s} ${s})">${glyph.body}</g>`
      : `<g transform="translate(${r(35 - glyph.w * s)} ${ty}) scale(${s})">${glyph.body}</g>`;
  }
  return { html: `<svg viewBox="0 0 36 12" class="${tone}"><path class="${lineCls}" d="M1 6H35"/>${g}</svg>`, label };
}
