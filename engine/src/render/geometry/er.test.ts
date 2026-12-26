import { describe, expect, it } from 'vitest';
import { checkRecipes } from '../../test-utils/geometry-conformance.js';
import type { Box } from '../geometry.js';
import { drawGeometry } from '../shape-geometry.js';
import { ER_GEOMETRY } from './er.js';

const BOX: Box = { x: 10, y: 20, width: 140, height: 70 };

const corners = (b: Box): { x: number; y: number }[] => [
  { x: b.x, y: b.y },
  { x: b.x + b.width, y: b.y },
  { x: b.x, y: b.y + b.height },
  { x: b.x + b.width, y: b.y + b.height },
];

const inEllipse = (b: Box, cx: number, cy: number, rx: number, ry: number): boolean =>
  corners(b).every(({ x, y }) => {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return dx * dx + dy * dy <= 1 + 1e-6;
  });

const inDiamond = (b: Box, cx: number, cy: number, a: number, bHalf: number): boolean =>
  corners(b).every(({ x, y }) => Math.abs(x - cx) / a + Math.abs(y - cy) / bHalf <= 1 + 1e-6);

describe('er geometry', () => {
  checkRecipes(ER_GEOMETRY);

  it('keeps the entity table recipe with its header band inset', () => {
    const drawn = drawGeometry('entity', BOX);
    expect(drawn.parts[0]).toMatchObject({ tag: 'rect', role: 'body' });
    expect(drawn.parts[1]).toMatchObject({ tag: 'path', role: 'solid' });
    expect(drawn.inner).toEqual({ x: BOX.x, y: BOX.y + Math.min(30, BOX.height / 2), width: BOX.width, height: BOX.height - Math.min(30, BOX.height / 2) });
  });

  it('draws the double rect with its inner box inside the inner rectangle', () => {
    const drawn = drawGeometry('double-rect', BOX);
    const innerOutline = { x: BOX.x + 4, y: BOX.y + 4, width: BOX.width - 8, height: BOX.height - 8 };
    expect(drawn.parts[0]).toMatchObject({ tag: 'rect', role: 'body' });
    expect(drawn.parts[1]).toMatchObject({ tag: 'rect', role: 'detail', x: innerOutline.x, y: innerOutline.y, w: innerOutline.width, h: innerOutline.height });
    expect(drawn.inner).toEqual(innerOutline);
  });

  it('draws the associative rect with an inset diamond and its inner box inside that diamond', () => {
    const drawn = drawGeometry('associative', BOX);
    expect(drawn.parts[0]).toMatchObject({ tag: 'rect', role: 'body' });
    expect(drawn.parts[1]).toMatchObject({ tag: 'path', role: 'detail' });
    const cx = BOX.x + BOX.width / 2;
    const cy = BOX.y + BOX.height / 2;
    expect(inDiamond(drawn.inner, cx, cy, (BOX.width - 8) / 2, (BOX.height - 8) / 2)).toBe(true);
  });

  it('draws the double ellipse with the inner box at 70.7% of the inner ellipse', () => {
    const drawn = drawGeometry('double-ellipse', BOX);
    const cx = BOX.x + BOX.width / 2;
    const cy = BOX.y + BOX.height / 2;
    expect(drawn.parts[0]).toMatchObject({ tag: 'ellipse', role: 'body', cx, cy, rx: BOX.width / 2, ry: BOX.height / 2 });
    expect(drawn.parts[1]).toMatchObject({ tag: 'ellipse', role: 'detail', cx, cy, rx: BOX.width / 2 - 4, ry: BOX.height / 2 - 4 });
    expect(drawn.inner.width).toBeCloseTo((BOX.width - 8) * Math.SQRT1_2, 5);
    expect(drawn.inner.height).toBeCloseTo((BOX.height - 8) * Math.SQRT1_2, 5);
    expect(inEllipse(drawn.inner, cx, cy, BOX.width / 2 - 4, BOX.height / 2 - 4)).toBe(true);
  });

  it('draws the double diamond with its inner box inside the inner diamond', () => {
    const drawn = drawGeometry('double-diamond', BOX);
    expect(drawn.parts[0]).toMatchObject({ tag: 'path', role: 'body' });
    expect(drawn.parts[1]).toMatchObject({ tag: 'path', role: 'detail' });
    const cx = BOX.x + BOX.width / 2;
    const cy = BOX.y + BOX.height / 2;
    expect(drawn.inner.width).toBeCloseTo((BOX.width - 12) / 2, 5);
    expect(drawn.inner.height).toBeCloseTo((BOX.height - 12) / 2, 5);
    expect(inDiamond(drawn.inner, cx, cy, (BOX.width - 12) / 2, (BOX.height - 12) / 2)).toBe(true);
  });
});
