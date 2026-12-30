import type { Figure } from '../model/kinds.js';
import { r, type Box } from './geometry.js';

/* The outlines that a style gives to a box. All of them touch the middle of its four sides, where the connections arrive. */

const poly = (points: readonly (readonly [number, number])[]): string => `M${points.map(([x, y]) => `${r(x)} ${r(y)}`).join('L')}Z`;

function rounded({ x, y, width: w, height: h }: Box, radius: number): string {
  const c = Math.min(radius, w / 2, h / 2);
  if (c <= 0) return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  const arc = (dx: number, dy: number): string => `a${r(c)} ${r(c)} 0 0 1 ${r(dx)} ${r(dy)}`;
  return `M${r(x + c)} ${r(y)}H${r(x + w - c)}${arc(c, c)}V${r(y + h - c)}${arc(-c, c)}H${r(x + c)}${arc(-c, -c)}V${r(y + c)}${arc(c, -c)}Z`;
}

/** How far its left side is from the left of the box, `depth` pixels under its top: what is written there starts after it. */
export function leftCut(figure: Figure, { width: w, height: h }: Box, radius: number | undefined, depth: number): number {
  const short = Math.min(w, h);
  const y = Math.min(Math.max(0, depth), Math.max(0, h - depth));
  /** The corner of a circle, which goes from `c` at the top to nothing. */
  const round = (c: number): number => (y >= c ? 0 : c - Math.sqrt(c * c - (c - y) ** 2));
  const slope = (c: number, long: number): number => (long <= 0 ? 0 : c * Math.max(0, 1 - y / long));
  switch (figure) {
    case 'rect':
      return round(Math.min(radius ?? 0, short / 2));
    case 'pill':
      return round(short / 2);
    case 'ellipse':
      return h <= 0 ? 0 : (w / 2) * (1 - Math.sqrt(Math.max(0, 1 - (1 - (2 * y) / h) ** 2)));
    case 'cut': {
      const c = Math.min(radius ?? 10, short / 2);
      return slope(c, c);
    }
    case 'hexagon':
      return slope(Math.min(radius ?? h / 4, w / 4), h / 2);
    case 'slant': {
      const c = Math.min(radius ?? 10, w / 4) / 2;
      return h <= 0 ? 0 : Math.max(0, c * (1 - (2 * depth) / h));
    }
    case 'tag':
      return 0;
    case 'ticket': {
      const c = Math.min(radius ?? 8, short / 3);
      return y >= c ? 0 : Math.sqrt(c * c - y * y);
    }
    case 'diamond':
      return slope(w / 2, h / 2);
  }
}

/** `d` of the outline. `radius` is how much it rounds or cuts its corners; undefined for the usual one of the figure. */
export function figurePath(figure: Figure, box: Box, radius?: number): string {
  const { x, y, width: w, height: h } = box;
  const [right, bottom, cx, cy] = [x + w, y + h, x + w / 2, y + h / 2];
  const short = Math.min(w, h);
  switch (figure) {
    case 'rect':
      return rounded(box, radius ?? 0);
    case 'pill':
      return rounded(box, short / 2);
    case 'ellipse':
      return `M${r(x)} ${r(cy)}A${r(w / 2)} ${r(h / 2)} 0 0 1 ${r(right)} ${r(cy)}A${r(w / 2)} ${r(h / 2)} 0 0 1 ${r(x)} ${r(cy)}Z`;
    case 'cut': {
      const c = Math.min(radius ?? 10, short / 2);
      return poly([[x + c, y], [right - c, y], [right, y + c], [right, bottom - c], [right - c, bottom], [x + c, bottom], [x, bottom - c], [x, y + c]]);
    }
    case 'hexagon': {
      const c = Math.min(radius ?? h / 4, w / 4);
      return poly([[x + c, y], [right - c, y], [right, cy], [right - c, bottom], [x + c, bottom], [x, cy]]);
    }
    case 'slant': {
      // Its slanted sides cross the middle of the sides of the box, so it goes a little out of it.
      const c = Math.min(radius ?? 10, w / 4) / 2;
      return poly([[x + c, y], [right + c, y], [right - c, bottom], [x - c, bottom]]);
    }
    case 'tag': {
      const c = Math.min(radius ?? h / 4, w / 4);
      return poly([[x, y], [right - c, y], [right, cy], [right - c, bottom], [x, bottom]]);
    }
    case 'ticket': {
      const c = Math.min(radius ?? 8, short / 3);
      const bite = (dx: number, dy: number): string => `a${r(c)} ${r(c)} 0 0 0 ${r(dx)} ${r(dy)}`;
      return `M${r(x + c)} ${r(y)}H${r(right - c)}${bite(c, c)}V${r(bottom - c)}${bite(-c, c)}H${r(x + c)}${bite(-c, -c)}V${r(y + c)}${bite(c, -c)}Z`;
    }
    case 'diamond':
      return poly([[cx, y], [right, cy], [cx, bottom], [x, cy]]);
  }
}
