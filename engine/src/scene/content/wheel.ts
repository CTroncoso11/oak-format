import { addStyle, groupOf, isElement, readMarkup, type MarkupElement } from '../../motion/markup.js';
import { esc } from '../../render/pen.js';
import { measure } from '../../text.js';
import type { SceneEase } from '../types.js';
import { fitText, textElement, type TextSlot } from './slots.js';

/* The digits that turn like those of an old counter. */

/** From one digit to the next one, over the size of the letters. */
const STEP = 1.08;
const TURNS = 10;
/** The columns do not go together: each one gives up to this many turns more than the one before. */
const SPREAD = 3;

const isDigit = (letter: string): boolean => /^\d$/.test(letter);
const hundredths = (v: number): number => Math.round(v * 100) / 100 || 0;

export interface Column {
  el: MarkupElement;
  /** How far up it goes until its last digit. */
  shift: number;
}

export interface Wheel {
  group: MarkupElement;
  columns: Column[];
}

/** The digit that each place of `text` starts from, counted from its end as in a sum. */
function startDigits(from: string, text: string): number[] {
  const known = [...from].filter(isDigit).reverse();
  let place = 0;
  return [...text]
    .reverse()
    .map((letter) => (isDigit(letter) ? Number(known[place++] ?? 0) : 0))
    .reverse();
}

export function wheelOf(slot: TextSlot, from: string, text: string, clipId: string): Wheel {
  const { k, y } = fitText({ ...slot, most: 1 }, text);
  const letters = { ...slot.letters, size: slot.letters.size * k };
  const { size } = letters;
  const width = measure(text, letters);
  const left = slot.x - (slot.anchor === 'middle' ? width / 2 : slot.anchor === 'end' ? width : 0);
  const own: TextSlot = { ...slot, anchor: 'start' };
  const starts = startDigits(from, text);
  let x = left;
  let order = 0;
  const columns: Column[] = [];
  const children = [...text].map((letter, i) => {
    const at = x;
    x += measure(letter, letters);
    if (!isDigit(letter)) return textElement(own, esc(letter), `x="${hundredths(at)}" y="${hundredths(y)}" xml:space="preserve"`, k);
    const start = starts[i] ?? 0;
    const turns = TURNS * (1 + (order++ % SPREAD)) + ((Number(letter) - start + 10) % 10);
    const digits = Array.from({ length: turns + 1 }, (_, n) => `<tspan x="${hundredths(at)}" y="${hundredths(y + n * size * STEP)}">${(start + n) % 10}</tspan>`).join('');
    const el = groupOf('oak-wheel', [textElement(own, digits, '', k)]);
    const shift = hundredths(turns * size * STEP);
    addStyle(el, `translate:0 -${shift}px`);
    columns.push({ el, shift });
    return el;
  });
  const [clip] = readMarkup(`<clipPath id="${clipId}"><rect x="${hundredths(left - 4)}" y="${hundredths(y - size * 0.84)}" width="${hundredths(width + 8)}" height="${hundredths(size * 1.06)}"/></clipPath>`).children.filter(isElement);
  const window: MarkupElement = { ...groupOf('', children), open: `<g clip-path="url(#${clipId})">` };
  return { group: groupOf('oak-count', [...(clip ? [clip] : []), window]), columns };
}

export const WHEEL_EASE: SceneEase = 'out';
