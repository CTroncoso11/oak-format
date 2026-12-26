import { r } from '../geometry.js';
import { esc, type Anchor } from '../pen.js';

/** The texts of the data have their own colours on every background. */
export const CONTENT_TEXT = 'oak-ct';
export interface TextLook {
  size?: number;
  weight?: number;
  fill?: string;
  anchor?: Anchor;
  strike?: boolean;
}

export function contentText(x: number, y: number, content: string, { size, weight, fill = 'var(--ink)', anchor = 'start', strike }: TextLook = {}): string {
  const attrs = [
    size === undefined ? '' : ` font-size="${r(size)}"`,
    weight === undefined ? '' : ` font-weight="${weight}"`,
    anchor === 'start' ? '' : ` text-anchor="${anchor}"`,
    strike ? ' text-decoration="line-through"' : '',
  ].join('');
  return `<text x="${r(x)}" y="${r(y)}" class="${CONTENT_TEXT}"${attrs} style="fill:${fill}">${esc(content)}</text>`;
}
