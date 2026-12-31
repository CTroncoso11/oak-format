import { HEX_COLOR, PALETTE, cssColor, isPaletteName, longHex } from '../specs/color.js';
import type { EdgeKind, EdgeLine, EdgeStyle, EdgeWeight, EdgeWeightName, NodePaint, Paint } from '../specs/common.js';
import { flowShift, ownDash } from './dash.js';
import { r } from './geometry.js';
import { fillInk, gradientInk, gradientOf, startOver } from './gradient.js';
import { idColor, idNumber } from './ids.js';

/** The two parts of a shape that take a colour. */
export type Inked = 'fill' | 'stroke';

export { PALETTE, isDark, isPaletteName, tint } from '../specs/color.js';

/** `#rrggbb` (lower case) of a palette name or a free colour, or `#rrggbbaa` of one with transparency; undefined for anything else, so it never reaches the SVG unchecked. */
export function paintHex(p: Paint | string | undefined): string | undefined {
  if (p === undefined) return undefined;
  if (isPaletteName(p)) return PALETTE[p];
  return HEX_COLOR.test(p) ? longHex(p.toLowerCase()) : undefined;
}

/* ---------- Widths ---------- */

export const WEIGHT_WIDTH: Record<EdgeWeightName, number> = { thin: 1, normal: 1.4, thick: 2.4 };
/** Pixels of the widths by name on the line of a free shape. */
export const SHAPE_WIDTH: Record<EdgeWeightName, number> = { thin: 1, normal: 1.5, thick: 2.5 };
/** Pixels of the widths by name on the border of a box. */
export const BORDER_WIDTH: Record<EdgeWeightName, number> = { ...WEIGHT_WIDTH, normal: 1.25 };
/** Pixels of a width, with the ones its names have on that kind of line. */
export const weightPx = (weight: EdgeWeight, named: Record<EdgeWeightName, number>): number => (typeof weight === 'number' ? weight : named[weight]);

/** A width by number from the widest name on: the dashes made for thin lines close up on it. */
export const isWide = (weight: EdgeWeight | undefined): weight is number => typeof weight === 'number' && weight >= WEIGHT_WIDTH.thick;

/** Dashes with round ends that leave room between them on a line this wide. */
export const wideDash = (line: EdgeLine | undefined, width: number): string => `${line === 'dotted' ? 0.1 : r(Math.max(6, 1.5 * width))} ${r(2 * width)}`;

/** What each side of a wide line takes beyond one of the usual width. */
export const sideOver = (weight: EdgeWeight | undefined): number => (isWide(weight) ? (weight - WEIGHT_WIDTH.normal) / 2 : 0);

const HEAD_WIDTH = WEIGHT_WIDTH.normal;
const thousandths = (n: number): number => Math.round(n * 1000) / 1000;
/** How much a head measured in pixels grows with a width by number, times its `headSize`; the names keep its size. */
export const headScale = (weight: EdgeWeight | undefined, headSize = 1): number => thousandths((typeof weight === 'number' ? thousandths(Math.sqrt(weight / HEAD_WIDTH)) : 1) * headSize);

export { idNumber } from './ids.js';

/* ---------- Node bodies ---------- */

export interface NodeLook {
  /** Extra attributes of the node's `<g>`: the colours and the border as CSS variables, and the text tone that reads on the fill. */
  attrs: string;
  /** The `<defs>` of its gradient, to go with the drawing in the same group, or ''. */
  defs: string;
  /** Adds the classes that read those variables to a body class (`act` → `act oak-bf oak-bs`); `parts` limits them, and the border goes with the stroke. */
  body: (cls: string, parts?: Inked) => string;
}

export const BORDER_DASH: Record<EdgeLine, string> = { solid: 'none', dashed: '6 4', dotted: '0.1 3.6' };

/** The variables of the dash of a border. A wide one has them without a `line` too: its status or its figure may dash it. */
function borderDash({ line, weight, dash }: NodePaint): string | undefined {
  if (dash) {
    const { array, cap } = ownDash(dash, weightPx(weight ?? 'normal', BORDER_WIDTH));
    return `--nd:${array}${cap === 'butt' ? ';--nc:butt' : ''}`;
  }
  const usual = line !== 'solid' && isWide(weight) ? wideDash(line, weight) : line && BORDER_DASH[line];
  return usual && `--nd:${usual}`;
}

/** `ink: false` leaves the text tone alone, for boxes whose fill covers only a header band. `usual`: the fill of the body in the theme, where a gradient without `fill` starts. */
export function nodeLook(n: NodePaint, opts: { ink?: boolean; usual?: string } = {}): NodeLook {
  const own = paintHex(n.fill);
  const to = paintHex(n.fillTo);
  const from = own ?? opts.usual ?? 'var(--surface)';
  const tone = opts.ink === false ? undefined : to ? gradientInk(from, to) : own && fillInk(own);
  const gradient = to && gradientOf(startOver(from, tone || undefined), to, n.fillAngle);
  const fill = gradient ? `url(#${gradient.id})` : own && cssColor(own);
  const stroke = paintHex(n.stroke);
  const width = n.weight === undefined ? undefined : weightPx(n.weight, BORDER_WIDTH);
  const dash = borderDash(n);
  const vars = [fill && `--nf:${fill}`, stroke && `--ns:${cssColor(stroke)}`, width && `--nw:${width}`, dash].filter(Boolean).join(';');
  const border = [stroke && 'oak-bs', width && 'oak-bw', isWide(n.weight) && 'oak-wide', (n.line || n.dash) && 'oak-bd'];
  return {
    attrs: vars ? ` style="${vars}"${tone ? ` data-ink="${tone}"` : ''}` : '',
    defs: gradient ? `<defs>${gradient.def}</defs>` : '',
    body: (cls, parts) => [cls, parts !== 'stroke' && fill && 'oak-bf', ...(parts === 'fill' ? [] : border)].filter(Boolean).join(' '),
  };
}

/* ---------- Connectors ---------- */

type Head = 'solid' | 'open' | 'none';

/** The head each kind of connection has when its ends do not say another. */
export const HEAD: Record<EdgeKind, Head> = {
  flow: 'solid',
  both: 'solid',
  sync: 'solid',
  prop: 'solid',
  risk: 'solid',
  async: 'open',
  ret: 'open',
  plain: 'none',
  message: 'none',
  association: 'none',
};
const KIND_HEX: Record<EdgeKind, string> = {
  flow: '#c33c00',
  both: '#c33c00',
  sync: '#c33c00',
  async: '#c33c00',
  ret: '#655f59',
  prop: '#886b00',
  risk: '#b5123e',
  plain: '#968a7d',
  message: '#c33c00',
  association: '#968a7d',
};
/** The colour of the line of each kind, in every theme. */
export const KIND_COLOR: Record<EdgeKind, string> = {
  flow: 'var(--accent)',
  both: 'var(--accent)',
  sync: 'var(--accent)',
  async: 'var(--accent)',
  message: 'var(--accent)',
  ret: 'var(--muted)',
  prop: 'var(--prop)',
  risk: 'var(--risk)',
  plain: 'var(--steel)',
  association: 'var(--steel)',
};
/** The line of the kinds that have none in their class. */
export const KIND_LINE: Partial<Record<EdgeKind, EdgeLine>> = { message: 'dashed', association: 'dotted' };
export const KIND_WIDTH: Record<EdgeKind, number> = {
  flow: 1.4,
  both: 1.4,
  sync: 1.4,
  async: 1.4,
  prop: 1.4,
  risk: 1.4,
  ret: 1.2,
  plain: 1.2,
  message: 1.4,
  association: 1.2,
};
const HEAD_SIZE: Record<Exclude<Head, 'none'>, number> = { solid: 7, open: 8 };
/** The outline of a head in the units of its drawing. It grows less than the head, so a big one does not look heavier than its line. */
export const headOutline = (usual: number, headSize: number): number => thousandths(usual / Math.sqrt(headSize));
/** Pixels from the end of a head of `kind` to its tip, on a line this wide. */
export const kindHeadPx = (head: Exclude<Head, 'none'>, width: number, headSize = 1): number => HEAD_SIZE[head] * headSize * Math.sqrt(HEAD_WIDTH * width);

export interface EdgeLook {
  /** Classes added after the kind class (`el-dashed ew-thick ec em`). */
  cls: string;
  /** ` style="…"` with the colour, the marker and a width by number, or ''. */
  style: string;
  /** A `<marker>` this edge needs, keyed by its id. */
  marker?: { id: string; svg: string };
}

/** `color`: `#rrggbb` or a variable of the theme. `ahead`: pixels between the end of the line and the tip of the head. */
function marker(head: Exclude<Head, 'none'>, color: string, width: number, ahead: number, headSize: number): { id: string; svg: string } {
  const size = Math.round(HEAD_SIZE[head] * Math.sqrt(HEAD_WIDTH / width) * headSize * 10) / 10;
  const id = `oak-m-${head}-${idColor(color)}-${idNumber(size)}${ahead === 0 ? '' : `-${idNumber(ahead)}`}${headSize === 1 ? '' : `-h${idNumber(headSize)}`}`;
  const refX = ahead === 0 ? 9 : r(10 - (ahead * 10) / (size * width));
  const themed = color.startsWith('var(');
  const paint = themed ? 'currentColor' : color;
  const shape =
    head === 'solid'
      ? `<path d="M0 1L10 5L0 9L2.4 5z" fill="${paint}" stroke="${paint}" stroke-width=".6" stroke-linejoin="round"/>`
      : `<path d="M1 1L9 5L1 9" fill="none" stroke="${paint}" stroke-width="${headOutline(1.4, headSize)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return { id, svg: `<marker id="${id}"${themed ? ` style="color:${color}"` : ''} viewBox="0 0 10 10" refX="${refX}" refY="5" markerWidth="${size}" markerHeight="${size}" orient="auto-start-reverse">${shape}</marker>` };
}

/** Line, weight and colour of a connector on top of its kind. The route is the router's business. */
export function edgeLook(e: EdgeStyle & { kind: EdgeKind }, ahead = 0): EdgeLook {
  const hex = paintHex(e.color);
  const width = e.weight ? weightPx(e.weight, WEIGHT_WIDTH) : KIND_WIDTH[e.kind];
  const dash = e.dash && ownDash(e.dash, width);
  // Whoever draws the line by steps looks for `el-dashed` to know that it is not whole.
  const cls = [dash ? 'el-dashed el-own' : e.line && `el-${e.line}`, typeof e.weight === 'string' && `ew-${e.weight}`, isWide(e.weight) && 'ew-wide', hex && 'ec'];
  const head = HEAD[e.kind];
  const vars = hex ? [`--ec:${hex}`] : [];
  let found: EdgeLook['marker'];
  const themed = typeof e.weight === 'number' || e.headSize !== undefined || dash !== undefined;
  if (head !== 'none' && (hex || e.weight || themed)) {
    found = marker(head, hex ?? (themed ? KIND_COLOR : KIND_HEX)[e.kind], width, ahead, e.headSize ?? 1);
    cls.push('em');
    vars.push(`--em:url(#${found.id})`);
  }
  if (typeof e.weight === 'number') vars.push(`stroke-width:${e.weight}`);
  if (e.dash && dash) vars.push(`stroke-dasharray:${dash.array}`, `stroke-linecap:${dash.cap}`, `--dl:-${flowShift(e.dash)}`);
  else if (isWide(e.weight)) vars.push(`--wd:${wideDash(e.line ?? KIND_LINE[e.kind], e.weight)}`);
  return {
    cls: cls.filter(Boolean).join(' '),
    style: vars.length > 0 ? ` style="${vars.join(';')}"` : '',
    ...(found ? { marker: found } : {}),
  };
}
