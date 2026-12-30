import { attributeOf, classesOf, elementsIn, type MarkupElement } from '../motion/markup.js';
import { inkOn } from '../render/gradient.js';
import { MARK_COLORS } from '../render/dress.js';
import { INK_HEX } from '../render/text-style.js';
import { HEX_COLOR, cssColor } from '../specs/color.js';
import type { Moves } from './moves.js';
import { bodyParts, textsIn } from './parts.js';
import type { Sheet } from './sheet.js';
import { themeLook } from './theme-look.js';
import type { ScenePiece, SceneValue } from './types.js';

/* What an animation paints in a piece of a type without boxes: a bar, a commit, a task, a control of a screen. */

/** What has the colour of a series or of a branch, and gives it to all that is in it, with the bars that a series has inside. */
const tinted = (group: MarkupElement): MarkupElement[] => [group, ...elementsIn(group)].filter((el) => classesOf(el).some((name) => MARK_COLORS.test(name)));

/** Whether a text is written on the body, and then it has to read over its colour. */
function isOn(body: MarkupElement | undefined, { box }: ScenePiece, el: MarkupElement): boolean {
  if (!body) return false;
  const [x, y] = [Number(attributeOf(el, 'x')), Number(attributeOf(el, 'y'))];
  const inside = (at: number, from: number, size: number): boolean => at >= from && at <= from + size;
  return inside(x, box.x, box.width) && inside(y, box.y, box.height);
}

export function paintMark(sheet: Sheet, piece: ScenePiece, moves: Moves, group: MarkupElement): void {
  const { look } = piece;
  const fill = moves.get('fill');
  const marks = tinted(group);
  const { fill: bodies } = bodyParts(group);
  // Each slice of a pie starts from its own colour.
  for (const el of marks) sheet.play([el], fill, (value) => `color:${cssColor(String((value === piece.rest.fill && look.fill === undefined ? themeLook(classesOf(el)).color : undefined) ?? value))}`);
  if (marks.length === 0) sheet.play(bodies, fill, (value) => `fill:${cssColor(String(value))}`);
  const ink = moves.get('textColor');
  for (const el of textsIn(group)) {
    if (ink) sheet.play([el], ink, (value) => `fill:${String(value)}`);
    else if (marks.length === 0 && look.textColor === undefined && isOn(bodies[0], piece, el)) {
      const usual = themeLook(classesOf(el)).fill ?? 'var(--ink)';
      const over = (value: SceneValue): string => (HEX_COLOR.test(String(value)) && value !== piece.rest.fill ? INK_HEX[inkOn(String(value))] : usual);
      sheet.play([el], fill, (value) => `fill:${over(value)}`);
    }
  }
}
