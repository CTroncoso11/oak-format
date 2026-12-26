import { BLUR_STEPS } from '../model/limits.js';
import { addStyle, attributeOf, elementsIn, groupOf, hasClass, isElement, readMarkup, setAttribute, writeMarkup, type MarkupElement } from '../motion/markup.js';
import { center, r } from '../render/geometry.js';
import { bodyCast, shadeOf } from '../render/shadow.js';
import type { Move, Moves } from './moves.js';
import { childWith } from './parts.js';
import type { Sheet } from './sheet.js';
import type { ScenePiece } from './types.js';
import { easeAt } from './easing.js';
import { mix } from './values.js';

/*
 * A shadow that moves. The one of the theme is a filter with its numbers inside, which CSS cannot change little by little, and WebKit
 * does not draw `drop-shadow()` inside an SVG. Here it is a copy of the body with the colour of the shadow: its place, its colour and
 * its opacity move as those of any element, and its blur goes by steps between filters.
 */

const NUMBERS = ['shadowX', 'shadowY', 'shadowBlur', 'shadowOpacity'] as const;
export const SHADOW_PROPERTIES = ['shadowColor', ...NUMBERS] as const;

/** The fewest pixels between two steps of a blur. */
const BLUR_STEP = 0.5;
/** How many times a stretch is looked at to find where its blur changes. */
const LOOKS = 48;
const REACH = 1.5;
const EDGE = 8;

const numberOf = (value: unknown): number => (typeof value === 'number' ? value : 0);
const mostOf = (move: Move | undefined, still: unknown): number =>
  Math.max(Math.abs(numberOf(still)), ...(move?.points ?? []).map(({ value }) => Math.abs(numberOf(value))));

/** The place where a filter or a mask of a piece works, with its turn, what a blur adds and how far the shadow goes. */
function roomOf({ box }: ScenePiece, blur: number, away = 0): string {
  const c = center(box);
  const half = Math.hypot(box.width, box.height) / 2 + blur * REACH + away + EDGE;
  return `x="${r(c.x - half)}" y="${r(c.y - half)}" width="${r(half * 2)}" height="${r(half * 2)}"`;
}

/** The opacity of a shadow by name is the one of the theme, unless the file writes a number for this piece. */
const opacityIn =
  ({ look }: ScenePiece) =>
  (value: unknown): string =>
    (look.shadowOpacity === undefined ? shadeOf(value) : undefined) ?? String(value);

const element = (markup: string): MarkupElement[] => readMarkup(markup).children.filter(isElement);

/** What casts it, without its paint: the copy that the drawing has, or a new one. */
function copiesOf(within: MarkupElement, cast: MarkupElement | undefined): MarkupElement[] {
  const known = cast?.children.filter((child): child is MarkupElement => isElement(child) && child.name !== 'defs' && !hasClass(child, 'oak-cast-room'));
  if (known && known.length > 0) return known;
  const turned = childWith(within, 'oak-rot');
  const drawing = (turned ?? within).children.filter((child) => !isElement(child) || (child.name !== 'title' && child.name !== 'defs'));
  return element(bodyCast(drawing.map(writeMarkup).join(''), (turned && attributeOf(turned, 'transform')) ?? ''));
}

function blurFilters(sheet: Sheet, piece: ScenePiece, most: number): (blur: number) => string {
  const step = Math.max(BLUR_STEP, most / BLUR_STEPS);
  const known = new Map<number, string>();
  const room = roomOf(piece, most);
  return (blur) => {
    const level = Math.round(Math.max(0, blur) / step);
    if (level === 0) return 'filter:none';
    const id = known.get(level) ?? sheet.newId();
    if (!known.has(level)) sheet.defs.push(...element(`<filter id="${id}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" ${room}><feGaussianBlur stdDeviation="${r((level * step) / 2)}"/></filter>`));
    known.set(level, id);
    return `filter:url(#${id})`;
  };
}

/** A blur as changes at once, one for each step that it goes through. */
function steps({ points, totalMs, always }: Move, filterOf: (blur: number) => string): { points: { atMs: number; value: string; ease: 'jump' }[]; totalMs: number; always: boolean } {
  const out: { atMs: number; value: string; ease: 'jump' }[] = [];
  const add = (atMs: number, blur: number): void => {
    const value = filterOf(blur);
    if (out.at(-1)?.value !== value) out.push({ atMs, value, ease: 'jump' });
  };
  points.forEach(({ atMs, value, ease = 'smooth' }, i) => {
    const before = points[i - 1];
    if (before && ease !== 'jump' && before.value !== value) {
      for (let k = 1; k < LOOKS; k++) add(before.atMs + ((atMs - before.atMs) * k) / LOOKS, numberOf(mix(before.value, value, easeAt(ease, k / LOOKS))));
    }
    add(atMs, numberOf(value));
  });
  return { points: out, totalMs, always };
}

/** A body that lets see what is under it does not show its shadow inside. */
function cutInside(sheet: Sheet, room: string, copies: MarkupElement, holder: MarkupElement): MarkupElement {
  const id = sheet.newId();
  const [mask] = element(`<mask id="${id}" maskUnits="userSpaceOnUse" ${room}><rect ${room} fill="#fff"/></mask>`);
  const [hole] = element(writeMarkup(copies));
  // WebKit cuts what a mask holds at the box of its children, which does not count their blur.
  holder.children.unshift(...element(`<rect class="oak-cast-room" fill="none" ${room}/>`));
  if (mask && hole) {
    addStyle(hole, 'fill:#000;stroke:none');
    mask.children.push(hole);
    sheet.defs.push(mask);
    setAttribute(holder, 'mask', `url(#${id})`);
  }
  return hole ?? copies;
}

/**
 * Puts a shadow that moves under the drawing that `within` holds, in place of the one it may have. Gives the copies of the body that
 * turn and change with it.
 */
export function castMoving(sheet: Sheet, piece: ScenePiece, moves: Moves, within: MarkupElement, isOpaque: boolean): MarkupElement[] {
  const { rest } = piece;
  const old = childWith(within, 'oak-cast');
  const copies = groupOf('oak-spin', copiesOf(within, old));
  for (const el of elementsIn(copies)) if (el.name === 'text' || hasClass(el, 'oak-cast-line')) addStyle(el, el.name === 'text' ? 'fill:inherit;stroke:none' : 'stroke:inherit');
  const [x, y] = [moves.get('shadowX'), moves.get('shadowY')];
  // One copy for each side: they may move at different moments.
  const inner = groupOf('oak-cast-y', [copies]);
  const cast = groupOf('oak-cast', [inner]);
  const blur = mostOf(moves.get('shadowBlur'), rest.shadowBlur);
  const filterOf = blurFilters(sheet, piece, blur);
  addStyle(cast, `filter:none;translate:${numberOf(rest.shadowX)}px 0`);
  addStyle(inner, `translate:0 ${numberOf(rest.shadowY)}px;${filterOf(numberOf(rest.shadowBlur))}`);
  sheet.play([cast], x, (value) => `translate:${String(value)}px 0`);
  sheet.play([inner], y, (value) => `translate:0 ${String(value)}px`);
  const opacity = moves.get('shadowOpacity');
  const seenOpacity = opacityIn(piece);
  sheet.show([cast], rest.shadowOpacity, opacity, (value) => `opacity:${seenOpacity(value)}`);
  sheet.show([cast], rest.shadowColor, moves.get('shadowColor'), (value) => `fill:${String(value)};stroke:${String(value)}`);
  const blurring = moves.get('shadowBlur');
  if (blurring) {
    const { points, totalMs, always } = steps(blurring, filterOf);
    sheet.run([inner], { points, totalMs }, always);
  }
  const outside = within.children.filter((child) => isElement(child) && child.name === 'title');
  const holder = isOpaque ? cast : groupOf('oak-cast-out', [cast]);
  within.children = [...outside, holder, ...within.children.filter((child) => child !== old && !outside.includes(child))];
  if (isOpaque) return [copies];
  const away = Math.hypot(mostOf(x, rest.shadowX), mostOf(y, rest.shadowY));
  return [copies, cutInside(sheet, roomOf(piece, blur, away), copies, holder)];
}
