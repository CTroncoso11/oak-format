import type { ErGeometry } from '../../model/kinds.js';
import {
  cornerOf,
  cornerRoom,
  dims,
  ellipseD,
  ellipsePart,
  ELLIPSE_INSET,
  MIN_SIZE,
  pathPart,
  polygonD,
  rectD,
  rectPart,
  sliceD,
} from './paths.js';
import type { GeometryFamily, GeometryRecipe } from './types.js';

const diamondD = (x: number, y: number, w: number, h: number, cx: number, cy: number, inset: number): string =>
  polygonD([
    { x: cx, y: y + inset },
    { x: x + w - inset, y: cy },
    { x: cx, y: y + h - inset },
    { x: x + inset, y: cy },
  ]);

const associative: GeometryRecipe = {
  build({ box, params }) {
    const { x, y, w, h, cx, cy } = dims(box);
    const inset = 4;
    const rad = cornerOf(params, 0, w, h);
    return {
      parts: [
        rectPart(x, y, w, h, rad, 'body'),
        pathPart(diamondD(x, y, w, h, cx, cy, inset), 'detail'),
      ],
      body: 0,
      outline: rectD(x, y, w, h, rad),
      inset: [w / 4 + 2, h / 4 + 2, w / 4 + 2, h / 4 + 2],
    };
  },
  fit: { mode: 'box' },
  minSize: MIN_SIZE,
  corners: true,
};

export const ER_GEOMETRY: GeometryFamily<ErGeometry> = {
  entity: {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const head = Math.min(30, h / 2);
      const rad = cornerOf(params, 0, w, h);
      const band = rad > 0 ? sliceD(x, y, w, h, rad, 0, head) : `M${x} ${y}H${x + w}V${y + head}H${x}Z`;
      return {
        parts: [rectPart(x, y, w, h, rad, 'body'), pathPart(band, 'solid')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0, head, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
    corners: true,
  },
  'double-rect': {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const inset = 4;
      const rad = cornerOf(params, 0, w, h);
      return {
        parts: [
          rectPart(x, y, w, h, rad, 'body'),
          rectPart(x + inset, y + inset, Math.max(0, w - 2 * inset), Math.max(0, h - 2 * inset), Math.max(0, rad - inset), 'detail'),
        ],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [cornerRoom(rad, inset), inset, cornerRoom(rad, inset), inset],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
    corners: true,
  },
  associative,
  'double-ellipse': {
    build({ box }) {
      const { w, h, cx, cy } = dims(box);
      const inset = 4;
      const rx = Math.max(0, w / 2 - inset);
      const ry = Math.max(0, h / 2 - inset);
      const mx = inset + ELLIPSE_INSET * Math.max(0, w - 2 * inset);
      const my = inset + ELLIPSE_INSET * Math.max(0, h - 2 * inset);
      return {
        parts: [
          ellipsePart(cx, cy, w / 2, h / 2, 'body'),
          ellipsePart(cx, cy, rx, ry, 'detail'),
        ],
        body: 0,
        outline: ellipseD(cx, cy, w / 2, h / 2),
        inset: [mx, my, mx, my],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'double-diamond': {
    build({ box }) {
      const { x, y, w, h, cx, cy } = dims(box);
      const inset = 6;
      const outer = diamondD(x, y, w, h, cx, cy, 0);
      const inner = diamondD(x, y, w, h, cx, cy, inset);
      const mx = w / 4 + 3;
      const my = h / 4 + 3;
      return {
        parts: [pathPart(outer, 'body'), pathPart(inner, 'detail')],
        body: 0,
        outline: outer,
        inset: [mx, my, mx, my],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
};
