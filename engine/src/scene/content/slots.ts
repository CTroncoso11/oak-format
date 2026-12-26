import { addStyle, attributeOf, classesOf, elementsIn, readMarkup, type MarkupElement, isElement, unescapeXml } from '../../motion/markup.js';
import { SMALL, TITLE } from '../../size/arch.js';
import { SHAPE_TEXT } from '../../render/text-style.js';
import { esc } from '../../render/pen.js';
import { measure, wrap, type TextStyle } from '../../text.js';
import { textsIn } from '../parts.js';
import type { ScenePiece } from '../types.js';
import { usualText } from '../usual-look.js';

/* The texts of a piece as a place where others can go. */

/** Where the text of a slot is, and how it is written. */
export interface TextSlot {
  /** What the drawing has there; none for a subtitle that the box does not have. */
  lines: readonly MarkupElement[];
  className: string;
  style: string | undefined;
  anchor: 'start' | 'middle' | 'end';
  x: number;
  /** Base line of the first one. */
  y: number;
  pitch: number;
  letters: TextStyle;
  width: number;
  most: number;
}

const LINE_RATIO = 1.25;
const USUAL_SIZE = 12;
const PAD = 8;
/** The most that a text gets smaller to fit. */
const SMALLEST = 0.7;
const SIZES: readonly (readonly [className: string, style: TextStyle])[] = [
  ['t-title', TITLE],
  ['t-sm', SMALL],
  ['sh-t', SHAPE_TEXT],
  ['t-lbl', SHAPE_TEXT],
  ['cls-name', { size: 12.5, weight: 700 }],
  ['er-title', { size: 12.5, weight: 600 }],
];

const numberOf = (el: MarkupElement, name: string): number => Number(attributeOf(el, name) ?? 0);
const anchorOf = (el: MarkupElement): TextSlot['anchor'] => {
  const written = attributeOf(el, 'text-anchor');
  return written === 'middle' || written === 'end' ? written : 'start';
};

function lettersOf(el: MarkupElement): TextStyle {
  const classes = classesOf(el);
  const base = SIZES.find(([name]) => classes.includes(name))?.[1] ?? { size: USUAL_SIZE };
  const style = attributeOf(el, 'style') ?? '';
  const size = Number(/font-size:\s*([\d.]+)px/.exec(style)?.[1] ?? base.size);
  return { ...base, size, ...(/monospace/.test(style) ? { mono: true } : {}) };
}

/** The lines that follow the first one: of its class, at its side and one under another. */
function blockOf(texts: readonly MarkupElement[], first: MarkupElement): MarkupElement[] {
  const [name, x, size] = [attributeOf(first, 'class'), attributeOf(first, 'x'), lettersOf(first).size];
  const block = [first];
  for (const el of texts.slice(texts.indexOf(first) + 1)) {
    const step = numberOf(el, 'y') - numberOf(block.at(-1) ?? first, 'y');
    if (attributeOf(el, 'class') !== name || attributeOf(el, 'x') !== x || step <= 0 || step > size * 1.6) break;
    block.push(el);
  }
  return block;
}

const isQuiet = (el: MarkupElement): boolean => usualText(classesOf(el)).quiet === true;

function roomAt(x: number, anchor: TextSlot['anchor'], { box }: ScenePiece): number {
  const [left, right] = [x - box.x, box.x + box.width - x];
  return Math.max(1, (anchor === 'middle' ? Math.min(left, right) * 2 : anchor === 'end' ? left : right) - (anchor === 'middle' ? PAD * 2 : PAD));
}

function slotFrom(lines: readonly MarkupElement[], first: MarkupElement, piece: ScenePiece): TextSlot {
  const [x, y, anchor, letters] = [numberOf(first, 'x'), numberOf(first, 'y'), anchorOf(first), lettersOf(first)];
  const pitch = lines.length > 1 ? (numberOf(lines.at(-1) ?? first, 'y') - y) / (lines.length - 1) : letters.size * LINE_RATIO;
  const fits = piece.role === 'shape' ? Math.floor((piece.box.y + piece.box.height - y) / pitch) + 1 : 0;
  return { lines, className: attributeOf(first, 'class') ?? '', style: attributeOf(first, 'style'), anchor, x, y, pitch, letters, width: roomAt(x, anchor, piece), most: Math.max(1, lines.length, fits) };
}

/** Under the title, as the others have it. */
function missingSubtitle(title: TextSlot, piece: ScenePiece): TextSlot {
  const isWhite = title.className.includes('t-white');
  return { ...title, lines: [], className: isWhite ? 't-sm t-white' : 't-sm', style: undefined, y: title.y + (title.lines.length - 1) * title.pitch + SMALL.size * 1.4, pitch: SMALL.size * LINE_RATIO, letters: SMALL, width: roomAt(title.x, title.anchor, piece), most: 1 };
}

export function textSlot(group: MarkupElement, name: string, piece: ScenePiece): TextSlot | undefined {
  const texts = textsIn(group);
  const title = texts.find((el) => !isQuiet(el)) ?? texts[0];
  if (!title) return undefined;
  const block = blockOf(texts, title);
  const own = slotFrom(block, title, piece);
  if (name !== 'subtitle') return own;
  const under = texts.find((el) => isQuiet(el) && !block.includes(el));
  return under ? slotFrom(blockOf(texts, under), under, piece) : missingSubtitle(own, piece);
}

const plainText = (el: MarkupElement): string => el.children.map((child) => (isElement(child) ? plainText(child) : unescapeXml(child))).join('');
export const writtenIn = ({ lines }: TextSlot): string => lines.map(plainText).join(' ').replace(/\s+/g, ' ').trim();

/** What goes in the slot: its lines, and how much smaller they are. */
export interface Fitted {
  lines: string[];
  k: number;
  y: number;
}

function cutTo(text: string, width: number, style: TextStyle): string {
  if (measure(text, style) <= width) return text;
  let letters = [...text];
  while (letters.length > 1 && measure(`${letters.join('')}…`, style) > width) letters = letters.slice(0, -1);
  return `${letters.join('').trimEnd()}…`;
}

export function fitText(slot: TextSlot, text: string): Fitted {
  const { width, letters, most, anchor, pitch } = slot;
  const wrapped = most > 1 ? wrap(text, width, letters) : [text];
  const lines = wrapped.length > most ? [...wrapped.slice(0, most - 1), wrapped.slice(most - 1).join(' ')] : wrapped;
  const widest = Math.max(1, ...lines.map((line) => measure(line, letters)));
  const k = Math.max(SMALLEST, Math.min(1, width / widest));
  const style = { ...letters, size: letters.size * k };
  // A text in the middle of its figure stays in the middle.
  const shift = anchor === 'middle' && slot.lines.length > 0 ? ((slot.lines.length - lines.length) * pitch) / 2 : 0;
  return { lines: lines.map((line) => cutTo(line, width, style)), k, y: slot.y + shift };
}

const tenths = (v: number): number => Math.round(v * 10) / 10;

/** An empty text of this slot, to put letters or lines inside. */
export function textElement({ className, style, anchor, letters }: TextSlot, inside: string, attributes: string, k = 1): MarkupElement {
  const [el] = readMarkup(`<text ${attributes} class="${esc(className)}"${anchor === 'start' ? '' : ` text-anchor="${anchor}"`}${style ? ` style="${esc(style)}"` : ''}>${inside}</text>`).children.filter(isElement);
  if (!el) throw new Error('a text without an element');
  if (k < 1) addStyle(el, `font-size:${tenths(letters.size * k)}px`);
  return el;
}

export function textLines(slot: TextSlot, text: string): MarkupElement[] {
  const { lines, k, y } = fitText(slot, text);
  return lines.map((line, i) => textElement(slot, esc(line), `x="${tenths(slot.x)}" y="${tenths(y + i * slot.pitch)}"`, k));
}

/** The part of a drawing that follows the data. */
export const dataSlot = (group: MarkupElement, name: string): MarkupElement | undefined => [...elementsIn(group)].find((el) => attributeOf(el, 'data-slot') === name);
