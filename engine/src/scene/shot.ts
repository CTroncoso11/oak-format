import { addStyle, groupOf, isElement, readMarkup, setAttribute, type MarkupElement } from '../motion/markup.js';
import type { Sheet } from './sheet.js';
import type { CameraPoint, SceneCamera } from './types.js';

/* The camera of the actions, as a group that grows and moves inside the frame of the drawing. */

const hundredths = (v: number): number => Math.round(v * 100) / 100 || 0;
const declared = ({ view: { x, y, scale } }: CameraPoint): string => `transform:translate(${hundredths(x)}px,${hundredths(y)}px) scale(${Math.round(scale * 1e4) / 1e4})`;

/** Wraps what is drawn; the rules, the definitions and the backdrop stay out. */
export function addCamera(sheet: Sheet, drawing: MarkupElement, from: number, { frame, points, cuts }: SceneCamera, totalMs: number): void {
  const inside = groupOf('oak-shot', drawing.children.slice(from));
  addStyle(inside, 'transform-box:view-box;transform-origin:0 0');
  const play = (to: Sheet, list: readonly CameraPoint[]): void => to.run([inside], { totalMs, points: list.map((point) => ({ atMs: point.atMs, value: declared(point), ease: point.ease })) });
  play(sheet, points);
  play(sheet.calm, cuts);
  const id = sheet.newId();
  // What goes out of the frame is not seen, also in a page that shows what is around a drawing.
  sheet.defs.push(...readMarkup(`<clipPath id="${id}"><rect x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}"/></clipPath>`).children.filter(isElement));
  const stage = groupOf('oak-shot-stage', [inside]);
  setAttribute(stage, 'clip-path', `url(#${id})`);
  drawing.children = [...drawing.children.slice(0, from), stage];
}
