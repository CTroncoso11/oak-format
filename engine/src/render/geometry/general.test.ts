import { describe, expect, it } from 'vitest';
import type { GeometryParams } from '../../model/kinds.js';
import type { Box } from '../geometry.js';
import { drawGeometry, type GeometryRecipe } from '../shape-geometry.js';
import { GENERAL_GEOMETRY } from './general.js';
import { checkRecipes } from '../../test-utils/geometry-conformance.js';
import type { GeneralGeometry } from '../../model/kinds.js';
import { renderShapes } from '../overlay.js';
import { fitLabel, type GrowthFit } from '../text-fit.js';
import { SHAPE_TEXT, lineHeight } from '../text-style.js';
import { catalogEntry } from '../../model/catalog.js';
import type { Shape } from '../../types.js';

const LONG_LABEL = 'Etiqueta bastante larga que debe envolver en varias lineas dentro de la forma';
const labelBlock = (text: string) => ({
  text,
  style: { size: SHAPE_TEXT.size, weight: SHAPE_TEXT.weight },
  lineH: lineHeight(SHAPE_TEXT.size),
  cls: 'sh-t',
});

function shapeSize(s: Shape): { w: number; h: number } {
  const svg = renderShapes([s]).svg;
  const m = new RegExp(`data-id="${s.id}"[^>]*data-w="([\\d.]+)" data-h="([\\d.]+)"`).exec(svg);
  return { w: Number(m?.[1]), h: Number(m?.[2]) };
}

function fitSize(id: string, text: string): { w: number; h: number } {
  const entry = catalogEntry(id);
  if (!entry) throw new Error(`missing catalog entry ${id}`);
  const fit = fitLabel({ geometry: entry.geometry, params: entry.params ?? {}, blocks: text ? [labelBlock(text)] : [], floor: entry.size });
  return fit.size;
}

function edgesCross(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }, d: { x: number; y: number }): boolean {
  const cross = (p: { x: number; y: number }, q: { x: number; y: number }, r: { x: number; y: number }): number =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function isSimplePolygon(pts: readonly { x: number; y: number }[]): boolean {
  if (pts.length < 3) return false;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    for (let j = i + 1; j < pts.length; j++) {
      if (j === i || (j + 1) % pts.length === i || j === (i + 1) % pts.length) continue;
      const c = pts[j]!;
      const d = pts[(j + 1) % pts.length]!;
      if (edgesCross(a, b, c, d)) return false;
    }
  }
  return true;
}

const box = (w: number, h: number): Box => ({ x: 0, y: 0, width: w, height: h });
const near = (a: number, b: number, digits = 1): void => expect(a).toBeCloseTo(b, digits);
const nums = (d: string): number[] => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const pairs = (d: string): { x: number; y: number }[] => {
  const v = nums(d);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i + 1 < v.length; i += 2) out.push({ x: v[i] ?? 0, y: v[i + 1] ?? 0 });
  return out;
};

function drawing(id: GeneralGeometry, b: Box, params: GeometryParams = {}) {
  return drawGeometry(id, b, { params });
}

function pathOf(id: GeneralGeometry, b: Box, params: GeometryParams = {}): string {
  const part = drawing(id, b, params).parts[0];
  expect(part?.tag, id).toBe('path');
  if (part?.tag !== 'path') throw new Error(`${id}: expected a path`);
  return part.d;
}

describe('general geometry', () => {
  checkRecipes(GENERAL_GEOMETRY);

  it('matches the fit mode of the catalog table', () => {
    const expected: Record<string, string> = {
      triangle: 'box',
      'right-triangle': 'box',
      pentagon: 'box',
      octagon: 'box',
      star: 'box',
      cross: 'box',
      trapezoid: 'box',
      cloud: 'box',
      card: 'box',
      callout: 'box',
      'callout-oval': 'box',
      'callout-cloud': 'box',
      tape: 'box',
      step: 'box',
      'process-arrow': 'box',
      heart: 'box',
      lightning: 'caption',
      donut: 'caption',
      'no-symbol': 'caption',
      frame: 'box',
      'person-silhouette': 'caption',
      brace: 'none',
      bracket: 'none',
      swimlane: 'band',
      'group-box': 'band',
      'block-arrow': 'box',
      'block-arrow-double': 'box',
    };
    for (const [id, mode] of Object.entries(expected)) {
      expect(GENERAL_GEOMETRY[id as GeneralGeometry].fit.mode, id).toBe(mode);
    }
    const starFit = GENERAL_GEOMETRY.star.fit as GeometryRecipe['fit'] & GrowthFit;
    expect(starFit).toEqual({ mode: 'box', grow: 'h' });
    const arrowFit = GENERAL_GEOMETRY['block-arrow'].fit as GeometryRecipe['fit'] & GrowthFit;
    const verticalGrowth = arrowFit.grow;
    expect(typeof verticalGrowth).toBe('function');
    if (typeof verticalGrowth === 'function') {
      expect(verticalGrowth({ direction: 'up' })).toBe('h');
      expect(verticalGrowth({ direction: 'down' })).toBe('h');
      expect(verticalGrowth({ direction: 'right' })).toBe('w');
      expect(verticalGrowth({ direction: 'left' })).toBe('w');
    }
    expect(GENERAL_GEOMETRY.brace.minSize).toEqual({ w: 8, h: 24 });
    expect(GENERAL_GEOMETRY.bracket.minSize).toEqual({ w: 8, h: 24 });
    expect(GENERAL_GEOMETRY.star.minSize).toEqual({ w: 80, h: 76 });
    expect(GENERAL_GEOMETRY.cloud.minSize).toEqual({ w: 120, h: 80 });
    expect(GENERAL_GEOMETRY.heart.minSize).toEqual({ w: 100, h: 90 });
    expect(GENERAL_GEOMETRY['block-arrow'].minSize).toEqual({ w: 60, h: 60 });
    expect(GENERAL_GEOMETRY['block-arrow-double'].minSize).toEqual({ w: 60, h: 60 });
  });

  it('triangle puts the apex top centre and insets the lower trapezoid band', () => {
    const d = pathOf('triangle', box(100, 80));
    expect(pairs(d)).toEqual([
      { x: 50, y: 0 },
      { x: 100, y: 80 },
      { x: 0, y: 80 },
    ]);
    const inner = drawing('triangle', box(100, 80)).inner;
    expect(inner).toEqual({ x: 22.5, y: 36, width: 55, height: 40 });
  });

  it('right-triangle keeps the right angle at the bottom-left', () => {
    const pts = pairs(pathOf('right-triangle', box(100, 80)));
    expect(pts).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 80 },
      { x: 100, y: 80 },
    ]);
    expect(drawing('right-triangle', box(100, 80)).inner).toEqual({ x: 0, y: 40, width: 50, height: 40 });
  });

  it('pentagon is a regular five-sided shape fitted to the box', () => {
    const pts = pairs(pathOf('pentagon', box(100, 95)));
    expect(pts).toHaveLength(5);
    expect(pts[0]).toEqual({ x: 50, y: 0 });
    expect(Math.min(...pts.map((p) => p.x))).toBe(0);
    expect(Math.max(...pts.map((p) => p.x))).toBe(100);
    expect(Math.max(...pts.map((p) => p.y))).toBe(95);
    const sides = pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length] ?? { x: 0, y: 0 };
      return Math.hypot(p.x - q.x, p.y - q.y);
    });
    const mean = sides.reduce((a, b) => a + b, 0) / sides.length;
    for (const side of sides) near(side, mean, 1);
  });

  it('octagon cuts 0.29 of the short side and fits the largest centred inner box', () => {
    const pts = pairs(pathOf('octagon', box(100, 100)));
    expect(pts).toHaveLength(8);
    expect(pts[0]).toEqual({ x: 29, y: 0 });
    expect(pts[1]).toEqual({ x: 71, y: 0 });
    const inner = drawing('octagon', box(100, 100)).inner;
    near(inner.x, 14.5, 3);
    near(inner.y, 14.5, 3);
    near(inner.width, 71, 3);
    near(inner.height, 71, 3);
    const wide = pairs(pathOf('octagon', box(120, 80)));
    expect(wide[0]).toEqual({ x: 23.2, y: 0 });
    expect(wide[2]).toEqual({ x: 120, y: 23.2 });
    const wideInner = drawing('octagon', box(120, 80)).inner;
    near(wideInner.width, 76.8, 3);
    near(wideInner.height, 76.8, 3);
  });

  it('pentagon keeps text in the wide lower band between its slanted sides', () => {
    const inner = drawing('pentagon', box(100, 95)).inner;
    expect(inner).toEqual({ x: 19, y: 22.8, width: 62, height: 70.3 });
  });

  it('star has inner radius 0.382R and a centered text band of 0.56w × 0.31h', () => {
    const b = box(100, 95);
    const pts = pairs(pathOf('star', b));
    expect(pts).toHaveLength(10);
    const rx = 100 / (2 * Math.cos(Math.PI / 10));
    const ry = 95 / (1 + Math.cos(Math.PI / 5));
    const centre = { x: 50, y: ry };
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i] ?? { x: 0, y: 0 };
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? 1 : 0.382;
      near(p.x, centre.x + rr * rx * Math.cos(angle), 1);
      near(p.y, centre.y + rr * ry * Math.sin(angle), 1);
    }
    const unit = (p: { x: number; y: number }): number => Math.hypot((p.x - centre.x) / rx, (p.y - centre.y) / ry);
    near(unit(pts[0] ?? { x: 0, y: 0 }), 1, 1);
    near(unit(pts[1] ?? { x: 0, y: 0 }), 0.382, 3);
    const inner = drawing('star', b).inner;
    near(inner.width, 0.56 * 100, 2);
    near(inner.height, 0.31 * 95, 2);
    near(inner.x + inner.width / 2, centre.x, 2);
    near(inner.y + inner.height / 2, centre.y, 2);
  });

  it('star keeps its default box unlabelled and stays within 1.15× with a short label', () => {
    expect(shapeSize({ id: 's0', kind: 'star', x: 0, y: 0, fill: false })).toEqual({ w: 80, h: 76 });
    const labelled = shapeSize({ id: 's1', kind: 'star', x: 0, y: 0, text: 'Estrella', fill: false });
    expect(labelled.w).toBeLessThanOrEqual(80 * 1.15);
    expect(labelled.h).toBeLessThanOrEqual(76 * 1.15);
    expect(fitSize('gen-star', 'Estrella')).toEqual(labelled);
  });

  it('cross uses 0.33 arm thickness on each axis', () => {
    const pts = pairs(pathOf('cross', box(120, 80)));
    expect(pts).toHaveLength(12);
    const inner = drawing('cross', box(120, 80)).inner;
    near(inner.width, 0.33 * 120, 1);
    near(inner.height, 0.33 * 80, 1);
    near(inner.x, (120 - 0.33 * 120) / 2, 1);
    near(inner.y, (80 - 0.33 * 80) / 2, 1);
    expect(pts).toContainEqual({ x: 40.2, y: 0 });
  });

  it('trapezoid uses slope min(0.2w, 0.4h) with the wide base at the bottom', () => {
    const wide = pairs(pathOf('trapezoid', box(120, 60)));
    expect(wide).toEqual([
      { x: 24, y: 0 },
      { x: 96, y: 0 },
      { x: 120, y: 60 },
      { x: 0, y: 60 },
    ]);
    const veryWide = pairs(pathOf('trapezoid', box(300, 60)));
    expect(veryWide[0]).toEqual({ x: 24, y: 0 });
    const tall = pairs(pathOf('trapezoid', box(100, 100)));
    expect(tall[0]).toEqual({ x: 20, y: 0 });
    const inner = drawing('trapezoid', box(120, 60)).inner;
    expect(inner).toEqual({ x: 24, y: 0, width: 72, height: 60 });
  });

  it('cloud follows the draw.io path and gives text a lowered 0.62w × 0.56h box', () => {
    const d = pathOf('cloud', box(120, 80));
    expect((d.match(/C/g) ?? []).length).toBe(6);
    expect(d.startsWith('M30 20')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    const inner = drawing('cloud', box(120, 80)).inner;
    near(inner.x, 0.19 * 120);
    near(inner.y, 0.26 * 80);
    near(inner.width, 0.62 * 120);
    near(inner.height, 0.56 * 80);
    near(inner.y + inner.height / 2, 40 + 0.04 * 80);
  });

  it('card cuts the top-left corner by 15', () => {
    expect(pairs(pathOf('card', box(120, 80)))).toEqual([
      { x: 15, y: 0 },
      { x: 120, y: 0 },
      { x: 120, y: 80 },
      { x: 0, y: 80 },
      { x: 0, y: 15 },
    ]);
    expect(pairs(pathOf('card', box(20, 10)))[0]).toEqual({ x: 5, y: 0 });
    expect(drawing('card', box(120, 80)).inner).toEqual({ x: 0, y: 0, width: 120, height: 80 });
  });

  it('callout keeps its inner box in the rounded rect above the 18px tail', () => {
    const d = pathOf('callout', box(140, 90));
    expect(d).toContain('H44.8');
    expect(d).toContain('L21 90');
    expect(d).toContain('L28 72');
    const inner = drawing('callout', box(140, 90)).inner;
    expect(inner).toEqual({ x: 0, y: 0, width: 140, height: 72 });
  });

  it('callout-oval combines an ellipse with a tail and keeps text off the tail', () => {
    const d = pathOf('callout-oval', box(140, 90));
    expect(d).toContain('A70 36 0 1 0');
    expect(d).toContain('L21 90Z');
    const inner = drawing('callout-oval', box(140, 90)).inner;
    near(inner.y, 72 * (1 - Math.SQRT1_2) / 2);
    near(inner.height, 72 * Math.SQRT1_2);
    expect(inner.y + inner.height).toBeLessThan(72);
  });

  it('callout-cloud puts the cloud in the top 80% and three shrinking bubbles down-left', () => {
    const d = drawing('callout-cloud', box(140, 90));
    expect(d.parts.map((p) => p.tag)).toEqual(['path', 'ellipse', 'ellipse', 'ellipse']);
    const bubbles = d.parts.slice(1).map((p) => {
      if (p.tag !== 'ellipse') throw new Error('expected ellipse');
      return p;
    });
    const [b1, b2, b3] = bubbles;
    expect(b1 && b2 && b3).toBeTruthy();
    if (b1 && b2 && b3) {
      expect(b1.rx).toBeGreaterThan(b2.rx);
      expect(b2.rx).toBeGreaterThan(b3.rx);
      expect(b1.cx).toBeGreaterThan(b2.cx);
      expect(b2.cx).toBeGreaterThan(b3.cx);
      expect(b1.cy).toBeLessThan(b2.cy);
      expect(b2.cy).toBeLessThan(b3.cy);
    }
    const cloud = d.parts[0];
    if (cloud?.tag === 'path') expect((cloud.d.match(/C/g) ?? []).length).toBe(6);
    near(d.inner.width, 0.62 * 140);
    near(d.inner.height, 0.56 * 0.8 * 90);
    near(d.inner.y, 0.26 * 0.8 * 90);
  });

  it('tape waves have amplitude min(0.1h, 10) and keep text between the waves', () => {
    const d = pathOf('tape', box(120, 80));
    expect(d.startsWith('M0 8C')).toBe(true);
    const inner = drawing('tape', box(120, 80)).inner;
    near(inner.y, 16);
    near(inner.height, 80 - 32);
    const tall = drawing('tape', box(120, 200)).inner;
    near(tall.y, 20);
    near(tall.height, 160);
  });

  it('step is a chevron whose notch is min(0.3 cross axis, 20)', () => {
    expect(pairs(pathOf('step', box(120, 60), { direction: 'right' }))).toEqual([
      { x: 0, y: 0 },
      { x: 102, y: 0 },
      { x: 120, y: 30 },
      { x: 102, y: 60 },
      { x: 0, y: 60 },
      { x: 18, y: 30 },
    ]);
    const inner = drawing('step', box(120, 60), { direction: 'right' }).inner;
    expect(inner).toEqual({ x: 18, y: 0, width: 84, height: 60 });
    const up = pairs(pathOf('step', box(60, 120), { direction: 'up' }));
    expect(up).toContainEqual({ x: 30, y: 0 });
    expect(up).toContainEqual({ x: 30, y: 102 });
  });

  it('process-arrow points by min(0.3 cross axis, 20) and swaps axes vertically', () => {
    expect(pairs(pathOf('process-arrow', box(120, 60), { direction: 'right' }))).toEqual([
      { x: 0, y: 0 },
      { x: 102, y: 0 },
      { x: 120, y: 30 },
      { x: 102, y: 60 },
      { x: 0, y: 60 },
    ]);
    expect(drawing('process-arrow', box(120, 60), { direction: 'right' }).inner).toEqual({ x: 0, y: 0, width: 102, height: 60 });
    expect(drawing('process-arrow', box(120, 60), { direction: 'left' }).inner).toEqual({ x: 18, y: 0, width: 102, height: 60 });
    const up = drawing('process-arrow', box(60, 120), { direction: 'up' });
    expect(up.inner).toEqual({ x: 0, y: 18, width: 60, height: 102 });
    expect(pairs(pathOf('process-arrow', box(60, 120), { direction: 'up' }))).toContainEqual({ x: 30, y: 0 });
  });

  it('heart is symmetric with lobes on top, the tip at the bottom centre and a wide middle box', () => {
    const pts = pairs(pathOf('heart', box(100, 90)));
    expect(pts.some((p) => p.x === 50 && p.y === 90)).toBe(true);
    expect(Math.min(...pts.map((p) => p.y))).toBe(0);
    for (const p of pts) {
      expect(pts.some((q) => Math.abs(q.x - (100 - p.x)) < 0.11 && Math.abs(q.y - p.y) < 0.11)).toBe(true);
    }
    expect((pathOf('heart', box(100, 90)).match(/C/g) ?? []).length).toBe(6);
    const inner = drawing('heart', box(100, 90)).inner;
    near(inner.x, 14, 3);
    near(inner.y, 19.8, 3);
    near(inner.width, 72, 3);
    near(inner.height, 36.9, 3);
  });

  it('lightning is a six-point bolt with caption fit', () => {
    const pts = pairs(pathOf('lightning', box(60, 100)));
    expect(pts).toEqual([
      { x: 39, y: 0 },
      { x: 6, y: 58 },
      { x: 27, y: 58 },
      { x: 18, y: 100 },
      { x: 54, y: 36 },
      { x: 33, y: 36 },
    ]);
  });

  it('donut draws an outer and an inverse inner subpath for the even-odd ring', () => {
    const drawingDonut = drawing('donut', box(100, 100));
    const part = drawingDonut.parts[0];
    expect(part?.tag).toBe('path');
    if (part?.tag !== 'path') return;
    expect((part.d.match(/M/g) ?? []).length).toBe(2);
    expect(part.d).toContain('A50 50 0 1 1 100 50');
    expect(part.d).toContain('A25 25 0 1 0 75 50');
    expect((drawingDonut.outline.match(/M/g) ?? []).length).toBe(1);
    expect(drawingDonut.outline).not.toContain('A25 25');
    const inner = drawingDonut.inner;
    expect(inner).toEqual({ x: 25, y: 25, width: 50, height: 50 });
  });

  it('no-symbol draws a ring plus a corner-to-corner diagonal bar', () => {
    const d = drawing('no-symbol', box(100, 100));
    expect(d.parts.map((p) => p.tag)).toEqual(['ellipse', 'path']);
    const ring = d.parts[0];
    if (ring?.tag === 'ellipse') {
      expect(ring.rx).toBe(50);
      expect(ring.ry).toBe(50);
    }
    const bar = d.parts[1];
    if (bar?.tag === 'path') {
      const v = nums(bar.d);
      near(v[0] ?? 0, 50 - 50 * Math.SQRT1_2);
      near(v[1] ?? 0, 50 - 50 * Math.SQRT1_2);
      near(v[2] ?? 0, 50 + 50 * Math.SQRT1_2);
      near(v[3] ?? 0, 50 + 50 * Math.SQRT1_2);
    }
  });

  it('frame uses a 10px border and its inner box is the inner rectangle', () => {
    const d = drawing('frame', box(160, 100));
    expect(d.parts[0]).toMatchObject({ tag: 'rect', x: 0, y: 0, w: 160, h: 100, role: 'body' });
    expect(d.parts[1]).toMatchObject({ tag: 'rect', x: 10, y: 10, w: 140, h: 80, role: 'detail' });
    expect(d.inner).toEqual({ x: 10, y: 10, width: 140, height: 80 });
  });

  it('person-silhouette draws a 0.38 min-side head above rounded shoulders', () => {
    const d = drawing('person-silhouette', box(60, 80));
    expect(d.body).toBeUndefined();
    expect((d.outline.match(/M/g) ?? []).length).toBe(2);
    const head = d.parts[0];
    expect(head?.tag).toBe('ellipse');
    if (head?.tag === 'ellipse') {
      near(head.rx, 0.38 * 60 / 2);
      near(head.ry, 0.38 * 60 / 2);
      near(head.cx, 30);
      near(head.cy, (0.38 * 60) / 2);
    }
    const shoulders = d.parts[1];
    expect(shoulders?.tag).toBe('path');
    if (shoulders?.tag === 'path') {
      expect(shoulders.d.startsWith('M0 80V')).toBe(true);
      expect(shoulders.d).toContain('A');
    }
  });

  it('brace mirrors left and right around the box centre', () => {
    const left = pathOf('brace', box(20, 100), { direction: 'left' });
    const right = pathOf('brace', box(20, 100), { direction: 'right' });
    expect(left).toBe('M20 0Q10 0 10 15V35Q10 50 0 50Q10 50 10 65V85Q10 100 20 100');
    expect(right).toBe('M0 0Q10 0 10 15V35Q10 50 20 50Q10 50 10 65V85Q10 100 0 100');
    const leftDraw = drawing('brace', box(20, 100), { direction: 'left' });
    expect(leftDraw.parts[0]).toMatchObject({ role: 'detail' });
    expect(leftDraw.body).toBeUndefined();
  });

  it('bracket arms are 0.6 of the width and mirror by direction', () => {
    const left = drawing('bracket', box(16, 100), { direction: 'left' });
    const right = drawing('bracket', box(16, 100), { direction: 'right' });
    const lp = left.parts[0];
    const rp = right.parts[0];
    expect(lp?.tag === 'path' ? lp.d : '').toBe('M9.6 0H0V100H9.6');
    expect(rp?.tag === 'path' ? rp.d : '').toBe('M6.4 0H16V100H6.4');
    const arm = pathOf('bracket', box(16, 100), { direction: 'left' });
    near(9.6, 0.6 * 16);
    expect(arm).toContain('M9.6');
  });

  it('swimlane draws a 30px top band or a left band and puts the inner box in it', () => {
    const down = drawing('swimlane', box(240, 160), { direction: 'down' });
    expect(down.inner).toEqual({ x: 0, y: 0, width: 240, height: 30 });
    const lineDown = down.parts[1];
    if (lineDown?.tag === 'path') expect(lineDown.d).toBe('M0 30H240');
    const right = drawing('swimlane', box(320, 120), { direction: 'right' });
    near(right.inner.x, 0);
    near(right.inner.y, 0);
    near(right.inner.height, 120);
    expect(right.inner.width).toBeGreaterThanOrEqual(30);
    near(right.inner.width, Math.min(320 / 2, Math.max(30, 0.25 * 320)));
    const lineRight = right.parts[1];
    if (lineRight?.tag === 'path') expect(lineRight.d).toBe(`M${right.inner.width} 0V120`);
  });

  it('group-box is a dashed radius-8 rect with a top title band', () => {
    const d = drawing('group-box', box(240, 160));
    expect(d.parts[0]).toMatchObject({ tag: 'rect', rx: 8, role: 'body', dash: 'dashed' });
    expect(d.inner.x).toBe(0);
    expect(d.inner.y).toBe(0);
    expect(d.inner.width).toBe(240);
    expect(d.inner.height).toBeGreaterThanOrEqual(24);
  });

  it('block-arrow keeps the horizontal 50% shaft and head min(0.4 main, 40)', () => {
    const right = drawing('block-arrow', box(120, 60), { direction: 'right' });
    expect(pairs(pathOf('block-arrow', box(120, 60), { direction: 'right' }))).toEqual([
      { x: 0, y: 15 },
      { x: 80, y: 15 },
      { x: 80, y: 0 },
      { x: 120, y: 30 },
      { x: 80, y: 60 },
      { x: 80, y: 45 },
      { x: 0, y: 45 },
    ]);
    expect(right.inner).toEqual({ x: 0, y: 15, width: 80, height: 30 });
    near(right.inner.height, 0.5 * 60);
    const left = drawing('block-arrow', box(120, 60), { direction: 'left' });
    expect(pairs(pathOf('block-arrow', box(120, 60), { direction: 'left' }))).toContainEqual({ x: 0, y: 30 });
    expect(left.inner).toEqual({ x: 40, y: 15, width: 80, height: 30 });
  });

  it('vertical block-arrows use a 0.6w shaft and head min(0.45h, 0.75w)', () => {
    const up = drawing('block-arrow', box(72, 120), { direction: 'up' });
    expect(up.inner).toEqual({ x: 14.4, y: 54, width: 43.2, height: 66 });
    const upPts = pairs(pathOf('block-arrow', box(72, 120), { direction: 'up' }));
    expect(upPts).toContainEqual({ x: 36, y: 0 });
    expect(upPts).toContainEqual({ x: 0, y: 54 });
    expect(upPts).toContainEqual({ x: 72, y: 54 });
    expect(upPts).toContainEqual({ x: 14.4, y: 120 });
    expect(upPts).toContainEqual({ x: 57.6, y: 120 });
    const halfAngle = (Math.atan(72 / 2 / 54) * 180) / Math.PI;
    expect(halfAngle).toBeGreaterThanOrEqual(30);
    expect(halfAngle).toBeLessThanOrEqual(40);
    const down = drawing('block-arrow', box(72, 120), { direction: 'down' });
    expect(down.inner).toEqual({ x: 14.4, y: 0, width: 43.2, height: 66 });
    expect(pairs(pathOf('block-arrow', box(72, 120), { direction: 'down' }))).toContainEqual({ x: 36, y: 120 });
    expect(pairs(pathOf('block-arrow', box(72, 120), { direction: 'down' }))).toContainEqual({ x: 0, y: 66 });
    expect(pairs(pathOf('block-arrow', box(72, 120), { direction: 'down' }))).toContainEqual({ x: 72, y: 66 });
  });

  it('vertical block-arrow-double puts heads at both ends with the inner box in the shaft', () => {
    const right = drawing('block-arrow-double', box(140, 60), { direction: 'right' });
    const pts = pairs(pathOf('block-arrow-double', box(140, 60), { direction: 'right' }));
    expect(pts).toContainEqual({ x: 0, y: 30 });
    expect(pts).toContainEqual({ x: 140, y: 30 });
    expect(right.inner).toEqual({ x: 40, y: 15, width: 60, height: 30 });
    const up = drawing('block-arrow-double', box(72, 150), { direction: 'up' });
    expect(up.inner).toEqual({ x: 14.4, y: 54, width: 43.2, height: 42 });
    const upPts = pairs(pathOf('block-arrow-double', box(72, 150), { direction: 'up' }));
    expect(upPts).toContainEqual({ x: 36, y: 0 });
    expect(upPts).toContainEqual({ x: 36, y: 150 });
    expect(upPts).toContainEqual({ x: 0, y: 54 });
    expect(upPts).toContainEqual({ x: 72, y: 54 });
  });

  it('double-vertical block arrow stays one closed simple outline at every size', () => {
    for (const b of [box(72, 150), box(72, 400), box(72, 60), box(60, 60), box(120, 360), box(72, 300)]) {
      const d = pathOf('block-arrow-double', b, { direction: 'up' });
      expect(d.startsWith('M')).toBe(true);
      expect(d.endsWith('Z')).toBe(true);
      expect((d.match(/M/g) ?? []).length).toBe(1);
      expect((d.match(/Z/g) ?? []).length).toBe(1);
      const pts = pairs(d);
      expect(pts).toHaveLength(10);
      expect(isSimplePolygon(pts), `${b.width}x${b.height}`).toBe(true);
      for (const p of pts) {
        expect(p.x).toBeGreaterThanOrEqual(-0.01);
        expect(p.x).toBeLessThanOrEqual(b.width + 0.01);
        expect(p.y).toBeGreaterThanOrEqual(-0.01);
        expect(p.y).toBeLessThanOrEqual(b.height + 0.01);
      }
    }
  });

  it('vertical arrows grow height first and keep a narrow width for labels', () => {
    for (const id of ['arr-up', 'arr-down']) {
      expect(fitSize(id, 'Corto').w, id).toBe(72);
      const long = fitSize(id, LONG_LABEL);
      expect(long.w, id).toBeLessThanOrEqual(72 * 1.3);
      expect(long.h, id).toBeGreaterThan(120);
    }
    expect(fitSize('arr-double-v', 'Corto').w).toBe(72);
    const doubleLong = fitSize('arr-double-v', LONG_LABEL);
    expect(doubleLong.w).toBeLessThanOrEqual(72 * 1.3);
    expect(doubleLong.h).toBeGreaterThan(150);
    for (const id of ['arr-up', 'arr-down']) {
      const [w, h] = [fitSize(id, 'Corto').w, fitSize(id, 'Corto').h];
      expect(shapeSize({ id, kind: 'block-arrow', x: 0, y: 0, direction: id === 'arr-up' ? 'up' : 'down', text: 'Corto', fill: false })).toEqual({ w, h });
    }
    expect(fitSize('arr-right', 'Corto')).toEqual({ w: 120, h: 60 });
  });
});
