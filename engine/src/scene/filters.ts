import { elementsOf, wrapChildren, type MarkupElement } from '../motion/markup.js';
import { r } from '../render/geometry.js';
import { esc } from '../render/pen.js';
import { filterSteps, mostOf, roomOf, steppedMove } from './filter-steps.js';
import type { Moves } from './moves.js';
import { edgeColor } from './outline.js';
import type { Sheet } from './sheet.js';
import type { ScenePiece } from './types.js';

/* The blur and the glow of a box or a shape. */

export const FILTER_KEYS = ['blur', 'glow'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

/** All of its group, which has a rectangle that nobody sees with the room of the most that it blurs: so pieces of any size share the same filters. */
const WHOLE = 'x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"';

const blurFilter = (id: string, blur: number): string => `<filter id="${id}" ${WHOLE}><feGaussianBlur stdDeviation="${r(blur / 2)}"/></filter>`;

/** Its light goes twice: once is too weak to be seen around a thin border. */
const glowFilter = (id: string, glow: number, color: string): string =>
  `<filter id="${id}" ${WHOLE}><feGaussianBlur in="SourceAlpha" stdDeviation="${r(glow / 2)}" result="b"/><feFlood flood-color="${esc(color)}"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

/** Puts them around what a piece draws, inside the layer that moves it. */
export function addFilters(sheet: Sheet, piece: ScenePiece, moves: Moves, own: MarkupElement): void {
  const { rest } = piece;
  for (const key of FILTER_KEYS) {
    const move = moves.get(key);
    const most = mostOf(move);
    if (!move || most === 0) continue;
    const color = edgeColor(piece);
    const filterOf = filterSteps(most, (value) => (key === 'blur' ? sheet.shared(`blur ${value}`, (id) => blurFilter(id, value)) : sheet.shared(`glow ${value} ${color}`, (id) => glowFilter(id, value, color))));
    const away = Math.hypot(mostOf(moves.get('shadowX'), rest.shadowX), mostOf(moves.get('shadowY'), rest.shadowY));
    const layer = wrapChildren(own, `oak-fx oak-${key}`);
    layer.children.unshift(...elementsOf(`<rect class="oak-fx-room" fill="none" ${roomOf(piece, most + mostOf(moves.get('shadowBlur'), rest.shadowBlur), away)}/>`));
    sheet.run([layer], steppedMove(move, filterOf), move.always);
  }
}
