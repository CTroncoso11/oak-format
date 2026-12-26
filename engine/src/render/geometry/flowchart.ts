import type { FlowchartGeometry } from '../../model/kinds.js';
import { r, type Box } from '../geometry.js';
import {
  clamp,
  cornerInset,
  cornerOf,
  dims,
  documentD,
  ellipseD,
  ellipsePart,
  ELLIPSE_INSET,
  MIN_SIZE,
  pathPart,
  polygonD,
  rectD,
  rectPart,
} from './paths.js';
import type { GeometryFamily } from './types.js';

function circleDetail(box: Box, detail: (cx: number, cy: number, radius: number) => string) {
  const { cx, cy, w, h } = dims(box);
  const radius = Math.min(w, h) / 2;
  return {
    parts: [ellipsePart(cx, cy, radius, radius, 'body'), pathPart(detail(cx, cy, radius), 'detail')],
    body: 0,
    outline: ellipseD(cx, cy, radius, radius),
    inset: [0, 0, 0, 0] as const,
  };
}

export const FLOWCHART_GEOMETRY: GeometryFamily<FlowchartGeometry> = {
  stadium: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      if (w >= h) {
        const rad = h / 2;
        const d = [
          `M${r(x + rad)} ${r(y)}`,
          `H${r(x + w - rad)}`,
          `A${r(rad)} ${r(rad)} 0 0 1 ${r(x + w - rad)} ${r(y + h)}`,
          `H${r(x + rad)}`,
          `A${r(rad)} ${r(rad)} 0 0 1 ${r(x + rad)} ${r(y)}`,
          'Z',
        ].join('');
        return {
          parts: [pathPart(d, 'body')],
          body: 0,
          outline: d,
          inset: [0.3 * rad, 0, 0.3 * rad, 0],
        };
      }
      const rad = w / 2;
      const d = rectD(x, y, w, h, rad);
      return {
        parts: [rectPart(x, y, w, h, rad, 'body')],
        body: 0,
        outline: d,
        inset: [0.3 * rad, 0, 0.3 * rad, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  parallelogram: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const s = Math.min(0.25 * h, 0.2 * w);
      const d = polygonD([
        { x, y: y + h },
        { x: x + s, y },
        { x: x + w, y },
        { x: x + w - s, y: y + h },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [s, 0, s, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  document: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const dy = Math.min(0.2 * h, 16);
      const d = documentD(x, y, w, h, dy);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, 0, 0, dy],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'multi-document': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const o = 5;
      const sw = Math.max(0, w - 2 * o);
      const sh = Math.max(0, h - 2 * o);
      const dy = Math.min(0.2 * sh, 16);
      const front = documentD(x, y + 2 * o, sw, sh, dy);
      const backRight = (ox: number, oy: number): string =>
        `M${r(x + ox)} ${r(y + oy)}H${r(x + ox + sw)}V${r(y + oy + sh - dy / 2)}`;
      const back2 = backRight(2 * o, 0);
      const back1 = backRight(o, o);
      return {
        parts: [
          pathPart(back2, 'detail'),
          pathPart(back1, 'detail'),
          pathPart(front, 'body'),
        ],
        body: undefined,
        outline: `${back2} ${back1} ${front}`,
        inset: [0, 2 * o, 2 * o, dy],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  predefined: {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const line = Math.min(0.1 * w, 12);
      const rad = cornerOf(params, 0, w, h);
      const drop = cornerInset(rad, line);
      const lines = pathPart(
        `M${r(x + line)} ${r(y + drop)}V${r(y + h - drop)}M${r(x + w - line)} ${r(y + drop)}V${r(y + h - drop)}`,
        'detail',
      );
      const outline = rectD(x, y, w, h, rad);
      return {
        parts: [rectPart(x, y, w, h, rad, 'body'), lines],
        body: 0,
        outline,
        inset: [line, 0, line, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
    corners: true,
  },
  cylinder: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const ry = Math.min(h / 6, 12);
      const rxx = w / 2;
      const body = `M${r(x)} ${r(y + ry)}A${r(rxx)} ${r(ry)} 0 0 1 ${r(x + w)} ${r(y + ry)}V${r(y + h - ry)}A${r(rxx)} ${r(ry)} 0 0 1 ${r(x)} ${r(y + h - ry)}Z`;
      const rim = `M${r(x)} ${r(y + ry)}A${r(rxx)} ${r(ry)} 0 0 0 ${r(x + w)} ${r(y + ry)}`;
      return {
        parts: [pathPart(body, 'body'), pathPart(rim, 'detail')],
        body: 0,
        outline: body,
        inset: [0, 2 * ry, 0, ry],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'manual-input': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const s = Math.min(12, 0.3 * h);
      const d = polygonD([
        { x, y: y + s },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, s, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'manual-operation': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const dx = Math.min(0.15 * w, 0.3 * h);
      const d = polygonD([
        { x, y },
        { x: x + w, y },
        { x: x + w - dx, y: y + h },
        { x: x + dx, y: y + h },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [dx, 0, dx, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  hexagon: {
    build({ box }) {
      const { x, y, w, h, cy } = dims(box);
      const s = Math.min(0.2 * w, 0.4 * h);
      const d = polygonD([
        { x: x + s, y },
        { x: x + w - s, y },
        { x: x + w, y: cy },
        { x: x + w - s, y: y + h },
        { x: x + s, y: y + h },
        { x, y: cy },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [s, 0, s, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'off-page': {
    build({ box }) {
      const { x, y, w, h, cx } = dims(box);
      const s = Math.min(0.25 * h, 14);
      const d = polygonD([
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h - s },
        { x: cx, y: y + h },
        { x, y: y + h - s },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, 0, 0, s],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  delay: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const rad = Math.min(w / 2, h / 2);
      const d = `M${r(x)} ${r(y)}H${r(x + w - rad)}A${r(rad)} ${r(h / 2)} 0 0 1 ${r(x + w - rad)} ${r(y + h)}H${r(x)}Z`;
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, 0, 0.5 * rad, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  display: {
    build({ box }) {
      const { x, y, w, h, cy } = dims(box);
      const rad = Math.min(w / 2, h / 2);
      const s = Math.min(0.15 * w, 0.3 * h);
      const d = `M${r(x)} ${r(cy)}L${r(x + s)} ${r(y)}H${r(x + w - rad)}A${r(rad)} ${r(h / 2)} 0 0 1 ${r(x + w - rad)} ${r(y + h)}H${r(x + s)}Z`;
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [s, 0, 0.5 * rad, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  annotation: {
    build(input) {
      const { x, y, w, h } = dims(input.box);
      const amount = input.text === undefined ? h : clamp(input.text.h + 12, 0, h);
      const top = y + (h - amount) / 2;
      const bottom = top + amount;
      const bw = Math.min(12, w);
      const bracket = `M${r(x + bw)} ${r(top)}H${r(x)}V${r(bottom)}H${r(x + bw)}`;
      return {
        parts: [
          pathPart(bracket, 'detail'),
          rectPart(x, y, w, h, 0, 'body'),
        ],
        body: 1,
        outline: rectD(x, y, w, h, 0),
        inset: [bw, 0, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'loop-limit': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const cut = Math.min(0.2 * h, w / 2);
      const d = polygonD([
        { x, y: y + cut },
        { x: x + cut, y },
        { x: x + w - cut, y },
        { x: x + w, y: y + cut },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, cut, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'internal-storage': {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const rad = cornerOf(params, 0, w, h);
      const drop = cornerInset(rad, 15);
      const outline = rectD(x, y, w, h, rad);
      const lines = pathPart(`M${r(x + drop)} ${r(y + 15)}H${r(x + w - drop)}M${r(x + 15)} ${r(y + drop)}V${r(y + h - drop)}`, 'detail');
      return {
        parts: [rectPart(x, y, w, h, rad, 'body'), lines],
        body: 0,
        outline,
        inset: [15, 15, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
    corners: true,
  },
  'stored-data': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const d = Math.min(0.15 * w, 0.3 * h);
      const ry = h / 2;
      const path = `M${r(x + d)} ${r(y)}H${r(x + w)}A${r(d)} ${r(ry)} 0 0 0 ${r(x + w)} ${r(y + h)}H${r(x + d)}A${r(d)} ${r(ry)} 0 0 1 ${r(x + d)} ${r(y)}Z`;
      return {
        parts: [pathPart(path, 'body')],
        body: 0,
        outline: path,
        inset: [d, 0, d, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'direct-data': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const d = Math.min(0.15 * w, 0.3 * h);
      const ry = h / 2;
      const body = `M${r(x + d)} ${r(y)}H${r(x + w - d)}A${r(d)} ${r(ry)} 0 0 1 ${r(x + w - d)} ${r(y + h)}H${r(x + d)}A${r(d)} ${r(ry)} 0 0 1 ${r(x + d)} ${r(y)}Z`;
      const rim = `M${r(x + w - d)} ${r(y)}A${r(d)} ${r(ry)} 0 0 0 ${r(x + w - d)} ${r(y + h)}`;
      return {
        parts: [pathPart(body, 'body'), pathPart(rim, 'detail')],
        body: 0,
        outline: body,
        inset: [d, 0, 2 * d, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'sequential-data': {
    build({ box }) {
      const { x, y, w, h, cx, cy } = dims(box);
      const rx = w / 2;
      const ry = h / 2;
      const line = pathPart(`M${r(cx)} ${r(y + h)}H${r(x + w)}`, 'detail');
      return {
        parts: [ellipsePart(cx, cy, rx, ry, 'body'), line],
        body: 0,
        outline: ellipseD(cx, cy, rx, ry),
        inset: [ELLIPSE_INSET * w, ELLIPSE_INSET * h, ELLIPSE_INSET * w, ELLIPSE_INSET * h],
      };
    },
    fit: { mode: 'aspect' },
    minSize: MIN_SIZE,
  },
  sort: {
    build({ box }) {
      const { x, y, w, h, cx, cy } = dims(box);
      const d = polygonD([
        { x: cx, y },
        { x: x + w, y: cy },
        { x: cx, y: y + h },
        { x, y: cy },
      ]);
      const line = pathPart(`M${r(x)} ${r(cy)}H${r(x + w)}`, 'detail');
      return {
        parts: [pathPart(d, 'body'), line],
        body: 0,
        outline: d,
        inset: [0.25 * w, 0.25 * h, 0.25 * w, 0.5 * h],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  collate: {
    build({ box }) {
      const { x, y, w, h, cx, cy } = dims(box);
      const d = `M${r(x)} ${r(y)}H${r(x + w)}L${r(cx)} ${r(cy)}Z M${r(x)} ${r(y + h)}H${r(x + w)}L${r(cx)} ${r(cy)}Z`;
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'none' },
    minSize: MIN_SIZE,
  },
  merge: {
    build({ box }) {
      const { x, y, w, h, cx } = dims(box);
      const d = polygonD([
        { x, y },
        { x: x + w, y },
        { x: cx, y: y + h },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0.275 * w, 0.05 * h, 0.275 * w, 0.45 * h],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  extract: {
    build({ box }) {
      const { x, y, w, h, cx } = dims(box);
      const d = polygonD([
        { x: cx, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0.275 * w, 0.45 * h, 0.275 * w, 0.05 * h],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  or: {
    build(input) {
      return circleDetail(
        input.box,
        (cx, cy, radius) => `M${r(cx - radius)} ${r(cy)}H${r(cx + radius)}M${r(cx)} ${r(cy - radius)}V${r(cy + radius)}`,
      );
    },
    fit: { mode: 'none' },
    minSize: MIN_SIZE,
  },
  'summing-junction': {
    build(input) {
      return circleDetail(input.box, (cx, cy, radius) => {
        const off = radius * Math.SQRT1_2;
        return `M${r(cx - off)} ${r(cy - off)}L${r(cx + off)} ${r(cy + off)}M${r(cx - off)} ${r(cy + off)}L${r(cx + off)} ${r(cy - off)}`;
      });
    },
    fit: { mode: 'none' },
    minSize: MIN_SIZE,
  },
  'punched-card': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const cut = Math.min(0.2 * h, w);
      const d = polygonD([
        { x, y: y + cut },
        { x: x + cut, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [cut, 0, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'paper-tape': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const a = Math.min(0.1 * h, 10);
      const top = y + a;
      const bottom = y + h - a;
      const d = [
        `M${r(x)} ${r(top)}`,
        `Q${r(x + 0.25 * w)} ${r(y - a)} ${r(x + 0.5 * w)} ${r(top)}`,
        `Q${r(x + 0.75 * w)} ${r(y + 3 * a)} ${r(x + w)} ${r(top)}`,
        `V${r(bottom)}`,
        `Q${r(x + 0.75 * w)} ${r(y + h - 3 * a)} ${r(x + 0.5 * w)} ${r(bottom)}`,
        `Q${r(x + 0.25 * w)} ${r(y + h + a)} ${r(x)} ${r(bottom)}`,
        'Z',
      ].join('');
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, 2 * a, 0, 2 * a],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
  'parallel-mode': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const lines = pathPart(`M${r(x)} ${r(y)}H${r(x + w)}M${r(x)} ${r(y + h)}H${r(x + w)}`, 'detail');
      return {
        parts: [lines],
        body: undefined,
        outline: rectD(x, y, w, h, 0),
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'none' },
    minSize: MIN_SIZE,
  },
  'data-store-open': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const line = pathPart(`M${r(x + w)} ${r(y)}H${r(x)}V${r(y + h)}H${r(x + w)}`, 'detail');
      return {
        parts: [line],
        body: undefined,
        outline: rectD(x, y, w, h, 0),
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: MIN_SIZE,
  },
};
