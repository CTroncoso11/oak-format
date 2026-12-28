import { addStyle, attributeOf, elementsIn, elementsOf, groupOf, hasClass, isElement, setAttribute, writeMarkup, type MarkupElement } from '../motion/markup.js';
import { r } from '../render/geometry.js';
import { shadeOf } from '../render/shadow.js';
import { filterSteps, mostOf, numberOf, roomOf, steppedMove } from './filter-steps.js';
import type { Moves } from './moves.js';
import { outlineOf } from './outline.js';
import { childWith } from './parts.js';
import type { Sheet } from './sheet.js';
import type { ScenePiece } from './types.js';

/*
 * A shadow that moves. The one of the theme is a filter with its numbers inside, which CSS cannot change little by little, and WebKit
 * does not draw `drop-shadow()` inside an SVG. Here it is a copy of the body with the colour of the shadow: its place, its colour and
 * its opacity move as those of any element, and its blur goes by steps between filters.
 */

const NUMBERS = ['shadowX', 'shadowY', 'shadowBlur', 'shadowOpacity'] as const;
export const SHADOW_PROPERTIES = ['shadowColor', ...NUMBERS] as const;

/** The opacity of a shadow by name is the one of the theme, unless the file writes a number for this piece. */
const opacityIn =
  ({ look }: ScenePiece) =>
  (value: unknown): string =>
    (look.shadowOpacity === undefined ? shadeOf(value) : undefined) ?? String(value);

/** What casts it, without its paint: the copy that the drawing has, or a new one. */
function copiesOf(within: MarkupElement, cast: MarkupElement | undefined): MarkupElement[] {
  const known = cast?.children.filter((child): child is MarkupElement => isElement(child) && child.name !== 'defs' && !hasClass(child, 'oak-cast-room'));
  if (known && known.length > 0) return known;
  const turned = childWith(within, 'oak-rot');
  return outlineOf(turned ?? within, turned && attributeOf(turned, 'transform'));
}

/** The filters of the blurs of a shadow, which are of the place of its piece. */
function blurFilters(sheet: Sheet, piece: ScenePiece, most: number): (blur: number) => string {
  const room = roomOf(piece, most);
  return filterSteps(most, (blur) => {
    const id = sheet.newId();
    sheet.defs.push(...elementsOf(`<filter id="${id}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" ${room}><feGaussianBlur stdDeviation="${r(blur / 2)}"/></filter>`));
    return id;
  });
}

/** A body that lets see what is under it does not show its shadow inside. */
function cutInside(sheet: Sheet, room: string, copies: MarkupElement, holder: MarkupElement): MarkupElement {
  const id = sheet.newId();
  const [mask] = elementsOf(`<mask id="${id}" maskUnits="userSpaceOnUse" ${room}><rect ${room} fill="#fff"/></mask>`);
  const [hole] = elementsOf(writeMarkup(copies));
  // WebKit cuts what a mask holds at the box of its children, which does not count their blur.
  holder.children.unshift(...elementsOf(`<rect class="oak-cast-room" fill="none" ${room}/>`));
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
  if (blurring) sheet.run([inner], steppedMove(blurring, filterOf), blurring.always);
  const outside = within.children.filter((child) => isElement(child) && child.name === 'title');
  const holder = isOpaque ? cast : groupOf('oak-cast-out', [cast]);
  within.children = [...outside, holder, ...within.children.filter((child) => child !== old && !outside.includes(child))];
  if (isOpaque) return [copies];
  const away = Math.hypot(mostOf(x, rest.shadowX), mostOf(y, rest.shadowY));
  return [copies, cutInside(sheet, roomOf(piece, blur, away), copies, holder)];
}
