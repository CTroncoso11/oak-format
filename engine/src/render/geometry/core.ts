import type { CoreGeometry } from '../../model/kinds.js';
import { r } from '../geometry.js';
import {
  circleInset,
  clamp,
  cornerOf,
  dims,
  ellipseD,
  ellipsePart,
  ELLIPSE_INSET,
  MIN_SIZE,
  polygonD,
  rectD,
  rectPart,
  rowsCorner,
} from './paths.js';
import type { GeometryFamily, GeometryRecipe, Insets } from './types.js';

const MIN_CIRCLE = { w: 40, h: 40 } as const;

const rectRecipe = (defaultRadius: number): GeometryRecipe => ({
  build({ box, params }) {
    const { x, y, w, h } = dims(box);
    const rad = cornerOf(params, defaultRadius, w, h);
    const outline = rectD(x, y, w, h, rad);
    return {
      parts: [rectPart(x, y, w, h, rad, 'body')],
      body: 0,
      outline,
      inset: [0.3 * rad, 0, 0.3 * rad, 0],
    };
  },
  fit: { mode: 'box' },
  minSize: MIN_SIZE,
  corners: true,
});

const circleEnd: GeometryRecipe = {
  build({ box }) {
    const { w, h, cx, cy } = dims(box);
    const radius = Math.min(w, h) / 2;
    const inner = Math.max(0, radius * 0.6);
    return {
      parts: [ellipsePart(cx, cy, radius, radius, 'body'), ellipsePart(cx, cy, inner, inner, 'solid')],
      body: 0,
      outline: ellipseD(cx, cy, radius, radius),
      inset: [0, 0, 0, 0],
    };
  },
  fit: { mode: 'caption' },
  minSize: { w: 0, h: 0 },
};

const note: GeometryRecipe = {
  build({ box }) {
    const { x, y, w, h } = dims(box);
    const fold = Math.min(0.2 * Math.min(w, h), 14);
    const outline = `M${r(x)} ${r(y)}H${r(x + w - fold)}L${r(x + w)} ${r(y + fold)}V${r(y + h)}H${r(x)}Z`;
    const foldLine = `M${r(x + w - fold)} ${r(y)}V${r(y + fold)}H${r(x + w)}`;
    const shade = polygonD([
      { x: x + w - fold, y },
      { x: x + w, y: y + fold },
      { x: x + w - fold, y: y + fold },
    ]);
    return {
      parts: [
        { tag: 'path', d: outline, role: 'body' },
        { tag: 'path', d: foldLine, role: 'detail' },
        { tag: 'path', d: shade, role: 'shade' },
      ],
      body: 0,
      outline,
      inset: [0, fold, 0, 0],
    };
  },
  fit: { mode: 'box' },
  minSize: MIN_SIZE,
};

const compositeInset = (h: number): Insets => {
  const head = Math.min(30, h / 2);
  return [0, 0, 0, Math.max(0, h - head)];
};

export const CORE_GEOMETRY: GeometryFamily<CoreGeometry> = {
  rect: rectRecipe(0),
  rounded: rectRecipe(6),
  ellipse: {
    build({ box }) {
      const { cx, cy, w, h } = dims(box);
      return {
        parts: [ellipsePart(cx, cy, w / 2, h / 2, 'body')],
        body: 0,
        outline: ellipseD(cx, cy, w / 2, h / 2),
        inset: [ELLIPSE_INSET * w, ELLIPSE_INSET * h, ELLIPSE_INSET * w, ELLIPSE_INSET * h],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  diamond: {
    build({ box }) {
      const { x, y, w, h, cx, cy } = dims(box);
      const d = polygonD([
        { x: cx, y },
        { x: x + w, y: cy },
        { x: cx, y: y + h },
        { x, y: cy },
      ]);
      return {
        parts: [{ tag: 'path', d, role: 'body' }],
        body: 0,
        outline: d,
        inset: [w / 4, h / 4, w / 4, h / 4],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  circle: {
    build({ box }) {
      const { w, h, cx, cy } = dims(box);
      const d = Math.min(w, h);
      const radius = d / 2;
      return {
        parts: [ellipsePart(cx, cy, radius, radius, 'body')],
        body: 0,
        outline: ellipseD(cx, cy, radius, radius),
        inset: circleInset(w, h),
      };
    },
    fit: { mode: 'aspect' },
    minSize: MIN_CIRCLE,
  },
  'circle-solid': {
    build({ box }) {
      const { w, h, cx, cy } = dims(box);
      const radius = Math.min(w, h) / 2;
      return {
        parts: [ellipsePart(cx, cy, radius, radius, 'solid')],
        body: 0,
        outline: ellipseD(cx, cy, radius, radius),
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'caption' },
    minSize: { w: 0, h: 0 },
  },
  'circle-end': circleEnd,
  bar: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const rad = clamp(1.5, 0, Math.min(w, h) / 2);
      return {
        parts: [rectPart(x, y, w, h, rad, 'solid')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'none' },
    minSize: { w: 0, h: 0 },
  },
  note,
  zone: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const rad = Math.min(8, Math.min(w, h) / 2);
      return {
        parts: [rectPart(x, y, w, h, rad, 'body')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0.3 * rad, 0, 0.3 * rad, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 0, h: 0 },
  },
  composite: {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const rad = rowsCorner(params, 12, w, h);
      const head = Math.min(30, h / 2);
      return {
        parts: [
          rectPart(x, y, w, h, rad, 'body'),
          { tag: 'path', d: `M${r(x)} ${r(y + head)}H${r(x + w)}`, role: 'detail' },
        ],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: compositeInset(h),
      };
    },
    fit: { mode: 'band' },
    minSize: { w: 0, h: 0 },
    corners: true,
  },
  text: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      return {
        parts: [rectPart(x, y, w, h, 0, 'body')],
        body: 0,
        outline: rectD(x, y, w, h, 0),
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  line: {
    build({ box }) {
      const { x, w, cy } = dims(box);
      const d = `M${r(x)} ${r(cy)}H${r(x + w)}`;
      return {
        parts: [{ tag: 'path', d, role: 'body' }],
        body: 0,
        outline: d,
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'none' },
    minSize: { w: 0, h: 0 },
  },
  icon: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      return {
        parts: [rectPart(x, y, w, h, 0, 'body')],
        body: 0,
        outline: rectD(x, y, w, h, 0),
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'caption' },
    minSize: { w: 24, h: 24 },
  },
};
