import { attributeOf, classesOf, elementsOf, isElement, setAttribute, writeMarkup, type MarkupElement } from '../motion/markup.js';
import { boxAround, type Box } from '../render/geometry.js';
import { outlineLines } from '../render/geometry/outline.js';
import { bodyCast } from '../render/shadow.js';
import { rectOf } from './parts.js';
import type { ScenePiece } from './types.js';
import { hundredths } from './values.js';

/* The outline of a piece, for what follows its shape: its shadow, its rings and its light. */

const LAYERS: readonly string[] = ['oak-ground', 'oak-own', 'oak-dress', 'oak-fx', 'oak-spin', 'oak-rot'];
const isLayer = (name: string): boolean => LAYERS.includes(name) || name.startsWith('oak-shadow-');

/** The layers of a piece, from its group to the one that holds its drawing, inside all those that move it and turn it. */
export function layersOf(group: MarkupElement): MarkupElement[] {
  const next = group.children.find((child): child is MarkupElement => isElement(child) && classesOf(child).some(isLayer));
  return next ? [group, ...layersOf(next)] : [group];
}

/** The body that a layer draws, without its paint. `turn` as in `bodyCast`. */
export const outlineOf = (layer: MarkupElement, turn = ''): MarkupElement[] =>
  elementsOf(bodyCast(layer.children.filter((child) => !isElement(child) || (child.name !== 'title' && child.name !== 'defs')).map(writeMarkup).join(''), turn));

const FIGURES: readonly string[] = ['rect', 'path', 'ellipse'];

/** The figures of that outline alone; none for a piece that is only its text. */
export function figuresOf(layer: MarkupElement): MarkupElement[] {
  const figures = outlineOf(layer).filter(({ name }) => FIGURES.includes(name));
  // Its line would take the colour of a shadow.
  for (const el of figures) setAttribute(el, 'class', undefined);
  return figures;
}

const numberOf = (el: MarkupElement, name: string): number => Number(attributeOf(el, name) ?? 0);

/** The place of a figure. */
export function figureBox(el: MarkupElement): Box {
  if (el.name === 'path') return boxAround(outlineLines(attributeOf(el, 'd') ?? '').flat());
  if (el.name !== 'ellipse') return rectOf(el);
  const [cx, cy, rx, ry] = [numberOf(el, 'cx'), numberOf(el, 'cy'), numberOf(el, 'rx'), numberOf(el, 'ry')];
  return { x: cx - rx, y: cy - ry, width: rx * 2, height: ry * 2 };
}

/** The attributes of a rectangle in this place. */
export const placeOf = ({ x, y, width, height }: Box): string => `x="${hundredths(x)}" y="${hundredths(y)}" width="${hundredths(width)}" height="${hundredths(height)}"`;

/** The colour of the border of a piece, or of its line; the one of the theme when it has none. */
export function edgeColor({ role, rest, light }: ScenePiece): string {
  if (light !== undefined) return light;
  const color = role === 'node' ? rest.stroke : rest.color;
  return typeof color === 'string' && color !== 'none' ? color : 'var(--accent)';
}
