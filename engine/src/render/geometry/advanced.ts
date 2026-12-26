import { RECT_SIDES, type AdvancedGeometry, type GeometryParams, type RectSide } from '../../model/kinds.js';
import { r } from '../geometry.js';
import { dims, pathPart, rectD, rectPart, rowsCorner, sliceD } from './paths.js';
import type { GeometryFamily, GeometryRecipe, ShapePart } from './types.js';

const HEADER_BAND = 28;

const headerOn = (params: GeometryParams): boolean => params.header === true || params.header === 'true';

const SIDE_SET: ReadonlySet<string> = new Set<string>(RECT_SIDES);

function sidesOf(params: GeometryParams): readonly RectSide[] {
  const raw = params.sides;
  if (typeof raw === 'string') {
    const wanted = new Set(raw.split(',').filter((s): s is RectSide => SIDE_SET.has(s)));
    if (wanted.size > 0) return RECT_SIDES.filter((s) => wanted.has(s));
  }
  return RECT_SIDES;
}

function sidePaths(x: number, y: number, w: number, h: number, sides: readonly RectSide[]): string {
  const out: string[] = [];
  for (const side of sides) {
    if (side === 'top') out.push(`M${r(x)} ${r(y)}H${r(x + w)}`);
    else if (side === 'right') out.push(`M${r(x + w)} ${r(y)}V${r(y + h)}`);
    else if (side === 'bottom') out.push(`M${r(x)} ${r(y + h)}H${r(x + w)}`);
    else out.push(`M${r(x)} ${r(y)}V${r(y + h)}`);
  }
  return out.join(' ');
}

function bandRecipe(minSize: { w: number; h: number }): GeometryRecipe {
  return {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const band = headerOn(params) ? Math.min(HEADER_BAND, h) : 0;
      const parts: ShapePart[] = [];
      const rad = rowsCorner(params, 0, w, h);
      if (band > 0) parts.push(rad > 0 ? pathPart(sliceD(x, y, w, h, rad, 0, band), 'shade') : rectPart(x, y, w, band, 0, 'shade'));
      const bodyIndex = parts.length;
      parts.push(rectPart(x, y, w, h, rad, 'body'));
      if (band > 0) parts.push(pathPart(`M${r(x)} ${r(y + band)}H${r(x + w)}`, 'detail'));
      return {
        parts,
        body: bodyIndex,
        outline: rectD(x, y, w, h, rad),
        inset: [0, 0, 0, band > 0 ? h - band : 0],
      };
    },
    fit: { mode: 'band' },
    minSize,
    corners: true,
  };
}

export const ADVANCED_GEOMETRY: GeometryFamily<AdvancedGeometry> = {
  table: {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const rad = rowsCorner(params, 0, w, h);
      return {
        parts: [rectPart(x, y, w, h, rad, 'body')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'none' },
    minSize: { w: 120, h: 48 },
    corners: true,
  },
  list: bandRecipe({ w: 120, h: 48 }),
  container: bandRecipe({ w: 120, h: 60 }),
  'partial-rect': {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const d = sidePaths(x, y, w, h, sidesOf(params));
      return {
        parts: [pathPart(d, 'body')],
        body: undefined,
        outline: rectD(x, y, w, h, 0),
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 48, h: 48 },
  },
};
