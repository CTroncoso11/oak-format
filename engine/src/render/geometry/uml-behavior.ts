import type { UmlBehaviorGeometry } from '../../model/kinds.js';
import { r, type Point } from '../geometry.js';
import { TEXT_PAD } from '../text-style.js';
import {
  circleInset,
  cornerInset,
  cornerOf,
  cornerRoom,
  dims,
  ellipseD,
  ellipsePart,
  glyphPart,
  MIN_SIZE,
  pathPart,
  polygonD,
  rectD,
  rectPart,
  rowsCorner,
} from './paths.js';
import type { GeometryFamily, GeometryRecipe, Insets, ShapePart } from './types.js';

const diagonalBar = (a: Point, b: Point, thickness: number): string => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (thickness / 2);
  const ny = (dx / len) * (thickness / 2);
  return polygonD([
    { x: a.x + nx, y: a.y + ny },
    { x: b.x + nx, y: b.y + ny },
    { x: b.x - nx, y: b.y - ny },
    { x: a.x - nx, y: a.y - ny },
  ]);
};

const FRAME_TAB = { w: 52, h: 22 } as const;

function frameRecipe(): GeometryRecipe {
  return {
    build({ box, params, text }) {
      const { x, y, w, h } = dims(box);
      const rad = rowsCorner(params, 0, w, h);
      const tabW = Math.min(w, FRAME_TAB.w);
      const tabH = Math.min(h, FRAME_TAB.h);
      const cut = Math.min(8, tabW / 2, tabH / 2);
      const tab = polygonD([
        { x, y },
        { x: x + tabW, y },
        { x: x + tabW, y: y + tabH - cut },
        { x: x + tabW - cut, y: y + tabH },
        { x, y: y + tabH },
      ]);
      const roundTab = `M${r(x + rad)} ${r(y)}H${r(x + tabW)}V${r(y + tabH - cut)}L${r(x + tabW - cut)} ${r(y + tabH)}H${r(x + cornerInset(rad, tabH))}`;
      const available = Math.max(0, h - tabH);
      const guardH = text ? Math.min(available, text.h + 2 * TEXT_PAD.y) : available;
      return {
        parts: [rectPart(x, y, w, h, rad, 'body'), pathPart(rad > 0 ? roundTab : tab, 'detail')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0, tabH, 0, Math.max(0, h - tabH - guardH)],
      };
    },
    fit: { mode: 'band' },
    minSize: { w: 40, h: 24 },
    corners: true,
  };
}

const frame = frameRecipe();

export const UML_BEHAVIOR_GEOMETRY: GeometryFamily<UmlBehaviorGeometry> = {
  'call-behavior': {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const rad = cornerOf(params, 8, w, h);
      const at = cornerRoom(rad, 6);
      const rx = x + w - at - 12;
      const ry = y + h - at - 10;
      const rake = [
        `M${r(rx + 6)} ${r(ry + 10)}V${r(ry + 5)}`,
        `M${r(rx + 1)} ${r(ry + 5)}V${r(ry)}`,
        `M${r(rx + 6)} ${r(ry + 5)}V${r(ry)}`,
        `M${r(rx + 11)} ${r(ry + 5)}V${r(ry)}`,
        `M${r(rx + 1)} ${r(ry + 5)}H${r(rx + 11)}`,
      ].join('');
      return {
        parts: [rectPart(x, y, w, h, rad, 'body'), pathPart(rake, 'detail')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0.3 * rad, 0, 0.3 * rad, 18],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
    corners: true,
  },
  pin: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const d = Math.min(w, h);
      const ix = (w - d) / 2;
      const iy = (h - d) / 2;
      return {
        parts: [rectPart(x + ix, y + iy, d, d, 0, 'body')],
        body: 0,
        outline: rectD(x + ix, y + iy, d, d, 0),
        inset: [ix, iy, ix, iy],
      };
    },
    fit: { mode: 'caption' },
    minSize: { w: 14, h: 14 },
  },
  'send-signal': {
    build({ box }) {
      const { x, y, w, h, cy } = dims(box);
      const point = Math.min(0.4 * h, 20);
      const d = polygonD([
        { x, y },
        { x: x + w - point, y },
        { x: x + w, y: cy },
        { x: x + w - point, y: y + h },
        { x, y: y + h },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, 0, point, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'accept-event': {
    build({ box }) {
      const { x, y, w, h, cy } = dims(box);
      const notch = Math.min(0.4 * h, 20);
      const d = polygonD([
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
        { x: x + notch, y: cy },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [notch, 0, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'accept-time': {
    build({ box }) {
      const { x, y, w, h, cx, cy } = dims(box);
      const top = polygonD([
        { x, y },
        { x: x + w, y },
        { x: cx, y: cy },
      ]);
      const bottom = polygonD([
        { x, y: y + h },
        { x: x + w, y: y + h },
        { x: cx, y: cy },
      ]);
      const d = `${top}${bottom}`;
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'caption' },
    minSize: { w: 12, h: 16 },
  },
  'circle-x': {
    build({ box, params }) {
      const { w, h, cx, cy } = dims(box);
      const radius = Math.min(w, h) / 2;
      const parts: ShapePart[] = [ellipsePart(cx, cy, radius, radius, 'body')];
      if (params.mark !== false) {
        const k = (radius * 0.7) / Math.SQRT2;
        const cross = `M${r(cx - k)} ${r(cy - k)}L${r(cx + k)} ${r(cy + k)}M${r(cx - k)} ${r(cy + k)}L${r(cx + k)} ${r(cy - k)}`;
        parts.push(pathPart(cross, 'detail'));
      }
      return {
        parts,
        body: 0,
        outline: ellipseD(cx, cy, radius, radius),
        inset: circleInset(w, h),
      };
    },
    fit: { mode: 'caption' },
    minSize: { w: 12, h: 12 },
  },
  'x-mark': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const d = Math.min(w, h);
      const thickness = Math.min(Math.max(2, d * 0.14), Math.max(0.1, d * 0.5));
      const pad = thickness / 2;
      const down = diagonalBar({ x: x + pad, y: y + pad }, { x: x + w - pad, y: y + h - pad }, thickness);
      const up = diagonalBar({ x: x + pad, y: y + h - pad }, { x: x + w - pad, y: y + pad }, thickness);
      return {
        parts: [pathPart(down, 'solid'), pathPart(up, 'solid')],
        body: undefined,
        outline: `${down}${up}`,
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'none' },
    minSize: { w: 8, h: 8 },
  },
  history: {
    build({ box, params }) {
      const { w, h, cx, cy } = dims(box);
      const d = Math.min(w, h);
      const radius = d / 2;
      const glyph = glyphPart(cx, cy, d * 0.5, params.deep === true ? 'H*' : 'H', { bold: true, role: 'solid' });
      return {
        parts: [ellipsePart(cx, cy, radius, radius, 'body'), glyph],
        body: 0,
        outline: ellipseD(cx, cy, radius, radius),
        inset: circleInset(w, h),
      };
    },
    fit: { mode: 'none' },
    minSize: { w: 16, h: 16 },
  },
  lifeline: {
    build({ box, params, text }) {
      const { x, y, w, h, cx } = dims(box);
      const headH = Math.min(h, Math.max(40, (text?.h ?? 0) + 2 * TEXT_PAD.y));
      const rad = cornerOf(params, 0, w, headH);
      const head = rectD(x, y, w, headH, rad);
      const stem = `M${r(cx)} ${r(y + headH)}V${r(y + h)}`;
      return {
        parts: [rectPart(x, y, w, headH, rad, 'body'), pathPart(stem, 'detail', 'dashed')],
        body: undefined,
        outline: `${head}${stem}`,
        inset: [0, 0, 0, Math.max(0, h - headH)],
      };
    },
    fit: { mode: 'band' },
    minSize: { w: 40, h: 40 },
    corners: true,
  },
  activation: {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const rad = cornerOf(params, 0, w, h);
      return {
        parts: [rectPart(x, y, w, h, rad, 'body')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'none' },
    minSize: { w: 4, h: 4 },
    corners: true,
  },
  fragment: frame,
  'interaction-frame': frame,
  gate: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      return {
        parts: [rectPart(x, y, w, h, 0, 'solid')],
        body: 0,
        outline: rectD(x, y, w, h, 0),
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'none' },
    minSize: { w: 8, h: 8 },
  },
  'expansion-region': {
    build({ box, params, text }) {
      const { x, y, w, h } = dims(box);
      const rad = cornerOf(params, 12, w, h);
      const parts: ShapePart[] = [rectPart(x, y, w, h, rad, 'body', 'dashed')];
      const topX = x + Math.max(12, Math.min(rad, w - 44));
      for (let i = 0; i < 4; i++) {
        parts.push(rectPart(topX + i * 8, y, 8, 8, 0, 'detail'));
      }
      let inset: Insets = [8, 8, 8, 8];
      if (text) {
        const left = Math.min(8, w);
        const top = Math.min(8, h);
        const innerW = Math.min(Math.max(0, w - 16), text.w + 2 * TEXT_PAD.x);
        const innerH = Math.min(Math.max(0, h - 16), text.h + 2 * TEXT_PAD.y);
        inset = [left, top, Math.max(0, w - left - innerW), Math.max(0, h - top - innerH)];
      }
      return {
        parts,
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset,
      };
    },
    fit: { mode: 'band' },
    minSize: { w: 48, h: 40 },
    corners: true,
  },
};
