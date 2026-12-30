import type { PieceLook } from '../specs/dress.js';
import { leftCut } from './figures.js';
import type { Box, Point } from './geometry.js';

/* Where the title of what goes around others is written. The drawing puts it inside, and `titlePlace` takes it to the border or above. */

type Titled = Pick<PieceLook, 'titlePlace' | 'figure' | 'radius'>;

/** What a title above its zone takes over it, and one on the border. */
export const ABOVE_ROOM = 20;
const BORDER_ROOM = 8;
const LIFT = 7;
/** What a text keeps from the outline at its left. */
const SIDE = 4;

export const isTitleOut = (look: Titled | undefined): boolean => look?.titlePlace === 'border' || look?.titlePlace === 'above';
/** What the title of a zone takes over its box. */
export const titleOver = (look: Titled | undefined): number => (look?.titlePlace === 'above' ? ABOVE_ROOM : look?.titlePlace === 'border' ? BORDER_ROOM : 0);

/** How far the outline of a zone is from the left of its box, `depth` pixels under its top. */
export const cutOf = ({ figure, radius }: Titled, box: Box, depth: number): number => leftCut(figure ?? 'rect', box, radius, depth);

/** Where a title starts: `usual` is its place when nothing changes it, and `size` the one of its letter. */
export function titleSpot(look: Titled, box: Box, usual: Point, size: number): Point {
  const cut = cutOf(look, box, 0);
  if (look.titlePlace === 'above') return { x: box.x + Math.max(SIDE, cut), y: box.y - LIFT };
  if (look.titlePlace === 'border') return { x: box.x + Math.max(18, cut + 2 * SIDE), y: box.y + 0.35 * size };
  return { x: Math.max(usual.x, box.x + cutOf(look, box, usual.y - box.y - size * 0.8) + SIDE), y: usual.y };
}

/** The room of a title, which the lines keep off. */
export function titleBox(look: Titled | undefined, box: Box, width: number): Box {
  const inside = { x: box.x + 14, y: box.y + 6, width, height: 14 };
  if (!isTitleOut(look) || !look) return inside;
  const { x, y } = titleSpot(look, box, inside, 10);
  return { x: x - SIDE, y: y - 11, width: width + 2 * SIDE, height: 15 };
}
