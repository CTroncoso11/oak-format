import type { GeneralGeometry, GeometryParams } from '../../model/kinds.js';
import { r, type Point } from '../geometry.js';
import type { GrowthFit } from '../text-fit.js';
import {
  clamp,
  cornerInset,
  cornerOf,
  dims,
  ellipseD,
  ellipsePart,
  ELLIPSE_INSET,
  pathPart,
  polygonD,
  rectD,
  rectPart,
  rowsCorner,
} from './paths.js';
import type { GeometryFamily, GeometryInput, GeometryRecipe, Insets } from './types.js';

const SLIM = { w: 8, h: 24 } as const;

type Dir = 'right' | 'left' | 'up' | 'down';

function dirOf(input: GeometryInput, fallback: Dir): Dir {
  const v = input.params.direction;
  return v === 'right' || v === 'left' || v === 'up' || v === 'down' ? v : fallback;
}

const isVertical = (dir: Dir): boolean => dir === 'up' || dir === 'down';

function cloudD(x: number, y: number, w: number, h: number): string {
  const px = (v: number): number => r(x + v * w);
  const py = (v: number): number => r(y + v * h);
  return [
    `M${px(0.25)} ${py(0.25)}`,
    `C${px(0.05)} ${py(0.25)} ${px(0)} ${py(0.5)} ${px(0.16)} ${py(0.55)}`,
    `C${px(0)} ${py(0.66)} ${px(0.18)} ${py(0.9)} ${px(0.31)} ${py(0.8)}`,
    `C${px(0.4)} ${py(1)} ${px(0.7)} ${py(1)} ${px(0.8)} ${py(0.8)}`,
    `C${px(1)} ${py(0.8)} ${px(1)} ${py(0.6)} ${px(0.875)} ${py(0.5)}`,
    `C${px(1)} ${py(0.3)} ${px(0.8)} ${py(0.1)} ${px(0.625)} ${py(0.2)}`,
    `C${px(0.5)} ${py(0.05)} ${px(0.3)} ${py(0.05)} ${px(0.25)} ${py(0.25)}`,
    'Z',
  ].join('');
}

function ringD(cx: number, cy: number, rx: number, ry: number, irx: number, iry: number): string {
  const inner = `M${r(cx - irx)} ${r(cy)}A${r(irx)} ${r(iry)} 0 1 0 ${r(cx + irx)} ${r(cy)}A${r(irx)} ${r(iry)} 0 1 0 ${r(cx - irx)} ${r(cy)}Z`;
  return ellipseD(cx, cy, rx, ry) + inner;
}

const pointList = (pairs: readonly (readonly [number, number])[], x: number, y: number, w: number, h: number): Point[] =>
  pairs.map(([u, v]) => ({ x: x + u * w, y: y + v * h }));

interface Head {
  length: number;
  a: number;
  b: number;
}

const headOf = (main: number, cross: number, vertical: boolean, double: boolean): Head => {
  const length = vertical
    ? Math.min(0.45 * main, 0.75 * cross, double ? main / 2 : main)
    : Math.min(0.4 * main, 40, double ? main / 2 : main);
  const a = (vertical ? 0.2 : 0.25) * cross;
  return { length, a, b: cross - a };
};

const STAR_INNER = 0.382;
const STAR_BAND_W = 0.56;
const STAR_BAND_H = 0.31;
const STAR_X = Math.cos(Math.PI / 10);
const STAR_BOTTOM = Math.cos(Math.PI / 5);

function starPoints(cx: number, cy: number, rx: number, ry: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? 1 : STAR_INNER;
    out.push({ x: cx + rr * rx * Math.cos(angle), y: cy + rr * ry * Math.sin(angle) });
  }
  return out;
}

function bracePath(x: number, y: number, w: number, h: number, dir: Dir): string {
  const mirror = dir === 'right';
  const mx = x + w / 2;
  const X = (v: number): number => (mirror ? 2 * x + w - v : v);
  const cap = Math.max(0, Math.min(0.15 * h, h / 4));
  const my = y + h / 2;
  return [
    `M${r(X(x + w))} ${r(y)}`,
    `Q${r(X(mx))} ${r(y)} ${r(X(mx))} ${r(y + cap)}`,
    `V${r(my - cap)}`,
    `Q${r(X(mx))} ${r(my)} ${r(X(x))} ${r(my)}`,
    `Q${r(X(mx))} ${r(my)} ${r(X(mx))} ${r(my + cap)}`,
    `V${r(y + h - cap)}`,
    `Q${r(X(mx))} ${r(y + h)} ${r(X(x + w))} ${r(y + h)}`,
  ].join('');
}

function bracketPath(x: number, y: number, w: number, h: number, dir: Dir): string {
  const left = dir === 'left';
  const spine = left ? x : x + w;
  const tip = left ? x + 0.6 * w : x + 0.4 * w;
  return `M${r(tip)} ${r(y)}H${r(spine)}V${r(y + h)}H${r(tip)}`;
}

interface ArrowPoint {
  u: number;
  v: number;
}

function canonicalArrow(main: number, cross: number, head: Head, double: boolean): ArrowPoint[] {
  const { length: hl, a, b } = head;
  const mid = cross / 2;
  if (double) {
    return [
      { u: 0, v: mid },
      { u: hl, v: 0 },
      { u: hl, v: a },
      { u: main - hl, v: a },
      { u: main - hl, v: 0 },
      { u: main, v: mid },
      { u: main - hl, v: cross },
      { u: main - hl, v: b },
      { u: hl, v: b },
      { u: hl, v: cross },
    ];
  }
  return [
    { u: 0, v: a },
    { u: main - hl, v: a },
    { u: main - hl, v: 0 },
    { u: main, v: mid },
    { u: main - hl, v: cross },
    { u: main - hl, v: b },
    { u: 0, v: b },
  ];
}

function arrowPoints(dir: Dir, x: number, y: number, w: number, h: number, double: boolean): Point[] {
  const vertical = isVertical(dir);
  const main = vertical ? h : w;
  const cross = vertical ? w : h;
  const head = headOf(main, cross, vertical, double);
  const points = canonicalArrow(main, cross, head, double);
  return points.map(({ u, v }): Point => {
    if (dir === 'right') return { x: x + u, y: y + v };
    if (dir === 'left') return { x: x + w - u, y: y + v };
    if (dir === 'up') return { x: x + v, y: y + h - u };
    return { x: x + v, y: y + u };
  });
}

function arrowInset(dir: Dir, a: number, length: number, double: boolean): Insets {
  if (double) {
    return isVertical(dir) ? [a, length, a, length] : [length, a, length, a];
  }
  if (dir === 'right') return [0, a, length, a];
  if (dir === 'left') return [length, a, 0, a];
  if (dir === 'up') return [a, length, a, 0];
  return [a, 0, a, length];
}

function stepPoints(dir: Dir, x: number, y: number, w: number, h: number): Point[] {
  const vertical = isVertical(dir);
  const cross = vertical ? w : h;
  const main = vertical ? h : w;
  const n = Math.min(0.3 * cross, 20, main / 2);
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (dir === 'right') {
    return [
      { x, y },
      { x: x + w - n, y },
      { x: x + w, y: cy },
      { x: x + w - n, y: y + h },
      { x, y: y + h },
      { x: x + n, y: cy },
    ];
  }
  if (dir === 'left') {
    return [
      { x: x + w, y },
      { x: x + n, y },
      { x, y: cy },
      { x: x + n, y: y + h },
      { x: x + w, y: y + h },
      { x: x + w - n, y: cy },
    ];
  }
  if (dir === 'up') {
    return [
      { x, y: y + h },
      { x, y: y + n },
      { x: cx, y },
      { x: x + w, y: y + n },
      { x: x + w, y: y + h },
      { x: cx, y: y + h - n },
    ];
  }
  return [
    { x, y },
    { x, y: y + h - n },
    { x: cx, y: y + h },
    { x: x + w, y: y + h - n },
    { x: x + w, y },
    { x: cx, y: y + n },
  ];
}

function processPoints(dir: Dir, x: number, y: number, w: number, h: number): Point[] {
  const vertical = isVertical(dir);
  const cross = vertical ? w : h;
  const p = Math.min(0.3 * cross, 20);
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (dir === 'right') {
    return [
      { x, y },
      { x: x + w - p, y },
      { x: x + w, y: cy },
      { x: x + w - p, y: y + h },
      { x, y: y + h },
    ];
  }
  if (dir === 'left') {
    return [
      { x: x + w, y },
      { x: x + p, y },
      { x, y: cy },
      { x: x + p, y: y + h },
      { x: x + w, y: y + h },
    ];
  }
  if (dir === 'up') {
    return [
      { x, y: y + h },
      { x: x + w, y: y + h },
      { x: x + w, y: y + p },
      { x: cx, y },
      { x, y: y + p },
    ];
  }
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h - p },
    { x: cx, y: y + h },
    { x, y: y + h - p },
  ];
}

function calloutPath(x: number, y: number, w: number, h: number): string {
  const tail = Math.min(18, h);
  const rh = Math.max(0, h - tail);
  const rad = clamp(6, 0, Math.min(w, rh) / 2);
  const x1 = x + 0.2 * w;
  const x2 = x + 0.32 * w;
  const tipX = x + 0.15 * w;
  return [
    `M${r(x + rad)} ${r(y)}`,
    `H${r(x + w - rad)}`,
    `A${r(rad)} ${r(rad)} 0 0 1 ${r(x + w)} ${r(y + rad)}`,
    `V${r(y + rh - rad)}`,
    `A${r(rad)} ${r(rad)} 0 0 1 ${r(x + w - rad)} ${r(y + rh)}`,
    `H${r(x2)}`,
    `L${r(tipX)} ${r(y + h)}`,
    `L${r(x1)} ${r(y + rh)}`,
    `H${r(x + rad)}`,
    `A${r(rad)} ${r(rad)} 0 0 1 ${r(x)} ${r(y + rh - rad)}`,
    `V${r(y + rad)}`,
    `A${r(rad)} ${r(rad)} 0 0 1 ${r(x + rad)} ${r(y)}`,
    'Z',
  ].join('');
}

function ovalCalloutPath(x: number, y: number, w: number, h: number): string {
  const tail = Math.min(18, h);
  const rh = Math.max(0, h - tail);
  const cx = x + w / 2;
  const cy = y + rh / 2;
  const rx = w / 2;
  const ry = rh / 2;
  const baseX = (u: number): number => x + u * w;
  const baseY = (px: number): number => {
    const k = rx > 0 ? clamp((px - cx) / rx, -1, 1) : 0;
    return cy + ry * Math.sqrt(Math.max(0, 1 - k * k));
  };
  const leftX = baseX(0.2);
  const rightX = baseX(0.32);
  const left = { x: leftX, y: baseY(leftX) };
  const right = { x: rightX, y: baseY(rightX) };
  const tip = { x: baseX(0.15), y: y + h };
  return [
    `M${r(right.x)} ${r(right.y)}`,
    `A${r(rx)} ${r(ry)} 0 1 0 ${r(left.x)} ${r(left.y)}`,
    `L${r(tip.x)} ${r(tip.y)}`,
    'Z',
  ].join('');
}

function tapePath(x: number, y: number, w: number, h: number, a: number): string {
  const top = y + a;
  const bottom = y + h - a;
  const q = (v: number): number => r(v);
  const topWave = [
    `M${q(x)} ${q(top)}`,
    `C${q(x + 0.08 * w)} ${q(top)} ${q(x + 0.17 * w)} ${q(y)} ${q(x + 0.25 * w)} ${q(y)}`,
    `C${q(x + 0.33 * w)} ${q(y)} ${q(x + 0.42 * w)} ${q(top)} ${q(x + 0.5 * w)} ${q(top)}`,
    `C${q(x + 0.58 * w)} ${q(top)} ${q(x + 0.67 * w)} ${q(y + 2 * a)} ${q(x + 0.75 * w)} ${q(y + 2 * a)}`,
    `C${q(x + 0.83 * w)} ${q(y + 2 * a)} ${q(x + 0.92 * w)} ${q(top)} ${q(x + w)} ${q(top)}`,
  ].join('');
  const bottomWave = [
    `L${q(x + w)} ${q(bottom)}`,
    `C${q(x + 0.92 * w)} ${q(bottom)} ${q(x + 0.83 * w)} ${q(y + h - 2 * a)} ${q(x + 0.75 * w)} ${q(y + h - 2 * a)}`,
    `C${q(x + 0.67 * w)} ${q(y + h - 2 * a)} ${q(x + 0.58 * w)} ${q(bottom)} ${q(x + 0.5 * w)} ${q(bottom)}`,
    `C${q(x + 0.42 * w)} ${q(bottom)} ${q(x + 0.33 * w)} ${q(y + h)} ${q(x + 0.25 * w)} ${q(y + h)}`,
    `C${q(x + 0.17 * w)} ${q(y + h)} ${q(x + 0.08 * w)} ${q(bottom)} ${q(x)} ${q(bottom)}`,
    'Z',
  ].join('');
  return topWave + bottomWave;
}

const pentagonUnit: readonly (readonly [number, number])[] = [
  [0.5, 0],
  [1, 0.381966],
  [0.809017, 1],
  [0.190983, 1],
  [0, 0.381966],
];

const lightningUnit: readonly (readonly [number, number])[] = [
  [0.65, 0],
  [0.1, 0.58],
  [0.45, 0.58],
  [0.3, 1],
  [0.9, 0.36],
  [0.55, 0.36],
];

const heartPath = (x: number, y: number, w: number, h: number): string => {
  const q = r;
  const cx = x + w / 2;
  return [
    `M${q(cx)} ${q(y + h)}`,
    `C${q(x + 0.25 * w)} ${q(y + 0.75 * h)} ${q(x)} ${q(y + 0.55 * h)} ${q(x)} ${q(y + 0.3 * h)}`,
    `C${q(x)} ${q(y + 0.12 * h)} ${q(x + 0.12 * w)} ${q(y)} ${q(x + 0.28 * w)} ${q(y)}`,
    `C${q(x + 0.4 * w)} ${q(y)} ${q(cx)} ${q(y + 0.1 * h)} ${q(cx)} ${q(y + 0.22 * h)}`,
    `C${q(cx)} ${q(y + 0.1 * h)} ${q(x + 0.6 * w)} ${q(y)} ${q(x + 0.72 * w)} ${q(y)}`,
    `C${q(x + 0.88 * w)} ${q(y)} ${q(x + w)} ${q(y + 0.12 * h)} ${q(x + w)} ${q(y + 0.3 * h)}`,
    `C${q(x + w)} ${q(y + 0.55 * h)} ${q(x + 0.75 * w)} ${q(y + 0.75 * h)} ${q(cx)} ${q(y + h)}`,
    'Z',
  ].join('');
};

type GrowingRecipe = GeometryRecipe & { fit: GeometryRecipe['fit'] & GrowthFit };

const directionGrowth: NonNullable<GrowthFit['grow']> = (params: GeometryParams) =>
  params.direction === 'up' || params.direction === 'down' ? 'h' : 'w';

const starRecipe: GrowingRecipe = {
  build({ box }) {
    const { x, y, w, h, cx } = dims(box);
    const rx = w / (2 * STAR_X);
    const ry = h / (1 + STAR_BOTTOM);
    const cy = y + ry;
    const d = polygonD(starPoints(cx, cy, rx, ry));
    const bandW = STAR_BAND_W * w;
    const bandH = STAR_BAND_H * h;
    return {
      parts: [pathPart(d, 'body')],
      body: 0,
      outline: d,
      inset: [
        cx - bandW / 2 - x,
        cy - bandH / 2 - y,
        x + w - (cx + bandW / 2),
        y + h - (cy + bandH / 2),
      ],
    };
  },
  fit: { mode: 'box', grow: 'h' },
  minSize: { w: 80, h: 76 },
};

const blockArrow: GrowingRecipe = {
  build(input) {
    const { x, y, w, h } = dims(input.box);
    const dir = dirOf(input, 'right');
    const vertical = isVertical(dir);
    const { length, a } = headOf(vertical ? h : w, vertical ? w : h, vertical, false);
    const d = polygonD(arrowPoints(dir, x, y, w, h, false));
    return { parts: [pathPart(d, 'body')], body: 0, outline: d, inset: arrowInset(dir, a, length, false) };
  },
  fit: { mode: 'box', grow: directionGrowth },
  minSize: { w: 60, h: 60 },
};

const doubleArrow: GrowingRecipe = {
  build(input) {
    const { x, y, w, h } = dims(input.box);
    const dir = dirOf(input, 'right');
    const vertical = isVertical(dir);
    const { length, a } = headOf(vertical ? h : w, vertical ? w : h, vertical, true);
    const d = polygonD(arrowPoints(dir, x, y, w, h, true));
    return { parts: [pathPart(d, 'body')], body: 0, outline: d, inset: arrowInset(dir, a, length, true) };
  },
  fit: { mode: 'box', grow: directionGrowth },
  minSize: { w: 60, h: 60 },
};

export const GENERAL_GEOMETRY: GeometryFamily<GeneralGeometry> = {
  triangle: {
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
        inset: [0.225 * w, 0.45 * h, 0.225 * w, 0.05 * h],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 100, h: 80 },
  },
  'right-triangle': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const d = polygonD([
        { x, y },
        { x, y: y + h },
        { x: x + w, y: y + h },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, 0.5 * h, 0.5 * w, 0],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 100, h: 80 },
  },
  pentagon: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const d = polygonD(pointList(pentagonUnit, x, y, w, h));
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0.19 * w, 0.24 * h, 0.19 * w, 0.02 * h],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 100, h: 95 },
  },
  octagon: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const c = Math.min(0.29 * Math.min(w, h), w / 2, h / 2);
      const d = polygonD([
        { x: x + c, y },
        { x: x + w - c, y },
        { x: x + w, y: y + c },
        { x: x + w, y: y + h - c },
        { x: x + w - c, y: y + h },
        { x: x + c, y: y + h },
        { x, y: y + h - c },
        { x, y: y + c },
      ]);
      const lr = clamp((w - h + 2 * c) / 4, 0, c);
      const tb = c - lr;
      return { parts: [pathPart(d, 'body')], body: 0, outline: d, inset: [lr, tb, lr, tb] };
    },
    fit: { mode: 'box' },
    minSize: { w: 100, h: 100 },
  },
  star: starRecipe,
  cross: {
    build({ box }) {
      const { x, y, w, h, cx, cy } = dims(box);
      const vw = 0.33 * w;
      const vh = 0.33 * h;
      const l = cx - vw / 2;
      const rr = cx + vw / 2;
      const t = cy - vh / 2;
      const b = cy + vh / 2;
      const d = polygonD([
        { x: l, y },
        { x: rr, y },
        { x: rr, y: t },
        { x: x + w, y: t },
        { x: x + w, y: b },
        { x: rr, y: b },
        { x: rr, y: y + h },
        { x: l, y: y + h },
        { x: l, y: b },
        { x, y: b },
        { x, y: t },
        { x: l, y: t },
      ]);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0.335 * w, 0.335 * h, 0.335 * w, 0.335 * h],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 100, h: 100 },
  },
  trapezoid: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const s = Math.min(0.2 * w, 0.4 * h);
      const d = polygonD([
        { x: x + s, y },
        { x: x + w - s, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ]);
      return { parts: [pathPart(d, 'body')], body: 0, outline: d, inset: [s, 0, s, 0] };
    },
    fit: { mode: 'box' },
    minSize: { w: 120, h: 60 },
  },
  cloud: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const d = cloudD(x, y, w, h);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0.19 * w, 0.26 * h, 0.19 * w, 0.18 * h],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 120, h: 80 },
  },
  card: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const c = Math.min(15, w / 2, h / 2);
      const d = polygonD([
        { x: x + c, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
        { x, y: y + c },
      ]);
      return { parts: [pathPart(d, 'body')], body: 0, outline: d, inset: [0, 0, 0, 0] };
    },
    fit: { mode: 'box' },
    minSize: { w: 120, h: 80 },
  },
  callout: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const tail = Math.min(18, h);
      const d = calloutPath(x, y, w, h);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, 0, 0, tail],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 140, h: 90 },
  },
  'callout-oval': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const tail = Math.min(18, h);
      const rh = Math.max(0, h - tail);
      const d = ovalCalloutPath(x, y, w, h);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [ELLIPSE_INSET * w, ELLIPSE_INSET * rh, ELLIPSE_INSET * w, tail + ELLIPSE_INSET * rh],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 140, h: 90 },
  },
  'callout-cloud': {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const ch = 0.8 * h;
      const cloud = cloudD(x, y, w, ch);
      const r1 = Math.min(0.09 * w, 0.08 * h);
      const bubbles = [
        { x: x + 0.28 * w, y: y + 0.82 * h, r: r1 },
        { x: x + 0.16 * w, y: y + 0.9 * h, r: r1 * 0.66 },
        { x: x + 0.07 * w, y: y + 0.955 * h, r: r1 * 0.42 },
      ];
      const circles = bubbles.map((b) => ellipsePart(b.x, b.y, b.r, b.r, 'body'));
      const outline = [cloud, ...bubbles.map((b) => ellipseD(b.x, b.y, b.r, b.r))].join(' ');
      const top = 0.26 * ch;
      const height = 0.56 * ch;
      return {
        parts: [pathPart(cloud, 'body'), ...circles],
        body: 0,
        outline,
        inset: [0.19 * w, top, 0.19 * w, h - top - height],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 140, h: 90 },
  },
  tape: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const a = Math.min(0.1 * h, 10);
      const d = tapePath(x, y, w, h, a);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0, 2 * a, 0, 2 * a],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 120, h: 80 },
  },
  step: {
    build(input) {
      const { x, y, w, h } = dims(input.box);
      const dir = dirOf(input, 'right');
      const vertical = isVertical(dir);
      const d = polygonD(stepPoints(dir, x, y, w, h));
      const n = Math.min(0.3 * (vertical ? w : h), 20, (vertical ? h : w) / 2);
      const inset = vertical ? ([0, n, 0, n] as const) : ([n, 0, n, 0] as const);
      return { parts: [pathPart(d, 'body')], body: 0, outline: d, inset };
    },
    fit: { mode: 'box' },
    minSize: { w: 120, h: 60 },
  },
  'process-arrow': {
    build(input) {
      const { x, y, w, h } = dims(input.box);
      const dir = dirOf(input, 'right');
      const vertical = isVertical(dir);
      const d = polygonD(processPoints(dir, x, y, w, h));
      const p = Math.min(0.3 * (vertical ? w : h), 20);
      const inset =
        dir === 'right'
          ? ([0, 0, p, 0] as const)
          : dir === 'left'
            ? ([p, 0, 0, 0] as const)
            : dir === 'up'
              ? ([0, p, 0, 0] as const)
              : ([0, 0, 0, p] as const);
      return { parts: [pathPart(d, 'body')], body: 0, outline: d, inset };
    },
    fit: { mode: 'box' },
    minSize: { w: 120, h: 60 },
  },
  heart: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const d = heartPath(x, y, w, h);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0.14 * w, 0.22 * h, 0.14 * w, 0.37 * h],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 100, h: 90 },
  },
  lightning: {
    build({ box }) {
      const { x, y, w, h } = dims(box);
      const d = polygonD(pointList(lightningUnit, x, y, w, h));
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: d,
        inset: [0.25 * w, 0.25 * h, 0.25 * w, 0.25 * h],
      };
    },
    fit: { mode: 'caption' },
    minSize: { w: 60, h: 100 },
  },
  donut: {
    build({ box }) {
      const { w, h, cx, cy } = dims(box);
      const rx = w / 2;
      const ry = h / 2;
      const d = ringD(cx, cy, rx, ry, rx * 0.5, ry * 0.5);
      return {
        parts: [pathPart(d, 'body')],
        body: 0,
        outline: ellipseD(cx, cy, rx, ry),
        inset: [0.25 * w, 0.25 * h, 0.25 * w, 0.25 * h],
      };
    },
    fit: { mode: 'caption' },
    minSize: { w: 100, h: 100 },
  },
  'no-symbol': {
    build({ box }) {
      const { w, h, cx, cy } = dims(box);
      const rx = w / 2;
      const ry = h / 2;
      const k = Math.SQRT1_2;
      const bar = `M${r(cx - k * rx)} ${r(cy - k * ry)}L${r(cx + k * rx)} ${r(cy + k * ry)}`;
      const outer = ellipseD(cx, cy, rx, ry);
      return {
        parts: [ellipsePart(cx, cy, rx, ry, 'body'), pathPart(bar, 'detail')],
        body: 0,
        outline: outer,
        inset: [0.1464 * w, 0.1464 * h, 0.1464 * w, 0.1464 * h],
      };
    },
    fit: { mode: 'caption' },
    minSize: { w: 100, h: 100 },
  },
  frame: {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const b = Math.min(10, w / 2, h / 2);
      const rad = cornerOf(params, 0, w, h);
      const outer = rectD(x, y, w, h, rad);
      return {
        parts: [rectPart(x, y, w, h, rad, 'body'), rectPart(x + b, y + b, w - 2 * b, h - 2 * b, Math.max(0, rad - b), 'detail')],
        body: 0,
        outline: outer,
        inset: [b, b, b, b],
      };
    },
    fit: { mode: 'box' },
    minSize: { w: 160, h: 100 },
    corners: true,
  },
  'person-silhouette': {
    build({ box }) {
      const { x, y, w, h, cx } = dims(box);
      const d = 0.38 * Math.min(w, h);
      const gap = 0.04 * h;
      const headD = ellipseD(cx, y + d / 2, d / 2, d / 2);
      const top = y + d + gap;
      const sh = Math.max(0, h - d - gap);
      const rad = Math.min(w / 2, sh);
      const shoulders = [
        `M${r(x)} ${r(y + h)}`,
        `V${r(top + rad)}`,
        `A${r(rad)} ${r(rad)} 0 0 1 ${r(x + rad)} ${r(top)}`,
        `H${r(x + w - rad)}`,
        `A${r(rad)} ${r(rad)} 0 0 1 ${r(x + w)} ${r(top + rad)}`,
        `V${r(y + h)}`,
        'Z',
      ].join('');
      return {
        parts: [
          ellipsePart(cx, y + d / 2, d / 2, d / 2, 'body'),
          pathPart(shoulders, 'body'),
        ],
        body: undefined,
        outline: `${headD} ${shoulders}`,
        inset: [0, d + gap, 0, 0],
      };
    },
    fit: { mode: 'caption' },
    minSize: { w: 60, h: 80 },
  },
  brace: {
    build(input) {
      const { x, y, w, h } = dims(input.box);
      const dir = dirOf(input, 'left');
      const d = bracePath(x, y, w, h, dir);
      return {
        parts: [pathPart(d, 'detail')],
        body: undefined,
        outline: d,
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'none' },
    minSize: SLIM,
  },
  bracket: {
    build(input) {
      const { x, y, w, h } = dims(input.box);
      const dir = dirOf(input, 'left');
      const d = bracketPath(x, y, w, h, dir);
      return {
        parts: [pathPart(d, 'detail')],
        body: undefined,
        outline: d,
        inset: [0, 0, 0, 0],
      };
    },
    fit: { mode: 'none' },
    minSize: SLIM,
  },
  swimlane: {
    build(input) {
      const { x, y, w, h } = dims(input.box);
      const dir = dirOf(input, 'down');
      const vertical = dir === 'left' || dir === 'right';
      const rad = rowsCorner(input.params, 0, w, h);
      let d: string;
      let inset: readonly [number, number, number, number];
      if (vertical) {
        const band = Math.min(w / 2, Math.max(30, 0.25 * w));
        const lineX = dir === 'right' ? x + band : x + w - band;
        const drop = cornerInset(rad, band);
        d = `M${r(lineX)} ${r(y + drop)}V${r(y + h - drop)}`;
        inset = dir === 'right' ? [0, 0, w - band, 0] : [w - band, 0, 0, 0];
      } else {
        const band = Math.min(h / 2, 30);
        const lineY = dir === 'down' ? y + band : y + h - band;
        const drop = cornerInset(rad, band);
        d = `M${r(x + drop)} ${r(lineY)}H${r(x + w - drop)}`;
        inset = dir === 'down' ? [0, 0, 0, h - band] : [0, h - band, 0, 0];
      }
      return {
        parts: [rectPart(x, y, w, h, rad, 'body'), pathPart(d, 'detail')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset,
      };
    },
    fit: { mode: 'band' },
    minSize: { w: 48, h: 48 },
    corners: true,
  },
  'group-box': {
    build({ box, params }) {
      const { x, y, w, h } = dims(box);
      const rad = rowsCorner(params, 8, w, h);
      const band = Math.min(h / 2, 28);
      return {
        parts: [rectPart(x, y, w, h, rad, 'body', 'dashed')],
        body: 0,
        outline: rectD(x, y, w, h, rad),
        inset: [0, 0, 0, h - band],
      };
    },
    fit: { mode: 'band' },
    minSize: { w: 48, h: 48 },
    corners: true,
  },
  'block-arrow': blockArrow,
  'block-arrow-double': doubleArrow,
};
