import { addStyle, groupOf, isElement, readMarkup, setAttribute, type MarkupElement } from '../motion/markup.js';
import { esc } from '../render/pen.js';
import { FONT_STACK, INK_HEX } from '../render/text-style.js';
import { inkOn } from '../render/gradient.js';
import { isHexColor } from '../specs/color.js';
import { CARD } from './cards.js';
import type { Channel } from './keyframes.js';
import type { Sheet } from './sheet.js';
import type { CardLine, CardLook, SceneCard } from './types.js';

/* The card of a packet as it is drawn, with its corner in 0,0. */

const RADIUS = 6;
const OPEN_MS = 260;
const CLOSE_MS = 150;
const SMALL = 0.82;
/** Each mark has a sign and a colour, which are those of the theme. */
const MARKS = { new: ['+', '--ok'], other: ['~', '--prop'], gone: ['−', '--risk'] } as const satisfies Record<NonNullable<CardLine['mark']>, readonly [string, string]>;

export const letters = (size: number, fill: string, more = ''): string => `font-family:${FONT_STACK.mono};font-size:${size}px;fill:${fill}${more}`;
export const text = (x: number, y: number, content: string, style: string): string => `<text x="${x}" y="${y}" xml:space="preserve" style="${esc(style)}">${esc(content)}</text>`;

function lineMarkup({ kind, text: content, mark }: CardLine, i: number, width: number): string {
  const top = CARD.head + CARD.pad / 2 + i * CARD.line;
  const y = top + CARD.line * 0.75;
  if (kind === 'header') return text(CARD.pad, y, content, letters(CARD.small.size, 'var(--muted)'));
  const x = CARD.pad + (kind === 'field' ? CARD.sign : 0);
  if (!mark) return text(x, y, content, letters(CARD.text.size, 'var(--ink)'));
  const [sign, color] = MARKS[mark];
  const back = `<rect x="1" y="${top}" width="${width - 2}" height="${CARD.line}" style="fill:var(${color}-soft)"/>`;
  return back + text(CARD.pad - 2, y, sign, letters(CARD.text.size, `var(${color})`, ';font-weight:700')) + text(x, y, content, letters(CARD.text.size, `var(${color})`, mark === 'gone' ? ';text-decoration:line-through' : ''));
}

export function cardMarkup({ title, color = 'var(--ink)', lines }: CardLook, width: number, height: number): string {
  const ink = isHexColor(color) ? INK_HEX[inkOn(color)] : 'var(--paper)';
  const [w, h, r] = [width, CARD.head, RADIUS];
  const band = lines.length === 0 ? '' : `<path d="M0 ${h}V${r}Q0 0 ${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h}Z" style="fill:${esc(color)}"/>`;
  const body = `<rect width="${w}" height="${height}" rx="${r}" style="fill:${lines.length === 0 ? esc(color) : 'var(--surface)'};stroke:${esc(color)};stroke-width:1.5"/>`;
  return body + band + text(CARD.pad, h * 0.68, title, letters(CARD.text.size, ink)) + lines.map((line, i) => lineMarkup(line, i, width)).join('');
}

/** From the packet, in 0,0, to the nearest side of its card. */
function linkMarkup({ x, y, width, height }: SceneCard): string {
  const [toX, toY] = [Math.min(Math.max(0, x), x + width), Math.min(Math.max(0, y), y + height)];
  return `<path d="M0 0L${Math.round(toX)} ${Math.round(toY)}" style="fill:none;stroke:var(--ink);stroke-width:1.5;stroke-dasharray:2 4"/>`;
}

const elements = (markup: string): MarkupElement[] => readMarkup(markup).children.filter(isElement);

function hidden(className: string, children: MarkupElement[]): MarkupElement {
  const el = groupOf(className, children);
  setAttribute(el, 'opacity', '0');
  return el;
}

/** Seen from one instant to another; without the second one, until the round ends. */
export function windowChannel(fromMs: number, toMs: number | undefined, totalMs: number): Channel {
  const isFirst = fromMs <= 0;
  return {
    totalMs,
    points: [
      { atMs: 0, value: isFirst ? 'opacity:1' : 'opacity:0' },
      ...(isFirst ? [] : [{ atMs: fromMs, value: 'opacity:1', ease: 'jump' as const }]),
      ...(toMs === undefined ? [] : [{ atMs: toMs, value: 'opacity:0', ease: 'jump' as const }]),
    ],
  };
}

/** `move`: where the packet is, for the whole round. */
export function cardGroup(sheet: Sheet, card: SceneCard, move: Channel, totalMs: number): MarkupElement {
  const { x, y, width, height, openMs, closeMs, looks } = card;
  const seen = looks.map(({ look, atMs }, i) => {
    const el = groupOf('oak-card-look', elements(cardMarkup(look, width, height)));
    if (looks.length > 1) {
      if (i > 0) setAttribute(el, 'opacity', '0');
      sheet.run([el], windowChannel(i === 0 ? 0 : atMs, looks[i + 1]?.atMs, totalMs));
    }
    return el;
  });
  const placed = groupOf('oak-card', seen);
  setAttribute(placed, 'transform', `translate(${x} ${y})`);
  const inner = groupOf('oak-card-in', [...elements(linkMarkup(card)), placed]);
  addStyle(inner, 'transform-origin:0 0');
  const openedMs = Math.min(closeMs, openMs + OPEN_MS);
  sheet.run([inner], { totalMs, points: [{ atMs: 0, value: `scale:${SMALL}` }, { atMs: openMs, value: `scale:${SMALL}`, ease: 'linear' }, { atMs: openedMs, value: 'scale:1', ease: 'back' }] });
  const el = hidden('oak-card-at', [inner]);
  const goneMs = Math.max(openedMs, closeMs - CLOSE_MS);
  const fades: Channel['points'] = [{ atMs: 0, value: 'opacity:0' }, { atMs: openMs, value: 'opacity:0', ease: 'linear' }, { atMs: openedMs, value: 'opacity:1', ease: 'linear' }, { atMs: goneMs, value: 'opacity:1', ease: 'linear' }, { atMs: closeMs, value: 'opacity:0', ease: 'linear' }];
  sheet.run([el], { totalMs, points: closeMs >= totalMs ? fades.slice(0, 3) : fades });
  sheet.run([el], move);
  return el;
}
