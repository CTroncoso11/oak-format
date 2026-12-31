import type { EdgeKind } from './types.js';
import { iconSymbols, resolveIcon } from './icons.js';
import { fillsTile } from './model/icons/names.js';
import { withSymbols } from './model/icons/symbols.js';
import { mapAttributes, mapTags, tags } from './motion/markup.js';
import { measure } from './text.js';
import { CORNER, r, roundedPathData, type Point } from './render/geometry.js';
import { word } from './words.js';
import { esc, text, tileClass, type Anchor, type IconPen } from './render/pen.js';
import type { RouteContext } from './render/route.js';

export { CORNER, r, roundedPathData, type Point };
export { dataBox, esc, statusTag, text, type Anchor } from './render/pen.js';

export function icon(name: string, x: number, y: number, size: number, cls = 'ic', brandColor = false): string {
  const res = resolveIcon(name);
  if (!res) return '';
  const logo = brandColor && res.kind === 'brand' ? res.logo : undefined;
  const style = brandColor && res.kind === 'brand' && !logo ? ` style="color:${res.hex}"` : '';
  return `<use href="#${logo ?? res.id}" x="${r(x)}" y="${r(y)}" width="${size}" height="${size}" class="${cls}"${style}/>`;
}

/** The tile behind an icon; one that does not exist has no logo. */
export const iconTileClass = (name: string, brandColor: boolean, fallback: string): string => (resolveIcon(name) ? tileClass(name, brandColor, fallback) : fallback);

export const ICONS: IconPen = { draw: icon, tile: iconTileClass, whole: (name) => fillsTile(resolveIcon(name)?.kind) };

export const EDGE_CLASS: Record<EdgeKind, string> = {
  flow: 'e-flow',
  both: 'e-both',
  ret: 'e-ret',
  prop: 'e-prop',
  risk: 'e-risk',
  sync: 'e-sync',
  async: 'e-async',
  plain: 'e-plain',
  message: 'e-message',
  association: 'e-association',
};

export const EDGE_LABEL: Record<EdgeKind, string> = {
  flow: 'Flujo de datos',
  both: 'Ida y vuelta',
  ret: 'Dependencia / retorno',
  prop: 'Propuesta',
  risk: 'Riesgo',
  sync: 'Llamada síncrona',
  async: 'Mensaje asíncrono',
  plain: 'Asociación',
  message: 'Flujo de mensaje',
  association: 'Asociación',
};

export function path(points: Point[], cls: string, radius = CORNER): string {
  if (points.length < 2) return '';
  return `<path class="${cls}" d="${roundedPathData(points, radius)}"/>`;
}

export const EDGE_TEXT = { size: 9.5 } as const;
export const EDGE_LINE_H = 12;

export function edgeLabel(x: number, y: number, lines: string[], anchor: Anchor = 'middle', withBg = false): string {
  const tx = lines.map((l, i) => text(x, y + i * EDGE_LINE_H, l, 't-edge', anchor)).join('');
  if (!withBg) return tx;
  const w = Math.max(...lines.map((l) => measure(l, EDGE_TEXT)));
  const h = lines.length * EDGE_LINE_H;
  const left = anchor === 'middle' ? x - w / 2 : anchor === 'start' ? x : x - w;
  return `<rect class="edge-bg" x="${r(left - 3)}" y="${r(y - 10)}" width="${r(w + 6)}" height="${r(h + 3)}" rx="2"/>${tx}`;
}

export function box3d(x: number, y: number, w: number, h: number, cls: string, depth = 8): string {
  const top = `<path class="n-soft" d="M${r(x)} ${r(y)}L${r(x + depth)} ${r(y - depth)}H${r(x + w + depth)}L${r(x + w)} ${r(y)}Z"/>`;
  const side = `<path class="n-soft" d="M${r(x + w)} ${r(y)}L${r(x + w + depth)} ${r(y - depth)}V${r(y + h - depth)}L${r(x + w)} ${r(y + h)}Z"/>`;
  return `${top}${side}<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"/>`;
}

export interface LegendItem {
  html: string;
  label: string;
}

export function legendEdge(kind: EdgeKind): LegendItem {
  const d = kind === 'both' ? 'M5 6H31' : 'M1 6H31';
  return { html: `<svg viewBox="0 0 36 12"><path class="${EDGE_CLASS[kind]}" d="${d}"/></svg>`, label: EDGE_LABEL[kind] };
}

export function legendBox(cls: string, label: string): LegendItem {
  return { html: `<svg viewBox="0 0 36 12"><rect class="${cls}" x="2" y="1" width="30" height="10"/></svg>`, label };
}

export function legendHtml(items: LegendItem[]): string {
  if (items.length === 0) return '';
  return `<div class="legend">${items.map((i) => `<span>${i.html} ${esc(word(i.label))}</span>`).join('')}</div>`;
}

export function svgDoc(width: number, height: number, body: string, opts: { x?: number; y?: number; kind?: string; route?: RouteContext } = {}): string {
  const brands = iconSymbols(body);
  const defs = brands ? `<defs>${brands}</defs>` : '';
  const kind = opts.kind ? ` data-oak="${opts.kind}"` : '';
  const route = opts.route ? `<metadata class="oak-route">${esc(JSON.stringify(opts.route))}</metadata>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg"${kind} viewBox="${r(opts.x ?? 0)} ${r(opts.y ?? 0)} ${r(width)} ${r(height)}" width="${r(width)}" height="${r(height)}" preserveAspectRatio="xMidYMid meet">${route}${defs}${body}</svg>`;
}

/** Adds the symbol definitions of icons referenced by `body` to an already rendered SVG, skipping existing ids. */
export function svgWithIconSymbols(svg: string, body: string): string {
  return withSymbols(svg, iconSymbols(body));
}

/**
 * The drawing with the number of its page in its ids and in what refers to them. For a document with several drawings: of two
 * equal ids a browser takes the first one, and it paints nothing with a gradient or a shadow of a page that is not shown.
 */
export function withPageIds(svg: string, page: number): string {
  const ids = new Set([...tags(svg)].flatMap(({ attrs }) => attrs.get('id') ?? []));
  const paged = (id: string): string => (ids.has(id) ? `${id}-p${page}` : id);
  const inPaint = (text: string): string => text.replace(/url\(#([^)]+)\)/g, (_all, id: string) => `url(#${paged(id)})`);
  const written = (name: string, value: string): string => (name === 'id' ? paged(value) : /(?:^|:)href$/.test(name) && value.startsWith('#') ? `#${paged(value.slice(1))}` : name.startsWith('data-') ? value : inPaint(value));
  return mapTags(svg, { tag: (open) => mapAttributes(open, written), style: inPaint });
}

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

const NUM = '(-?[\\d.]+(?:e-?\\d+)?)';

/** The viewBox of the root `<svg>`. */
export function viewBoxOf(svg: string): Frame | undefined {
  const m = new RegExp(`^<svg\\b[^>]*\\sviewBox="${NUM} ${NUM} ${NUM} ${NUM}"`).exec(svg);
  if (!m) return undefined;
  return { x: Number(m[1]), y: Number(m[2]), width: Number(m[3]), height: Number(m[4]) };
}

/** A rectangle that fills the frame of the drawing: a layer of its `style page`. */
export const pageRect = (f: Frame, fill: string): string => `<rect class="oak-page-fill" x="${r(f.x)}" y="${r(f.y)}" width="${r(f.width)}" height="${r(f.height)}" fill="${fill}"/>`;

export const grown = ({ x, y, width, height }: Frame, across: number, down = across): Frame => ({ x: x - across, y: y - down, width: width + across * 2, height: height + down * 2 });
/** The room of a layer of the background that goes `way`: that much bigger, so its edge is never seen. */
export const roomFor = (f: Frame, way: readonly [across: number, down: number] = [0, 0]): Frame => grown(f, Math.abs(way[0]), Math.abs(way[1]));

/** The background of a page grows with the frame, so a text or a move that needs more room stays over it. */
const growPage = (svg: string, f: Frame): string =>
  svg.replace(/<rect class="oak-page-fill" x="[^"]*" y="[^"]*" width="[^"]*" height="[^"]*" fill="([^"]*)"( data-layer="\w+" style="--back-x:([-\d.]+)px;--back-y:([-\d.]+)px)?/g, (_rect, fill: string, goes = '', across = 0, down = 0) => pageRect(roomFor(f, [Number(across), Number(down)]), fill).slice(0, -2) + String(goes));

/** Rewrites the viewBox, width and height of the root `<svg>` (1 user unit = 1 px). */
export function reframe(svg: string, f: Frame): string {
  return growPage(svg, f).replace(/^<svg\b[^>]*>/, (open) =>
    open
      .replace(/\sviewBox="[^"]*"/, ` viewBox="${r(f.x)} ${r(f.y)} ${r(f.width)} ${r(f.height)}"`)
      .replace(/\swidth="[^"]*"/, ` width="${r(f.width)}"`)
      .replace(/\sheight="[^"]*"/, ` height="${r(f.height)}"`),
  );
}

function boxMarks(svg: string, id: string): RegExpExecArray | null {
  const safe = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\sdata-id="${safe}"[^>]*?\\sdata-x="${NUM}" data-y="${NUM}" data-w="${NUM}" data-h="${NUM}"(?: data-rotate="${NUM}")?`).exec(svg);
}

/** The `data-box` of the element whose `data-id` is `id`, as written by `dataBox`. */
export function boxOf(svg: string, id: string): Frame | undefined {
  const m = boxMarks(svg, id);
  if (!m) return undefined;
  return { x: Number(m[1]), y: Number(m[2]), width: Number(m[3]), height: Number(m[4]) };
}

/** The turn in degrees of that element, 0 when it has none. */
export const angleIn = (svg: string, id: string): number => Number(boxMarks(svg, id)?.[5] ?? 0);
