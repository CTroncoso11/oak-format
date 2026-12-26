import type { Shadow } from '../model/kinds.js';
import { SHADOW_DETAILS } from '../model/look/table.js';
import { attrsOf } from '../motion/markup.js';
import { HEX_COLOR } from '../specs/color.js';
import type { Effects } from '../specs/style.js';
import { idColor, idNumber } from './ids.js';
import { paintHex } from './paint.js';
import { esc } from './pen.js';

/** A shadow in numbers. */
export interface ShadowPaint {
  /** `#rrggbb`, or a `var(--…)` of the theme when nobody wrote it. */
  color: string;
  x: number;
  y: number;
  /** As in the `box-shadow` of CSS: twice the standard deviation of the filter. */
  blur: number;
  opacity: number;
}

/** The numbers of the filters of assets/defs.svg; `shade` holds the ones that the dark theme changes. */
const NAMED: Record<Exclude<Shadow, 'none'>, ShadowPaint & { shade: string }> = {
  soft: { color: 'var(--cast)', x: 0, y: 2, blur: 6, opacity: 0.22, shade: '--cast-soft' },
  deep: { color: 'var(--cast)', x: 0, y: 8, blur: 18, opacity: 0.34, shade: '--cast-deep' },
  hard: { color: 'var(--cast-hard)', x: 5, y: 5, blur: 0, opacity: 0.85, shade: '--cast-flat' },
};

/** The variable of the theme with this opacity, when it is the one of a shadow by name. */
export function shadeOf(opacity: unknown): string | undefined {
  const found = Object.values(NAMED).find((usual) => usual.opacity === opacity);
  return found && `var(${found.shade})`;
}

const hasDetails = (effects: Effects): boolean => SHADOW_DETAILS.some((key) => effects[key] !== undefined);

/** The shadow by name that a box starts from: the one it says, or `soft` when it only has details of a shadow. */
export const shadowName = (effects: Effects): Shadow | undefined => effects.shadow ?? (hasDetails(effects) ? 'soft' : undefined);

/** The shadow of a box with its own values over those of its `shadow` (`soft` when it does not say it); undefined for `none` and for a box without any. */
export function shadowPaint(effects: Effects): ShadowPaint | undefined {
  const name = shadowName(effects);
  if (name === undefined || name === 'none') return undefined;
  const usual = NAMED[name];
  return {
    color: paintHex(effects.shadowColor) ?? usual.color,
    x: effects.shadowX ?? usual.x,
    y: effects.shadowY ?? usual.y,
    blur: effects.shadowBlur ?? usual.blur,
    opacity: effects.shadowOpacity ?? usual.opacity,
  };
}

/** How far the light of a blurred edge reaches, in blurs: three standard deviations. */
const BLUR_REACH = 1.5;

/** How far a shadow falls outside its element. */
export function shadowReach(paint: ShadowPaint | undefined): { left: number; top: number; right: number; bottom: number } {
  if (!paint || paint.opacity === 0) return { left: 0, top: 0, right: 0, bottom: 0 };
  const { x, y } = paint;
  const spread = paint.blur * BLUR_REACH;
  return { left: Math.max(0, spread - x), top: Math.max(0, spread - y), right: Math.max(0, spread + x), bottom: Math.max(0, spread + y) };
}

const faded = (color: string, opacity: number): string => {
  if (!HEX_COLOR.test(color)) return `color-mix(in srgb, ${color} ${Math.round(opacity * 1e4) / 100}%, transparent)`;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
};

/** The value of the CSS `filter` that draws it on the copy of the body (`oak-cast`). A scene animates it. */
export const shadowFilter = (paint: ShadowPaint): string => `drop-shadow(${paint.x}px ${paint.y}px ${paint.blur / 2}px ${faded(paint.color, paint.opacity)})`;

/** The area of a filter reaches this many times the size of what it is put on: the same in assets/defs.svg. */
export const FILTER_SPAN = 1.5;
const FILTER_AREA = `x="-${FILTER_SPAN * 100}%" y="-${FILTER_SPAN * 100}%" width="${(1 + 2 * FILTER_SPAN) * 100}%" height="${(1 + 2 * FILTER_SPAN) * 100}%"`;

/**
 * The filter of a shadow with details, which shows only what falls outside its body; undefined for the shadows by name, which are in
 * the theme. Its `id` is its content, so two equal ones on a page are the same.
 */
export function ownShadow(effects: Effects): { id: string; def: string } | undefined {
  const paint = shadowPaint(effects);
  const name = shadowName(effects);
  if (!paint || name === undefined || name === 'none' || !hasDetails(effects)) return undefined;
  const { shadowOpacity } = effects;
  const id = ['oak-sh', idColor(paint.color), ...[paint.x, paint.y, paint.blur].map(idNumber), shadowOpacity === undefined ? name : idNumber(shadowOpacity)].join('-');
  const look = [`flood-color:${paint.color}`, `flood-opacity:${shadowOpacity ?? `var(${NAMED[name].shade})`}`].join(';');
  const def = `<filter id="${id}" color-interpolation-filters="sRGB" ${FILTER_AREA}><feDropShadow dx="${paint.x}" dy="${paint.y}" stdDeviation="${paint.blur / 2}" style="${look}"/><feComposite operator="out" in2="SourceAlpha"/></filter>`;
  return { id, def };
}

const MARKED_BODY = /<(rect|path|ellipse)\b[^>]*\sdata-body[^>]*>/;
const FIRST_FIGURE = /^(?:<g\b[^>]*>)?<(rect|path|ellipse|use)\b[^>]*>/;
const FIGURE_ATTRS = ['href', 'x', 'y', 'width', 'height', 'cx', 'cy', 'rx', 'ry', 'd'];

/** The parts of an outline that hold an area are filled; an open one, as a brace, casts the shadow of its line. */
function castPath(d: string, turned: string): string {
  const lines = d.split(/(?=M)/);
  const drawn = (list: string[], look: string): string => (list.length > 0 ? `<path d="${esc(list.join(''))}"${look}${turned}/>` : '');
  return drawn(lines.filter((l) => /z\s*$/i.test(l)), '') + drawn(lines.filter((l) => !/z\s*$/i.test(l)), ' class="oak-cast-line"');
}

/**
 * What casts the shadow of a drawing: its body without the texts on it, or the texts themselves when it is nothing else. It goes
 * inside `oak-cast`. `turn` is the value of the `transform` of its fixed turn (`rotate(30 60 40)`), or ''.
 */
export function bodyCast(drawing: string, turn: string): string {
  const turned = turn === '' ? '' : ` transform="${turn}"`;
  const [tag, name] = MARKED_BODY.exec(drawing) ?? FIRST_FIGURE.exec(drawing) ?? [];
  if (tag === undefined) return turned === '' ? drawing : `<g${turned}>${drawing}</g>`;
  const attrs = attrsOf(tag);
  if (name === 'path') return castPath(attrs.get('d') ?? '', turned);
  return `<${name}${FIGURE_ATTRS.flatMap((a) => (attrs.has(a) ? [` ${a}="${esc(attrs.get(a) ?? '')}"`] : [])).join('')}${turned}/>`;
}
