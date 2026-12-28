import { addStyle, attributeOf, elementsOf, groupOf, hasClass, setAttribute, writeMarkup, type MarkupElement } from '../motion/markup.js';
import { unionBox } from '../render/chart-common.js';
import { center, type Box } from '../render/geometry.js';
import type { Channel } from './keyframes.js';
import { edgeColor, figureBox, figuresOf, layersOf, placeOf } from './outline.js';
import type { Sheet } from './sheet.js';
import type { SceneBurst, ScenePiece } from './types.js';
import { hundredths } from './values.js';

/* The rings that go out from a piece, each one with its shape. */

/** How far a ring goes. */
const REACH = 26;
const WIDTH = 2.5;
export const RING_ROOM = REACH + WIDTH / 2;
const SEEN = 0.8;
/** How much of the life of a ring passes until the next one leaves. */
const GAP = 0.3;
/** The point of a line where its ring starts. */
const DOT = 4;

const px = (value: number): string => `${hundredths(value)}px`;

/** What makes a figure this many pixels bigger to each side. A path has no numbers for its sides, so it grows with `whole`, the box of all the outline. */
function growing(el: MarkupElement, whole: Box): (by: number) => string {
  const { x, y, width, height } = el.name === 'path' ? whole : figureBox(el);
  const numberIn = (name: string): number => Number(attributeOf(el, name) ?? 0);
  if (el.name === 'rect') {
    const corner = numberIn('rx');
    return (by) => `x:${px(x - by)};y:${px(y - by)};width:${px(width + by * 2)};height:${px(height + by * 2)};rx:${px(corner + by)}`;
  }
  if (el.name === 'ellipse') return (by) => `rx:${px(width / 2 + by)};ry:${px(height / 2 + by)}`;
  const c = center({ x, y, width, height });
  addStyle(el, `transform-origin:${px(c.x)} ${px(c.y)}`);
  setAttribute(el, 'vector-effect', 'non-scaling-stroke');
  const side = (length: number, by: number): number => (length > 0 ? hundredths((length + by * 2) / length) : 1);
  return (by) => `scale:${side(width, by)} ${side(height, by)}`;
}

function ringOf(figures: readonly MarkupElement[], color: string): MarkupElement {
  const ring = groupOf('oak-ripple', [...figures]);
  for (const [name, value] of [['fill', 'none'], ['stroke', color], ['stroke-width', String(WIDTH)], ['opacity', '0']] as const) setAttribute(ring, name, value);
  return ring;
}

/** The rings of one play all leave and end inside it; those of an animation that never stops follow each other at the same distance. */
function moveRing(sheet: Sheet, ring: MarkupElement, figures: readonly MarkupElement[], { box, ripple: count = 1, overMs, startMs, always }: SceneBurst, i: number, roundMs: number): void {
  const lifeMs = always ? overMs : overMs / (1 + (count - 1) * GAP);
  const from = always ? 0 : startMs + i * lifeMs * GAP;
  const to = from + lifeMs;
  const time: Pick<Channel, 'totalMs' | 'delayMs'> = always ? { totalMs: overMs, delayMs: -(i * overMs) / count } : { totalMs: roundMs };
  sheet.rules.add(ring, [{ ...time, points: [{ atMs: 0, value: 'opacity:0' }, { atMs: from, value: `opacity:${SEEN}`, ease: 'jump' }, { atMs: to, value: 'opacity:0', ease: 'linear' }] }], always);
  const whole = unionBox(figures.map(figureBox)) ?? box;
  for (const el of figures) {
    const sizeAt = growing(el, whole);
    sheet.rules.add(el, [{ ...time, points: [{ atMs: from, value: sizeAt(0) }, { atMs: to, value: sizeAt(REACH), ease: 'out' }] }], always);
  }
}

/** Puts the rings under a box, where they move and turn with it, but out of its blur and its glow. */
function placeRings(sheet: Sheet, layers: readonly MarkupElement[], inner: MarkupElement, rings: MarkupElement): void {
  const filtered = layers.findIndex((layer) => hasClass(layer, 'oak-fx'));
  const holder = layers[filtered - 1];
  if (!holder) {
    inner.children.unshift(rings);
    return;
  }
  const turns = layers.slice(filtered).filter((layer) => hasClass(layer, 'oak-spin') || hasClass(layer, 'oak-rot'));
  const turned = turns.reduceRight((inside, layer) => {
    const copy: MarkupElement = { ...layer, children: [inside] };
    sheet.rules.follow(layer, copy);
    return copy;
  }, rings);
  holder.children.unshift(turned);
}

/** `group`: the one of a box. The rings of a line start in its middle and go over all the drawing. */
export function addRipples(sheet: Sheet, drawing: MarkupElement, piece: ScenePiece, group: MarkupElement | undefined, burst: SceneBurst, roundMs: number): void {
  const { ripple = 0, box } = burst;
  if (ripple === 0) return;
  const layers = group ? layersOf(group) : [];
  const inner = layers.at(-1);
  const own = inner ? figuresOf(inner).map(writeMarkup).join('') : '';
  const c = center(box);
  const outline = own || (inner ? `<rect ${placeOf(box)}/>` : `<ellipse cx="${hundredths(c.x)}" cy="${hundredths(c.y)}" rx="${DOT}" ry="${DOT}"/>`);
  const rings = groupOf('oak-ripples', Array.from({ length: ripple }, (_, i) => {
    const figures = elementsOf(outline);
    const ring = ringOf(figures, edgeColor(piece));
    moveRing(sheet, ring, figures, burst, i, roundMs);
    return ring;
  }));
  if (inner) placeRings(sheet, layers, inner, rings);
  else drawing.children.push(rings);
}
