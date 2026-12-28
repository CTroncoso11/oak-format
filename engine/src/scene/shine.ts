import { elementsOf, groupOf, setAttribute, writeMarkup, type MarkupElement } from '../motion/markup.js';
import { esc } from '../render/pen.js';
import type { Channel } from './keyframes.js';
import { edgeColor, figuresOf, layersOf, placeOf } from './outline.js';
import type { Sheet } from './sheet.js';
import type { SceneBurst, ScenePiece } from './types.js';
import { hundredths } from './values.js';

/* A band of light that crosses a piece once in each round, cut by its shape. */

const NARROW = 26;
const WIDE = 90;
/** How much of the width of the piece the band is. */
const SHARE = 0.4;
/** How much of its height the band leans. */
const LEAN = 0.45;
const LEAN_MAX = 60;
/** The text under the brightest part can still be read. */
const PEAK = 0.6;

/** White in the middle and the colour of the piece at its sides, so it is also seen over a white box. */
const lightOf = (id: string, color: string): string => {
  const stop = (offset: number, paint: string, opacity: number): string => `<stop offset="${offset}" style="stop-color:${esc(paint)};stop-opacity:${opacity}"/>`;
  return `<linearGradient id="${id}">${stop(0, color, 0)}${stop(0.3, color, 0.22)}${stop(0.44, '#fff', PEAK)}${stop(0.56, '#fff', PEAK)}${stop(0.7, color, 0.22)}${stop(1, color, 0)}</linearGradient>`;
};

/** The band goes inside the group that is cut, which stays still: its shape does not go with the light. */
export function addShine(sheet: Sheet, piece: ScenePiece, group: MarkupElement, { box, startMs, overMs, always }: SceneBurst, roundMs: number): void {
  const { x, y, width, height } = box;
  if (width <= 0 || height <= 0) return;
  const layer = layersOf(group).at(-1) ?? group;
  const shape = figuresOf(layer).map(writeMarkup).join('') || `<rect ${placeOf(box)}/>`;
  const clip = sheet.shared(`shape ${shape}`, (id) => `<clipPath id="${id}">${shape}</clipPath>`);
  const color = edgeColor(piece);
  const light = sheet.shared(`light ${color}`, (id) => lightOf(id, color));
  const wide = Math.min(WIDE, Math.max(NARROW, width * SHARE));
  const lean = Math.min(LEAN_MAX, height * LEAN);
  const slope = lean / height;
  // It leans with its gradient, and its lowest corner is where the piece starts.
  const [band] = elementsOf(`<rect ${placeOf({ x: x + (y + height) * slope, y, width: wide, height })} transform="matrix(1 0 ${-slope} 1 0 0)" fill="url(#${light})" opacity="0"/>`);
  if (!band) return;
  const [totalMs, from] = always ? [overMs, 0] : [roundMs, startMs];
  const to = from + overMs;
  const time = { totalMs };
  const place = (shift: number): string => `translate:${hundredths(shift)}px 0`;
  const moves: Channel = { ...time, points: [{ atMs: from, value: place(-wide - lean) }, { atMs: to, value: place(width), ease: 'smooth' }] };
  const seen: Channel = { ...time, points: [{ atMs: 0, value: 'opacity:0' }, { atMs: from, value: 'opacity:1', ease: 'jump' }, { atMs: to, value: 'opacity:0', ease: 'jump' }] };
  sheet.rules.add(band, [moves, seen], always);
  const cut = groupOf('oak-shine', [band]);
  setAttribute(cut, 'clip-path', `url(#${clip})`);
  layer.children.push(cut);
}
