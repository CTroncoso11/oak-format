import { fillsTile, iconFamily } from '../model/icons/names.js';
import type { Status } from '../specs/style.js';
import { STATUS_LABEL, TAG_HEIGHT, tagWidth } from '../size/tag.js';
import { r } from './geometry.js';
import { word } from '../words.js';

/* The marks every drawing is made of. Nothing here needs the server. */

/** What XML cannot hold (control characters, half of a pair): with only one of them, no program opens the drawing. */
const NOT_XML = /[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff\ud800-\udfff]/gu;

export const esc = (s: string): string =>
  s.replace(NOT_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function dataBox(b: { x: number; y: number; width: number; height: number }): string {
  return `data-x="${r(b.x)}" data-y="${r(b.y)}" data-w="${r(b.width)}" data-h="${r(b.height)}"`;
}

export type Anchor = 'start' | 'middle' | 'end';

export function text(x: number, y: number, content: string, cls: string, anchor: Anchor = 'start', bold = false, attrs = ''): string {
  const a = anchor === 'start' ? '' : ` text-anchor="${anchor}"`;
  const body = bold ? `<tspan font-weight="600">${esc(content)}</tspan>` : esc(content);
  return `<text x="${r(x)}" y="${r(y)}" class="${cls}"${a}${attrs}>${body}</text>`;
}

export function statusTag(status: Status, x: number, y: number): string {
  const w = tagWidth(status);
  return (
    `<rect class="tg-${status}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${TAG_HEIGHT}" rx="2"/>` +
    `<text x="${r(x + w / 2)}" y="${r(y + 9.3)}" class="tgt tgt-${status}" text-anchor="middle">${esc(word(STATUS_LABEL[status]))}</text>`
  );
}

/** The tile behind an icon: white under a logo in its own colours, because logos count on a white page. */
export function tileClass(name: string, brandColor: boolean, fallback: string): string {
  const family = iconFamily(name);
  return family === 'vendor' || (brandColor && family === 'brand') ? 'ic-tile-logo' : fallback;
}

/** Draws the icon of a node. The icon files are in the server: the canvas has none and leaves its place empty. */
export interface IconPen {
  draw(name: string, x: number, y: number, size: number, cls?: string, brandColor?: boolean): string;
  tile(name: string, brandColor: boolean, fallback: string): string;
  /** Icons of a library or of the file, which fill the whole tile. */
  whole(name: string): boolean;
}

export const NO_ICONS: IconPen = { draw: () => '', tile: tileClass, whole: (name) => fillsTile(iconFamily(name)) };
