import { atEdge, atId, atPath, atShape } from '../model/look/pieces.js';
import { SHADOW_DETAILS } from '../model/look/table.js';
import { addClass, addStyle, attributeOf, classesOf, elementsOf, hasClass, isElement, plainElement, readMarkup, setAttribute, unescapeXml, writeMarkup, type MarkupElement, type MarkupNode, numberOf } from '../motion/markup.js';
import { PALETTE, cssColor, isPaletteName, opaqueHex } from '../specs/color.js';
import type { PageLook, PieceLook, PieceLooks } from '../specs/dress.js';
import type { Font } from '../specs/style.js';
import { reframe, viewBoxOf } from '../svg.js';
import { measure } from '../text.js';
import { theme } from '../theme.js';
import type { EdgeKind, RenderedDiagram } from '../types.js';
import { figurePath } from './figures.js';
import { cutOf, isTitleOut, titleOver, titleSpot } from './zone-title.js';
import { CORNER, r, roundedPathData, type Box, type Point } from './geometry.js';
import { GRADIENT_ID, fillInk, gradientOf, inkOn } from './gradient.js';
import { BORDER_DASH, BORDER_WIDTH, edgeLook, paintHex, weightPx } from './paint.js';
import { ownDash } from './dash.js';
import { bodyCast, ownShadow, shadowFilter, shadowName, shadowPaint, shadowReach } from './shadow.js';
import { TAB_H } from './sequence-frames.js';
import { FONT_STACK, INK_HEX, inkColor } from './text-style.js';

/*
 * What `format 5` draws over a finished drawing: every piece of every type is a group with its place in the file, so one pass dresses
 * all of them and no type has to know the new properties. A file of before never comes here.
 */

const SHAPES: ReadonlySet<string> = new Set(['rect', 'path', 'circle', 'ellipse', 'polygon']);
/** What is not the body of a piece: what catches the pointer, copies for shadows, tiles, marks and bands. */
const NOT_BODY = /^(?:oak-hit|g-hit|wf-(?:device|island|chrome|url|sb|home|dim)|oak-cast|oak-detail|oak-part|ic-|mm-tile|tg-|edge-bg|lane-title-bg|gg-tag|gg-leader|sq-tab|sq-else|sq-guard|sq-div-line|sq-num|zb-|sm-band|sm-sep|sm-outline|cls-ns-tab)/;
const BANDS = /^(?:zb-|sm-band|cls-ns-tab|sq-tab$|lane-title-bg)/;
/** The heads of the boxes with rows, which have the corners of the body. */
const HEADS = /^(?:er-head|er-hdr|cls-head|zb-|sm-band)/;
/** A box with rows loses little of them to a shape that cuts its corners. */
const TABLE_CUT = 12;
const TILES = /^(?:ic-tile|mm-tile|gg-tag$)/;
/** The groups and the marks that a type paints with the colour of a series. */
const TINTED = /^(?:ch|gg|mm)-c\d+$/;
/** The colour of a series or a branch, in the types where `fill` is that colour. */
export const MARK_COLORS = /^(?:ch|gg)-c\d+$/;
const PIECES: ReadonlySet<string> = new Set(['oak-node', 'oak-zone', 'oak-lane', 'oak-shape']);

const isPiece = (el: MarkupElement): boolean => classesOf(el).some((name) => PIECES.has(name));
const matches = (el: MarkupElement, pattern: RegExp): boolean => classesOf(el).some((name) => pattern.test(name));
const isHidden = (el: MarkupElement): boolean => el.name === 'defs' || el.name === 'title' || el.name === 'clipPath' || hasClass(el, 'oak-cast');

/** The elements that a piece draws itself: not those of the pieces inside it. */
function* ownElements(el: MarkupElement): Generator<MarkupElement> {
  for (const child of el.children) {
    if (!isElement(child) || isHidden(child) || isPiece(child)) continue;
    yield child;
    yield* ownElements(child);
  }
}

function boxOfPiece(el: MarkupElement): Box | undefined {
  if (attributeOf(el, 'data-w') === undefined) return undefined;
  return { x: numberOf(el, 'data-x'), y: numberOf(el, 'data-y'), width: numberOf(el, 'data-w'), height: numberOf(el, 'data-h') };
}

function boxOfShape(el: MarkupElement): Box | undefined {
  switch (el.name) {
    case 'rect':
    case 'use':
      return { x: numberOf(el, 'x'), y: numberOf(el, 'y'), width: numberOf(el, 'width'), height: numberOf(el, 'height') };
    case 'circle': {
      const radius = numberOf(el, 'r');
      return { x: numberOf(el, 'cx') - radius, y: numberOf(el, 'cy') - radius, width: radius * 2, height: radius * 2 };
    }
    case 'ellipse': {
      const [rx, ry] = [numberOf(el, 'rx'), numberOf(el, 'ry')];
      return { x: numberOf(el, 'cx') - rx, y: numberOf(el, 'cy') - ry, width: rx * 2, height: ry * 2 };
    }
    default:
      return undefined;
  }
}

/** The box around the points of a path without curves out of them. */
function boxOfPath(el: MarkupElement): { width: number } | undefined {
  const xs = [...(attributeOf(el, 'd') ?? '').matchAll(/[MHL](-?[\d.]+)/g)].map(([, x]) => Number(x));
  return xs.length === 0 ? undefined : { width: Math.max(...xs) - Math.min(...xs) };
}

/* ---------- colours ---------- */

/** The colour of a text or a line: a name of the palette goes with the theme. */
const inkOf = (color: string | undefined): string | undefined => (color === undefined ? undefined : isPaletteName(color) ? `var(--c-${color}, ${PALETTE[color]})` : cssColor(color));

/** The definitions that the looks need, once each. */
class Defs {
  private readonly found = new Map<string, string>();

  add(id: string, def: string): string {
    this.found.set(id, def);
    return `url(#${id})`;
  }

  fill({ fill, fillTo, fillAngle }: PieceLook, usual: string): string | undefined {
    const [from, to] = [paintHex(fill), paintHex(fillTo)];
    if (to === undefined) return from && cssColor(from);
    const gradient = gradientOf(from ?? usual, to, fillAngle);
    return this.add(gradient.id, gradient.def);
  }

  clip(d: string): string {
    const id = `oak-clip-${d.replace(/[^\w]+/g, '-')}`;
    return this.add(id, `<clipPath id="${id}"><path d="${d}"/></clipPath>`);
  }

  /** A gradient that the drawing already had is not written again. */
  markup(svg: string): string {
    const own = [...this.found].filter(([id]) => !id.startsWith(GRADIENT_ID) || !svg.includes(`id="${id}"`));
    return own.length === 0 ? '' : `<defs>${own.map(([, def]) => def).join('')}</defs>`;
  }
}

/** The light of a piece: a bright edge, and a wide one that fades. */
const glowFilter = (glow: number, color: string): string => `drop-shadow(0 0 ${r(glow / 6)}px ${color}) drop-shadow(0 0 ${r(glow / 2)}px ${color})`;

/** What falls outside a piece. The free shapes and the boxes of a graph draw their own shadow. */
function filterOf(look: PieceLook, color: string, keepsShadow: boolean): string | undefined {
  const shadow = keepsShadow ? undefined : shadowPaint(look);
  const parts = [...(look.glow ? [glowFilter(look.glow, cssColor(paintHex(look.glowColor) ?? color))] : []), ...(shadow ? [shadowFilter(shadow)] : [])];
  if (parts.length > 0) return parts.join(' ');
  return look.shadow === 'none' || look.glow === 0 ? 'none' : undefined;
}

/* ---------- texts ---------- */

interface FontFace {
  size: number;
  weight: number;
  mono: boolean;
  spacing: number;
  upper: boolean;
}

const TEXT_RULE = /svg \.([\w-]+(?:\.[\w-]+)?)\s*\{([^}]*font-size:[^}]*)\}/g;
const faces: { css?: string; byClass: Map<string, FontFace> } = { byClass: new Map() };

/** The letter of each class of text, as the theme writes it. */
function faceOf(el: MarkupElement): FontFace {
  const { css } = theme();
  if (faces.css !== css) {
    faces.css = css;
    faces.byClass = new Map(
      [...css.matchAll(TEXT_RULE)].map(([, name = '', rule = '']) => [
        name.split('.').at(-1) ?? name,
        {
          size: Number(/font-size:\s*([\d.]+)/.exec(rule)?.[1] ?? 11),
          weight: Number(/font-weight:\s*(\d+)/.exec(rule)?.[1] ?? 400),
          mono: /font-family:[^;]*mono/i.test(rule),
          spacing: Number(/letter-spacing:\s*([\d.]+)em/.exec(rule)?.[1] ?? 0),
          upper: /uppercase/.test(rule),
        },
      ]),
    );
  }
  const face = classesOf(el).flatMap((name) => faces.byClass.get(name) ?? []).at(-1) ?? { size: 11, weight: 400, mono: false, spacing: 0, upper: false };
  const style = attributeOf(el, 'style') ?? '';
  const written = /font-size:\s*([\d.]+)px/.exec(style)?.[1];
  const family = /font-family:([^;]+)/.exec(style)?.[1];
  const turned = /text-transform:\s*(\w+)/.exec(style)?.[1];
  return { ...face, ...(turned === undefined ? {} : { upper: turned === 'uppercase', spacing: turned === 'uppercase' ? face.spacing : 0 }), ...(written === undefined ? {} : { size: Number(written) }), ...(family === undefined ? {} : { mono: /mono/i.test(family) }) };
}

const wordsOf = (node: MarkupNode): string => (isElement(node) ? node.children.map(wordsOf).join('') : unescapeXml(node));

const widthOf = (words: string, face: FontFace, font?: Font): number =>
  measure(words, { size: face.size, weight: face.weight, mono: font === undefined ? face.mono : font === 'mono', letterSpacing: face.spacing, upper: face.upper }) * (font === 'hand' ? 1.14 : 1);

function boxOfText(el: MarkupElement): Box {
  const face = faceOf(el);
  const width = widthOf(wordsOf(el), face);
  const anchor = attributeOf(el, 'text-anchor');
  const x = numberOf(el, 'x');
  return { x: anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x, y: numberOf(el, 'y') - face.size * 0.8, width, height: face.size };
}

const TEXT_PAD = 6;

/** The room of a text in its body, on the side or the sides that its anchor lets it grow; undefined for one that is written outside. */
function roomIn(body: Box | undefined, el: MarkupElement): number | undefined {
  const x = numberOf(el, 'x');
  const y = numberOf(el, 'y');
  if (!body || x < body.x || x > body.x + body.width || y < body.y || y > body.y + body.height + 2) return undefined;
  const [left, right] = [x - body.x - TEXT_PAD, body.x + body.width - x - TEXT_PAD];
  const anchor = attributeOf(el, 'text-anchor');
  return Math.max(0, anchor === 'middle' ? Math.min(left, right) * 2 : anchor === 'end' ? left : right);
}

/** How much wider a text that is not in a box can be. */
const LOOSE = 1.3;
const LOOSE_PX = 8;

interface TextDress {
  color?: string | undefined;
  font?: Font | undefined;
  /** How many times bigger. */
  k?: number;
  /** What is behind it grows with it. */
  isFree?: boolean;
}

/** A text that would leave its room is written smaller: the drawing was measured with its usual letter. */
function dressText(el: MarkupElement, { color, font, k = 1, isFree = false }: TextDress, body?: Box): void {
  const face = faceOf(el);
  const words = wordsOf(el);
  const usual = widthOf(words, face);
  const wanted = widthOf(words, { ...face, size: face.size * k }, font);
  const room = isFree ? wanted : Math.max(usual, roomIn(body, el) ?? Math.max(usual * Math.max(1, k) * LOOSE, usual + LOOSE_PX));
  const size = face.size * k * Math.min(1, wanted > 0 ? room / wanted : 1);
  // The dark theme insists on the colour of what is written over a screen.
  const mark = isOverScreen(el) ? ' !important' : '';
  const style = [color && `fill:${color}${mark}`, font && `font-family:${FONT_STACK[font]}`, Math.abs(size - face.size) > 0.05 && `font-size:${r(size)}px`].filter(Boolean);
  if (style.length > 0) addStyle(el, style.join(';'));
}

/** What is written over a screen is on the page, not on the background of the screen. */
const isOverScreen = (el: MarkupElement): boolean => hasClass(el, 'wf-screen-title') || hasClass(el, 'wf-screen-sub');

const isTag = (el: MarkupElement): boolean => hasClass(el, 'tgt') || hasClass(el, 'gg-tag-t') || hasClass(el, 'sq-num-t') || hasClass(el, 'wf-note-nt') || hasClass(el, 'er-key-t');

/* ---------- boxes ---------- */

/** The text that reads over the background of a piece, for one that says no colour of its own. */
function readable({ fill, fillTo, textColor }: PieceLook, isTinted: boolean): string | undefined {
  const base = paintHex(fill) ?? paintHex(fillTo);
  if (textColor !== undefined || isTinted) return inkOf(textColor);
  return base === undefined || base.length > 7 ? undefined : INK_HEX[inkOn(base)];
}

/** The text that reads on the band of a title with a colour of its own, for a piece that says none. */
function bandInk({ titleFill, textColor }: PieceLook): string | undefined {
  const band = paintHex(titleFill);
  return band === undefined || textColor !== undefined ? undefined : inkColor(fillInk(band));
}

/** The place of a piece without its values: a style of a series dresses each of its bars. */
const withoutValue = (path: string): string => path.replace(/\.values\.\d+$/, '');

const isMark = (type: string): boolean => type === 'chart' || type === 'sankey' || type === 'gitgraph';

function outline(el: MarkupElement, d: string): void {
  for (const name of ['x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r']) setAttribute(el, name, undefined);
  el.open = el.open.replace(/^<[\w-]+/, '<path');
  if (el.close !== '') el.close = '</path>';
  el.name = 'path';
  setAttribute(el, 'd', d);
}

/** Moves what is inside a body to one of its sides, all of it together. */
function align(parts: MarkupElement[], body: Box, look: PieceLook): string | undefined {
  if (look.align === undefined && look.valign === undefined) return undefined;
  const boxes = parts.flatMap((el) => (el.name === 'text' ? [boxOfText(el)] : (boxOfShape(el) ?? [])));
  if (boxes.length === 0) return undefined;
  const [left, top] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
  const [right, bottom] = [Math.max(...boxes.map((b) => b.x + b.width)), Math.max(...boxes.map((b) => b.y + b.height))];
  const pad = 10;
  const dx = look.align === 'left' ? body.x + pad - left : look.align === 'right' ? body.x + body.width - pad - right : look.align === 'center' ? body.x + body.width / 2 - (left + right) / 2 : 0;
  const dy = look.valign === 'top' ? body.y + pad - top : look.valign === 'bottom' ? body.y + body.height - pad - bottom : look.valign === 'middle' ? body.y + body.height / 2 - (top + bottom) / 2 : 0;
  return dx === 0 && dy === 0 ? undefined : `translate(${r(dx)} ${r(dy)})`;
}

const samePlace = (a: Box | undefined, b: Box | undefined): boolean => a !== undefined && b !== undefined && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/** The transform of a piece, around its middle. */
function placement({ scale = 1, shiftX = 0, shiftY = 0, rotate = 0 }: PieceLook, box: Box): string | undefined {
  if (scale === 1 && shiftX === 0 && shiftY === 0 && rotate === 0) return undefined;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  return `translate(${r(x + shiftX)} ${r(y + shiftY)})${rotate === 0 ? '' : ` rotate(${rotate})`}${scale === 1 ? '' : ` scale(${scale})`} translate(${r(-x)} ${r(-y)})`;
}

/** `isOwn`: this piece had no look before, so all of it is drawn here; the body, the texts and the turn of the others are already right. */
interface Dressing {
  type: string;
  defs: Defs;
  isOwn: boolean;
}

/** The copies of the body of a piece that cast its shadow: not those of the pieces inside it. */
function* castsOf(el: MarkupElement): Generator<MarkupElement> {
  for (const child of el.children) {
    if (!isElement(child) || isPiece(child)) continue;
    if (hasClass(child, 'oak-cast')) yield child;
    else yield* castsOf(child);
  }
}

/** A body with another outline casts the shadow of that one. */
function recast(cast: MarkupElement, d: string): void {
  const isKept = (child: MarkupNode): boolean => isElement(child) && (child.name === 'defs' || hasClass(child, 'oak-cast-room'));
  const turn = cast.children.filter(isElement).flatMap((child) => (isKept(child) ? [] : (attributeOf(child, 'transform') ?? [])))[0];
  const [copy] = elementsOf(`<path d="${d}"/>`);
  if (!copy) return;
  if (turn !== undefined) setAttribute(copy, 'transform', turn);
  cast.children = [...cast.children.filter(isKept), copy];
}

/**
 * The shadow of what goes around other pieces falls from a copy of it, of which only what is outside is seen: its background can be
 * see-through, or be none.
 */
function castZone(el: MarkupElement, body: MarkupElement, look: PieceLook): void {
  const own = ownShadow(look);
  const filter = own ? ` style="filter:url(#${own.id})"` : '';
  const [shadow] = elementsOf(`<g class="oak-shadow-${shadowName(look)}"><g class="oak-cast"${filter}>${own ? `<defs>${own.def}</defs>` : ''}${bodyCast(body.open, '')}</g></g>`);
  if (shadow) insertBefore(el, body, shadow);
}

function dressBody(el: MarkupElement, all: MarkupElement[], body: MarkupElement, box: Box | undefined, look: PieceLook, { type, defs, isOwn }: Dressing): void {
  const isTinted = isMark(type);
  // The fold of a note and the lid of a cylinder are parts of their own outline.
  if (look.figure !== undefined) for (const part of all) if (hasClass(part, 'sq-fold') || hasClass(part, 'sq-cap')) setAttribute(part, 'display', 'none');
  const isShape = body.name === 'rect' || body.name === 'path' || body.name === 'ellipse' || body.name === 'circle';
  const frame = boxOfShape(body) ?? box;
  // A composite draws its frame twice: once under its band and once over it.
  const twins = all.filter((part) => part !== body && part.name === body.name && samePlace(boxOfShape(part), boxOfShape(body)));
  const isRound = look.radius !== undefined && isOwn;
  const d = isShape && frame && (look.figure !== undefined || (isRound && body.name === 'rect')) ? figurePath(look.figure ?? 'rect', frame, look.figure && look.figure !== 'rect' && all.some((el) => matches(el, HEADS)) ? TABLE_CUT : look.radius) : undefined;
  if (isOwn) {
    const fill = defs.fill(look, isTinted ? 'currentColor' : 'var(--surface)');
    if (fill !== undefined && !(isTinted && look.fillTo === undefined)) addStyle(body, `fill:${fill}`);
    const stroke = paintHex(look.stroke);
    const width = look.weight === undefined ? undefined : weightPx(look.weight, BORDER_WIDTH);
    const dash = look.dash ? ownDash(look.dash, width ?? BORDER_WIDTH.normal).array : look.line && BORDER_DASH[look.line];
    const border = [stroke && `stroke:${cssColor(stroke)}`, width !== undefined && `stroke-width:${width}`, dash && `stroke-dasharray:${dash}`, look.line === 'dotted' && 'stroke-linecap:round'].filter(Boolean).join(';');
    // The invisible box that takes the clicks stays invisible.
    if (border !== '') for (const part of [body, ...twins]) if (part === body || attributeOf(part, 'stroke') !== 'none') addStyle(part, border);
  }
  if (d !== undefined) {
    for (const part of all) if (matches(part, HEADS) || hasClass(part, 'sq-else')) setAttribute(part, 'clip-path', defs.clip(d));
    for (const part of [body, ...twins]) outline(part, d);
    for (const cast of castsOf(el)) recast(cast, d);
  }
  // A box of a graph and a connection already carry their own colour in a variable.
  const color = paintHex(look.stroke) ?? paintHex(look.fill) ?? 'var(--ns,var(--accent))';
  const isAround = isOwn && isShape && (hasClass(el, 'oak-zone') || hasClass(el, 'oak-lane') || hasClass(body, 'sq-frame-box'));
  if (isAround && shadowPaint(look) && castsOf(el).next().done) castZone(el, body, look);
  const filter = filterOf(look, color, !isOwn || isAround);
  if (filter !== undefined) addStyle(body, `filter:${filter}`);
}

const shiftText = (text: MarkupElement, dx: number): void => {
  if (dx > 0) setAttribute(text, 'x', String(r(numberOf(text, 'x') + dx)));
};

/** The tab of a block of a sequence follows the outline of its frame, and what is written in it starts after the corner. */
function dressTab(el: MarkupElement, tab: MarkupElement, frame: Box, look: PieceLook, defs: Defs): void {
  const [left = 0, top = 0, right = 0] = (attributeOf(tab, 'd') ?? '').match(NUMBERS)?.map(Number) ?? [];
  const width = right - frame.x;
  if (left === 0 && right === 0) return;
  const out = look.titlePlace === 'above' ? TAB_H : look.titlePlace === 'border' ? TAB_H / 2 : 0;
  const parts = [...inside(el)].filter((part) => part.name === 'text');
  // Over its border a tab is a box of its own, after the corner.
  const dx = out > 0 ? cutOf(look, frame, 0) : Math.max(0, cutOf(look, frame, 5) - 5);
  const [x, y] = [out > 0 ? frame.x + dx : frame.x, top - out];
  const end = frame.x + width + dx;
  setAttribute(tab, 'd', `M${r(x)} ${r(y)}H${r(end)}V${r(y + TAB_H - 6)}L${r(end - 6)} ${r(y + TAB_H)}H${r(x)}Z`);
  for (const text of parts) {
    if (hasClass(text, 'sq-tab-t')) {
      shiftText(text, dx);
      if (out > 0) setAttribute(text, 'y', String(r(numberOf(text, 'y') - out)));
    } else if (numberOf(text, 'y') < frame.y + TAB_H) shiftText(text, out === TAB_H ? Math.max(0, cutOf(look, frame, 5) - 5) - width : dx);
    else shiftText(text, Math.max(0, cutOf(look, frame, numberOf(text, 'y') - frame.y - 8) - 5));
  }
  if (out > 0 || (look.radius === undefined && look.figure === undefined)) return;
  // Inside the border, so that it is seen whole.
  const half = (look.weight === undefined ? 1 : weightPx(look.weight, BORDER_WIDTH)) / 2;
  const inner = { x: frame.x + half, y: frame.y + half, width: Math.max(0, frame.width - 2 * half), height: Math.max(0, frame.height - 2 * half) };
  const radius = look.figure === undefined || look.figure === 'rect' ? Math.max(0, (look.radius ?? 0) - half) : look.radius;
  setAttribute(tab, 'clip-path', defs.clip(figurePath(look.figure ?? 'rect', inner, radius)));
}

/** Its case and its place, for the title of a zone, a lane or a state with others inside. */
function dressTitle(el: MarkupElement, all: readonly MarkupElement[], box: Box | undefined, look: PieceLook): void {
  const title = all.find((part) => part.name === 'text' && ['t-zone', 'sq-tab-t'].some((name) => hasClass(part, name)));
  if (!title || !box) return;
  writeCase(title, look);
  // Those of a block and of a section of a plan have their own place.
  if (hasClass(title, 'sq-tab-t') || all.some((part) => hasClass(part, 'g-sec'))) return;
  const tab = all.find((part) => hasClass(part, 'cls-ns-tab'));
  if (tab) {
    // A namespace has its title over it, in a tab that starts after the corner.
    const dx = Math.min(cutOf(look, box, 0), Math.max(0, box.width - (boxOfPath(tab)?.width ?? box.width)));
    if (dx > 0) for (const part of [tab, title]) setAttribute(part, 'transform', `translate(${r(dx)} 0)`);
    return;
  }
  if (isTitleOut(look)) for (const part of all) if (matches(part, /^(?:zb-|sm-band|sm-sep)/)) setAttribute(part, 'display', 'none');
  moveTitle(el, title, box, look);
}

/** `upper` also writes in capitals what a type writes as it is. */
function writeCase(title: MarkupElement, { titleCase }: PieceLook): void {
  if (titleCase !== undefined) addStyle(title, titleCase === 'plain' ? 'text-transform:none;letter-spacing:0' : 'text-transform:uppercase;letter-spacing:.08em');
}

function moveTitle(holder: MarkupElement, title: MarkupElement, box: Box, look: PieceLook): void {
  const anchor = attributeOf(title, 'text-anchor');
  if (!isTitleOut(look) && anchor !== undefined && anchor !== 'start') return;
  const size = look.fontSize ?? faceOf(title).size;
  const at = titleSpot(look, box, { x: numberOf(title, 'x'), y: numberOf(title, 'y') }, size);
  setAttribute(title, 'x', String(r(at.x)));
  setAttribute(title, 'y', String(r(at.y)));
  if (!isTitleOut(look)) return;
  setAttribute(title, 'text-anchor', undefined);
  if (look.titlePlace !== 'border') return;
  // The border does not pass behind the letters.
  const face = faceOf(title);
  const width = widthOf(wordsOf(title), { ...face, size }, look.font);
  const [plate] = elementsOf(`<rect class="oak-title-plate edge-bg" x="${r(at.x - 6)}" y="${r(at.y - size * 0.85)}" width="${r(width + 12)}" height="${r(size * 1.1)}" rx="4"/>`);
  if (!plate) return;
  const fill = paintHex(look.titleFill);
  if (fill !== undefined && opaqueHex(fill) === fill) addStyle(plate, `fill:${cssColor(fill)}`);
  insertBefore(holder, title, plate);
}

/** A day of a plan is a line and its name, which share a colour. */
function dressMark(el: MarkupElement, look: PieceLook): void {
  const color = paintHex(look.stroke) ?? paintHex(look.fill);
  const filter = filterOf(look, color ?? 'var(--accent)', false);
  const style = [color && `--gc:${cssColor(color)}`, filter && `filter:${filter}`].filter(Boolean).join(';');
  if (style !== '') addStyle(el, style);
}

/** What is on a screen with its own background takes its tones from it: the controls have theirs for a white one. */
function dressScreen(el: MarkupElement, look: PieceLook): void {
  const fill = paintHex(look.fill) ?? paintHex(look.fillTo);
  const ink = inkOf(look.textColor) ?? (fill === undefined ? undefined : INK_HEX[inkOn(opaqueHex(fill))]);
  if (ink === undefined) return;
  const muted = inkOf(look.subColor) ?? `color-mix(in srgb, ${ink} 62%, transparent)`;
  addClass(el, 'oak-screen-own');
  const tones = `--ink:${ink};--navy:${ink};--muted:${muted};--wf:${fill === undefined ? '#FFFFFF' : opaqueHex(fill)}`;
  for (const part of el.children) if (isElement(part) && !isOverScreen(part)) addStyle(part, tones);
}

/** A figure that can be the body of a piece. */
export const isBodyFigure = (name: string, classes: readonly string[]): boolean => SHAPES.has(name) && !classes.some((one) => NOT_BODY.test(one));
export const isBodyShape = (el: MarkupElement): boolean => isBodyFigure(el.name, classesOf(el)) && attributeOf(el, 'fill') !== 'transparent';

function dressBox(el: MarkupElement, look: PieceLook, dressing: Dressing): void {
  const { type, isOwn } = dressing;
  const all = [...ownElements(el)];
  const box = boxOfPiece(el);
  const body = all.find((part) => attributeOf(part, 'data-body') !== undefined || / data-body[\s/>]/.test(part.open)) ?? all.find(isBodyShape);
  const texts = all.filter((part) => part.name === 'text' && !isTag(part));
  const bodyBox = body && (boxOfShape(body) ?? box);
  const isTinted = isMark(type);
  const tint = isOwn && isTinted ? paintHex(look.fill) : undefined;
  if (tint !== undefined) for (const part of [el, ...all]) if (matches(part, TINTED) || /color:var\(--ink\)/.test(attributeOf(part, 'style') ?? '')) addStyle(part, `color:${cssColor(tint)}`);
  if (hasClass(el, 'g-mark')) dressMark(el, look);
  // A person has no outline to change.
  else if (body) dressBody(el, all, body, box, all.some((part) => hasClass(part, 'sq-actor')) ? { ...look, figure: undefined, radius: undefined } : look, dressing);
  if (hasClass(el, 'oak-screen')) dressScreen(el, look);

  for (const part of all) {
    if (look.iconFill !== undefined && matches(part, TILES)) addStyle(part, `fill:${cssColor(paintHex(look.iconFill) ?? '')}`);
    if (look.iconColor !== undefined && part.name === 'use') addStyle(part, `color:${inkOf(look.iconColor)}`);
    if (look.titleFill !== undefined && matches(part, BANDS)) addStyle(part, `fill:${cssColor(paintHex(look.titleFill) ?? '')}`);
  }

  dressTitle(el, all, bodyBox ?? box, look);

  const [first] = texts;
  const titled = first ? classesOf(first).join(' ') : '';
  const own = isOwn ? readable(look, isTinted) : undefined;
  const onBand = all.some((part) => matches(part, BANDS)) ? bandInk(look) : undefined;
  const sub = inkOf(look.subColor);
  const k = isOwn && first && look.fontSize !== undefined ? look.fontSize / faceOf(first).size : 1;
  for (const text of texts) {
    const isTitle = classesOf(text).join(' ') === titled;
    const color = isOverScreen(text) ? inkOf(hasClass(text, 'wf-screen-title') ? look.textColor : (look.subColor ?? look.textColor)) : isTitle ? (onBand ?? own) : (sub ?? own);
    dressText(text, { color, ...(isOwn ? { font: look.font, k } : {}) }, bodyBox);
  }
  if (isOwn && body && bodyBox) {
    const inside = all.filter((part) => part !== body && (part.name === 'text' || part.name === 'use' || matches(part, TILES)) && el.children.includes(part));
    const move = align(inside, bodyBox, look);
    if (move !== undefined) for (const part of inside) setAttribute(part, 'transform', move);
  }
  const transform = box && placement(isOwn ? look : { ...look, rotate: 0 }, box);
  const opacity = isOwn ? look.opacity : undefined;
  if (transform === undefined && opacity === undefined) return;
  const layer = plainElement('g', el.children.filter((child) => !(isElement(child) && child.name === 'title')));
  addClass(layer, 'oak-dress');
  if (transform !== undefined) setAttribute(layer, 'transform', transform);
  if (opacity !== undefined) setAttribute(layer, 'opacity', String(opacity));
  el.children = [...el.children.filter((child) => isElement(child) && child.name === 'title'), layer];
}

/* ---------- connections ---------- */

const NUMBERS = /-?\d+(?:\.\d+)?/g;

/** The corners of a line that `roundedPathData` wrote; undefined for a curve, or a line that jumps over another one. */
export function cornersOf(d: string): Point[] | undefined {
  const parts = d.match(/[A-Za-z][^A-Za-z]*/g) ?? [];
  const out: Point[] = [];
  let before = '';
  for (const [i, part] of parts.entries()) {
    const word = part.charAt(0);
    const [x, y] = (part.match(NUMBERS) ?? []).map(Number);
    if (x === undefined || y === undefined || !'MLQ'.includes(word) || (word === 'M' && i > 0)) return undefined;
    // The line that arrives to a corner ends where the corner starts.
    if (word === 'Q' && before === 'L') out[out.length - 1] = { x, y };
    else out.push({ x, y });
    before = word;
  }
  return out;
}

const KINDS: readonly EdgeKind[] = ['flow', 'both', 'sync', 'async', 'ret', 'prop', 'risk', 'plain', 'message', 'association'];
const kindOf = (line: MarkupElement): EdgeKind => KINDS.find((kind) => hasClass(line, `e-${kind}`)) ?? 'flow';

function dressLine(el: MarkupElement, look: PieceLook, { type, defs, isOwn }: Dressing): void {
  const lines = [...ownElements(el)].filter((part) => part.name === 'path' && !hasClass(part, 'oak-hit'));
  const [line] = lines;
  if (!line) return;
  const color = paintHex(look.color);
  if (type === 'sankey') {
    if (color !== undefined) for (const part of [...ownElements(el)]) if (part.name === 'g') addStyle(part, `color:${cssColor(color)}`);
    if (look.opacity !== undefined) setAttribute(line, 'fill-opacity', String(look.opacity));
    if (look.line !== undefined || look.dash !== undefined || look.weight !== undefined) addStyle(line, `stroke:currentColor;stroke-width:${weightPx(look.weight ?? 'normal', BORDER_WIDTH)};stroke-dasharray:${look.dash?.join(' ') ?? BORDER_DASH[look.line ?? 'solid']}`);
  } else if (isOwn) {
    const { cls, style, marker } = edgeLook({ kind: kindOf(line), ...pick(look, ['color', 'line', 'dash', 'weight']) });
    for (const name of cls.split(' ').filter(Boolean)) addClass(line, name);
    if (style !== '') addStyle(line, unescapeXml(style.replace(/^ style="|"$/g, '')));
    if (marker) defs.add(marker.id, marker.svg);
    // An answer has a colour of its own, which the theme insists on.
    if (type === 'sequence' && color !== undefined) addStyle(line, `stroke:${cssColor(color)}`);
    if (look.opacity !== undefined) setAttribute(el, 'opacity', String(look.opacity));
  }
  if (look.corner !== undefined && look.corner !== CORNER) {
    for (const part of [...ownElements(el)]) {
      const points = part.name === 'path' ? cornersOf(attributeOf(part, 'd') ?? '') : undefined;
      if (points && points.length > 2) setAttribute(part, 'd', roundedPathData(points, look.corner));
    }
  }
  if (look.glow) addStyle(line, `filter:${glowFilter(look.glow, cssColor(paintHex(look.glowColor) ?? color ?? 'var(--ec,var(--accent))'))}`);
}

function pick<K extends keyof PieceLook>(look: PieceLook, keys: readonly K[]): Pick<PieceLook, K> {
  return Object.fromEntries(keys.flatMap((key) => (look[key] === undefined ? [] : [[key, look[key]]]))) as Pick<PieceLook, K>;
}

/** The label of a connection: its text, and the plate behind it, which is measured with the letter of the page. */
function dressLabel(holder: MarkupElement, texts: MarkupElement[], look: PieceLook, pageFont: Font | undefined): void {
  const { labelFill, labelStroke, labelColor, labelSize } = look;
  const labelFont = look.labelFont ?? pageFont;
  if (texts.length === 0 || [labelFill, labelStroke, labelColor, look.labelFont, labelSize].every((value) => value === undefined)) return;
  const hasPlate = labelFill !== undefined || labelStroke !== undefined || labelSize !== undefined;
  for (const text of texts) dressText(text, { color: inkOf(labelColor), font: labelFont, k: labelSize === undefined ? 1 : labelSize / faceOf(text).size, isFree: hasPlate });
  if (!hasPlate) return;
  const boxes = texts.map(boxOfText);
  const [left, top] = [Math.min(...boxes.map((b) => b.x)) - 7, Math.min(...boxes.map((b) => b.y)) - 4];
  const [right, bottom] = [Math.max(...boxes.map((b) => b.x + b.width)) + 7, Math.max(...boxes.map((b) => b.y + b.height)) + 5];
  const known = [...ownElements(holder)].find((part) => hasClass(part, 'edge-bg'));
  if (!known && labelFill === undefined && labelStroke === undefined) return;
  const plate = known ?? elementsOf('<rect class="edge-bg"/>')[0];
  if (!plate) return;
  for (const [name, value] of Object.entries({ x: left, y: top, width: right - left, height: bottom - top, rx: 6 })) setAttribute(plate, name, String(r(value)));
  const [fill, stroke] = [paintHex(labelFill), paintHex(labelStroke)];
  const style = [fill && `fill:${cssColor(fill)}`, stroke && `stroke:${cssColor(stroke)};stroke-width:1`, 'opacity:1'].filter(Boolean).join(';');
  addStyle(plate, style);
  // The halo of the text has the colour of the paper: over a plate of its own it would hide the letters.
  if (fill !== undefined) for (const text of texts) if (hasClass(text, 't-edge')) addStyle(text, 'stroke:none');
  const [first] = texts;
  if (!known && first) insertBefore(holder, first, plate);
}

/** The plate of the label of a message stays over its line, and does not cover it. */
function liftPlate(message: MarkupElement, look: PieceLook): void {
  const parts = [...ownElements(message)];
  const plate = parts.find((part) => hasClass(part, 'edge-bg'));
  const line = parts.find((part) => part.name === 'path');
  const y = Number(/^M-?[\d.]+ (-?[\d.]+)/.exec(attributeOf(line ?? message, 'd') ?? '')?.[1]);
  if (!plate || !Number.isFinite(y)) return;
  const texts = parts.filter((part) => part.name === 'text' && !isTag(part));
  const half = weightPx(look.weight ?? 'normal', BORDER_WIDTH) / 2 + PLATE_GAP;
  const over = numberOf(plate, 'y') + numberOf(plate, 'height') - (y - half);
  const isOver = texts.every((text) => numberOf(text, 'y') < y);
  // Under a message to itself, it leaves room for the head too.
  const back = Math.max(y, ...(cornersOf(attributeOf(line ?? message, 'd') ?? '') ?? []).map((p) => p.y));
  const isUnder = back > y && texts.every((text) => numberOf(text, 'y') > back);
  const move = isOver ? Math.max(0, over) : isUnder ? Math.min(0, numberOf(plate, 'y') - (back + half + HEAD_HALF)) : 0;
  if (move === 0) return;
  for (const part of [plate, ...texts]) {
    setAttribute(part, 'y', String(r(numberOf(part, 'y') - move)));
    for (const span of part.children) if (isElement(span) && attributeOf(span, 'y') !== undefined) setAttribute(span, 'y', String(r(numberOf(span, 'y') - move)));
  }
}

const PLATE_GAP = 1.5;
const HEAD_HALF = 3;

function insertBefore(holder: MarkupElement, mark: MarkupElement, added: MarkupElement): void {
  const owner = holder.children.includes(mark) ? holder : [...ownElements(holder)].find((el) => el.children.includes(mark));
  owner?.children.splice(owner.children.indexOf(mark), 0, added);
}

/* ---------- the pass ---------- */

/** The lanes of a flow have their titles apart, over the connections, in the same order. */
function laneTitles(root: MarkupElement): Map<string, MarkupElement[]> {
  const lanes = [...inside(root)].filter((el) => hasClass(el, 'oak-lane'));
  const parts = [...inside(root)];
  const marks = parts.flatMap((el, i) => (hasClass(el, 'lane-title-bg') ? [[el, ...parts.slice(i + 1, i + 2).filter((next) => next.name === 'text')]] : []));
  return new Map(lanes.map((lane, i) => [attributeOf(lane, 'data-id') ?? '', marks[i] ?? []]));
}

function dressLaneTitle(root: MarkupElement, parts: MarkupElement[], look: PieceLook, box: Box | undefined): void {
  const [plate, title] = [parts.find((part) => part.name !== 'text'), parts.find((part) => part.name === 'text')];
  if (plate && title && box) {
    writeCase(title, look);
    const before = numberOf(title, 'x');
    if (isTitleOut(look)) setAttribute(plate, 'display', 'none');
    moveTitle(root, title, box, look);
    if (!isTitleOut(look)) {
      shiftText(plate, numberOf(title, 'x') - before);
      if (look.titleCase === 'plain') setAttribute(plate, 'width', String(r(widthOf(wordsOf(title), faceOf(title)) + 12)));
    }
  }
  for (const part of parts) {
    if (part.name === 'text') dressText(part, { color: inkOf(look.textColor) ?? bandInk(look), font: look.font, k: look.fontSize === undefined ? 1 : look.fontSize / faceOf(part).size });
    else addStyle(part, `fill:${cssColor(paintHex(look.titleFill) ?? '') || 'transparent'}`);
  }
}

function* inside(el: MarkupElement): Generator<MarkupElement> {
  for (const child of el.children) {
    if (!isElement(child)) continue;
    yield child;
    yield* inside(child);
  }
}

/** What a layout leaves between its boxes and the border of the drawing. */
const EDGE_ROOM = 10;

/** How far the light and the moves of the pieces go out of the frame of the drawing. */
function roomFor(dressed: readonly { box: Box; look: PieceLook }[], frame: Box): Box {
  let [left, top, right, bottom] = [frame.x, frame.y, frame.x + frame.width, frame.y + frame.height];
  for (const { box, look } of dressed) {
    const { glow = 0, shiftX = 0, shiftY = 0, scale = 1, rotate = 0 } = look;
    const cast = shadowReach(shadowPaint(look));
    top = Math.min(top, box.y - titleOver(look));
    if (glow === 0 && shiftX === 0 && shiftY === 0 && scale === 1 && rotate === 0 && Object.values(cast).every((reach) => reach === 0)) continue;
    const angle = (rotate * Math.PI) / 180;
    const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
    // Light may end at the border of the drawing, and a box that moved may not.
    const around = Math.max(glow, shiftX === 0 && shiftY === 0 && scale === 1 ? 0 : EDGE_ROOM);
    const half = { x: ((box.width * cos + box.height * sin) / 2) * scale + around, y: ((box.width * sin + box.height * cos) / 2) * scale + around };
    const [x, y] = [box.x + box.width / 2 + shiftX, box.y + box.height / 2 + shiftY];
    [left, top] = [Math.min(left, x - half.x - cast.left * scale), Math.min(top, y - half.y - cast.top * scale)];
    [right, bottom] = [Math.max(right, x + half.x + cast.right * scale), Math.max(bottom, y + half.y + cast.bottom * scale)];
  }
  return { x: Math.floor(left), y: Math.floor(top), width: Math.ceil(right) - Math.floor(left), height: Math.ceil(bottom) - Math.floor(top) };
}

const HAD_LOOK: ReadonlySet<string> = new Set(['flow', 'architecture', 'state', 'er', 'class']);
const SHADOWED: readonly string[] = ['shadow', ...SHADOW_DETAILS];
/** The keys that only a zone has here: a box of a graph has its own. */
const isWhole = (look: PieceLook): boolean => ['fill', 'stroke', 'textColor', 'font', 'fontSize', 'radius', 'line', 'dash', 'weight', 'opacity', 'fillTo', ...SHADOWED].some((key) => Object.hasOwn(look, key));

function dressAll(root: MarkupElement, type: string, looks: PieceLooks, defs: Defs, font: Font | undefined): { box: Box; look: PieceLook }[] {
  const dressed: { box: Box; look: PieceLook }[] = [];
  const titles = laneTitles(root);
  const isOld = HAD_LOOK.has(type);
  const usedClasses = type === 'chart' ? seriesColors(looks) : new Map<string, string>();
  // The list is made before anything changes: a piece keeps being the same one when it gets a layer.
  for (const el of [...inside(root)]) {
    const [id, path, index] = [attributeOf(el, 'data-id'), attributeOf(el, 'data-path'), attributeOf(el, 'data-index')];
    if (usedClasses.size > 0 && path === undefined) for (const name of classesOf(el)) if (usedClasses.has(name)) addStyle(el, `color:${usedClasses.get(name)}`);
    if (hasClass(el, 'oak-shape')) {
      const look = id === undefined ? undefined : looks[atShape(id)];
      if (look) dressBox(el, look, { type, defs, isOwn: false });
    } else if (isPiece(el)) {
      const look = (path === undefined ? undefined : (looks[atPath(path.split('.'))] ?? looks[atPath(withoutValue(path).split('.'))])) ?? (id === undefined ? undefined : looks[atId(id)]);
      if (!look) continue;
      const box = boxOfPiece(el);
      // A box of a graph was turned with its drawing, and its group says how much.
      const turned = Number(attributeOf(el, 'data-rotate') ?? 0);
      if (box) dressed.push({ box, look: turned === 0 ? look : { ...look, rotate: turned } });
      const message = [...inside(el)].find((part) => hasClass(part, 'sq-msg'));
      if (message) {
        dressLine(message, look, { type, defs, isOwn: true });
        dressLabel(message, [...ownElements(message)].filter((part) => part.name === 'text' && !isTag(part)), look, font);
        liftPlate(message, look);
        continue;
      }
      const tab = type === 'sequence' && box ? [...ownElements(el)].find((part) => hasClass(part, 'sq-tab')) : undefined;
      if (tab && box) dressTab(el, tab, box, look, defs);
      dressBox(el, look, { type, defs, isOwn: !isOld || !hasClass(el, 'oak-node') || isWhole(look) });
      if (hasClass(el, 'oak-lane') && id !== undefined) dressLaneTitle(root, titles.get(id) ?? [], look, box);
    } else if (index !== undefined && looks[atEdge(Number(index))]) {
      const look = looks[atEdge(Number(index))];
      if (!look || type === 'sequence') continue;
      if (hasClass(el, 'oak-edge')) dressLine(el, look, { type, defs, isOwn: !isOld });
      else if (hasClass(el, 'oak-elabel') || hasClass(el, 'oak-eend')) dressLabel(el, [...ownElements(el)].filter((part) => part.name === 'text'), hasClass(el, 'oak-eend') ? pick(look, ['labelColor', 'labelFont']) : look, font);
    }
  }
  return dressed;
}

/** The names and the marks of a series in the legend and beside its line take its colour too. */
function seriesColors(looks: PieceLooks): Map<string, string> {
  return new Map(
    Object.entries(looks).flatMap(([at, look]): [string, string][] => {
      const index = /^path series\.(\d+)$/.exec(at)?.[1];
      const color = paintHex(look.fill);
      return index === undefined || color === undefined ? [] : [[`ch-c${index}`, cssColor(color)]];
    }),
  );
}

/** The legend of a chart is written apart from its drawing. */
function dressLegend(legend: string, colors: ReadonlyMap<string, string>): string {
  return legend.replace(/class="[^"]*\b(ch-c\d+)\b[^"]*"/g, (attribute, name: string) => (colors.has(name) ? `${attribute} style="color:${colors.get(name)}"` : attribute));
}

/** The letter of the page, in the texts that have no other one. */
function dressPageTexts(root: MarkupElement, font: Font): void {
  const isFree = (el: MarkupElement): boolean => el.name === 'text' && !/font-family/.test(attributeOf(el, 'style') ?? '');
  for (const piece of inside(root)) {
    const box = isPiece(piece) ? boxOfPiece(piece) : undefined;
    if (box) for (const el of ownElements(piece)) if (isFree(el)) dressText(el, { font }, box);
  }
  for (const el of inside(root)) if (isFree(el)) dressText(el, { font });
}

/** The drawing with the look of its pieces, and the room that they need. */
export function withDress(drawn: RenderedDiagram, looks: PieceLooks = {}, { font }: Pick<PageLook, 'font'> = {}): RenderedDiagram {
  if (Object.keys(looks).length === 0 && font === undefined) return drawn;
  const tree = readMarkup(drawn.svg);
  const root = tree.children.filter(isElement).find(({ name }) => name === 'svg');
  const frame = viewBoxOf(drawn.svg);
  if (!root || !frame) return drawn;
  const defs = new Defs();
  const type = attributeOf(root, 'data-oak') ?? '';
  const dressed = dressAll(root, type, looks, defs, font);
  if (font !== undefined) dressPageTexts(root, font);
  const room = roomFor(dressed, frame);
  root.children.unshift(...elementsOf(defs.markup(drawn.svg)));
  const svg = reframe(writeMarkup(tree), room);
  return { ...drawn, svg, width: room.width, height: room.height, legend: type === 'chart' ? dressLegend(drawn.legend, seriesColors(looks)) : drawn.legend };
}
