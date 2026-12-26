import type { C4Geometry } from '../../model/kinds.js';
import { r } from '../geometry.js';
import { clamp, cornerInset, cornerOf, cornerRoom, dims, ellipsePart, numberParam, pathPart, rectD, rectPart, rowsCorner, sliceD } from './paths.js';
import type { GeometryFamily, GeometryRecipe } from './types.js';

/** Head and body in one outline: drawn apart, each line would show through the other. */
function personD(x: number, y: number, w: number, h: number, corner: number, head: { cx: number; cy: number; radius: number }): string {
  const rad = Math.max(0, Math.min(corner, w / 2 - head.radius, h / 2));
  const neck = Math.sqrt(Math.max(0, head.radius ** 2 - (y - head.cy) ** 2));
  const turn = (tx: number, ty: number): string => `A${r(rad)} ${r(rad)} 0 0 1 ${r(tx)} ${r(ty)}`;
  return [
    `M${r(x)} ${r(y + rad)}${turn(x + rad, y)}H${r(head.cx - neck)}`,
    `A${r(head.radius)} ${r(head.radius)} 0 1 1 ${r(head.cx + neck)} ${r(y)}`,
    `H${r(x + w - rad)}${turn(x + w, y + rad)}V${r(y + h - rad)}${turn(x + w - rad, y + h)}H${r(x + rad)}${turn(x, y + h - rad)}Z`,
  ].join('');
}

const c4Component: GeometryRecipe = {
  build({ box, params }) {
    const { x, y, w, h } = dims(box);
    const rad = cornerOf(params, numberParam(params, 'arc', 0.06) * Math.min(w, h), w, h);
    const at = params.radius === undefined ? 8 : cornerRoom(rad, 8);
    const ix = x + w - at - 16;
    const iy = y + at;
    return {
      parts: [
        rectPart(x, y, w, h, rad, 'body'),
        rectPart(ix + 3, iy, 13, 16, 1, 'light'),
        rectPart(ix, iy + 3, 6, 4, 1, 'light'),
        rectPart(ix, iy + 9, 6, 4, 1, 'light'),
      ],
      body: 0,
      outline: rectD(x, y, w, h, rad),
      inset: [28, 0, 28, 0],
    };
  },
  fit: { mode: 'box' },
  minSize: { w: 48, h: 32 },
  corners: true,
};

/** The roundest corners that leave the screen of a phone inside. */
const SCREEN_CORNER = 48;

export const C4_GEOMETRY: GeometryFamily<C4Geometry> = {
  person: {
    build({ box }) {
      const { x, y, w, h, cx } = dims(box);
      const d = clamp(0.28 * h, 36, 56);
      const bodyTop = y + 0.85 * d;
      const silhouette = personD(x, bodyTop, w, Math.max(0, h - 0.85 * d), 0.4 * d, { cx, cy: y + d / 2 + 1, radius: d / 2 });
      return {
        parts: [pathPart(silhouette, 'body')],
        body: 0,
        outline: silhouette,
        inset: [8, d + 6, 8, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 96, h: 96 },
  },
  boundary: {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const rad = cornerOf(params, Math.min(0.2 * Math.min(w, h), 24), w, h);
      return {
        parts: [rectPart(x, y, w, h, rad, 'body', 'dashed')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [10, 10, 10, 10],
      };
    },
    fit: { mode: 'band' },
    minSize: { w: 0, h: 0 },
    corners: true,
  },
  'c4-component': c4Component,
  'c4-database': {
    build({ box }) {
      const { x, y, w, h, cx } = dims(box);
      const ry = Math.min(15, h / 4);
      const rx = w / 2;
      const body = [
        `M${r(x)} ${r(y + ry)}`,
        `A${r(rx)} ${r(ry)} 0 0 1 ${r(x + w)} ${r(y + ry)}`,
        `V${r(y + h - ry)}`,
        `A${r(rx)} ${r(ry)} 0 0 1 ${r(x)} ${r(y + h - ry)}`,
        'Z',
      ].join('');
      const rim = `M${r(x)} ${r(y + ry)}A${r(rx)} ${r(ry)} 0 0 0 ${r(x + w)} ${r(y + ry)}`;
      return {
        parts: [
          pathPart(body, 'body'),
          ellipsePart(cx, y + ry, rx, ry, 'shade'),
          pathPart(rim, 'detail'),
        ],
        body: 0,
        outline: body,
        inset: [0, 2 * ry, 0, ry],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 48, h: 48 },
  },
  'c4-queue': {
    build({ box }) {
      const { x, y, w, h, cy } = dims(box);
      const rx = Math.min(15, w / 6);
      const ry = h / 2;
      const right = x + w - rx;
      const body = [
        `M${r(x + rx)} ${r(y)}`,
        `H${r(right)}`,
        `A${r(rx)} ${r(ry)} 0 0 1 ${r(right)} ${r(y + h)}`,
        `H${r(x + rx)}`,
        `A${r(rx)} ${r(ry)} 0 0 1 ${r(x + rx)} ${r(y)}`,
        'Z',
      ].join('');
      const rim = `M${r(right)} ${r(y)}A${r(rx)} ${r(ry)} 0 0 0 ${r(right)} ${r(y + h)}`;
      return {
        parts: [
          pathPart(body, 'body'),
          ellipsePart(right, cy, rx, ry, 'shade'),
          pathPart(rim, 'detail'),
        ],
        body: 0,
        outline: body,
        inset: [rx, 0, 2 * rx, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 48, h: 32 },
  },
  'c4-webapp': {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const rad = rowsCorner(params, 8, w, h);
      const dots = [x + 12, x + 22, x + 32].map((cx) => ellipsePart(cx, y + 11, 2.5, 2.5, 'light'));
      const addrX = x + 44;
      const addrW = Math.max(0, w - 44 - 12);
      return {
        parts: [
          rectPart(x, y, w, h, rad, 'body'),
          pathPart(sliceD(x, y, w, h, rad, 0, 22), 'shade'),
          pathPart(`M${r(x + cornerInset(rad, 22))} ${r(y + 22)}H${r(x + w - cornerInset(rad, 22))}`, 'detail'),
          ...dots,
          rectPart(addrX, y + 6, addrW, 10, 5, 'light'),
        ],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0.3 * rad, 22, 0.3 * rad, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 80, h: 48 },
    corners: true,
  },
  'c4-mobile': {
    build({ box, params }) {
      const { x, y, w, h, cx } = dims(box);
      const usual = Math.min(0.12 * w, Math.min(w, h) / 2);
      const rad = params.radius === undefined ? usual : Math.min(cornerOf(params, usual, w, h), SCREEN_CORNER);
      const sw = Math.max(0, w - 16);
      const sh = Math.max(0, h - 52);
      const screen = rectPart(x + 8, y + 26, sw, sh, Math.min(4, sw / 2, sh / 2), 'detail');
      const half = Math.min(12, w * 0.15);
      const speaker = rectPart(cx - half, y + 12, 2 * half, 4, 2, 'light');
      const home = ellipsePart(cx, y + h - 14, 5, 5, 'light');
      return {
        parts: [
          rectPart(x, y, w, h, rad, 'body'),
          screen,
          speaker,
          home,
        ],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [8, 26, 8, 26],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 72, h: 96 },
    corners: true,
  },
  'c4-deployment': {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const band = Math.min(24, h);
      const rad = rowsCorner(params, 0, w, h);
      return {
        parts: [
          rectPart(x, y, w, h, rad, 'body'),
          rectPart(x + 1.5, y + 1.5, Math.max(0, w - 3), Math.max(0, h - 3), Math.max(0, rad - 1.5), 'detail'),
          pathPart(`M${r(x + 1.5)} ${r(y + band)}H${r(x + w - 1.5)}`, 'detail'),
        ],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [1.5, 0, 1.5, Math.max(0, h - band)],
      };
    },
    fit: { mode: 'band' },
    minSize: { w: 0, h: 0 },
    corners: true,
  },
};
