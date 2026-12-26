import { describe, expect, it } from 'vitest';
import type { Box } from '../geometry.js';
import { CORE_GEOMETRY } from './core.js';
import { checkRecipes } from '../../test-utils/geometry-conformance.js';
import { drawGeometry } from '../shape-geometry.js';

const BOX: Box = { x: 10, y: 20, width: 120, height: 60 };

describe('core geometry', () => {
  checkRecipes(CORE_GEOMETRY);

  it('keeps rect and rounded insets pure: corner radius × 0.3 on x, 0 on y', () => {
    expect(drawGeometry('rect', BOX).inner).toEqual({ x: 10, y: 20, width: 120, height: 60 });
    const rounded = drawGeometry('rounded', BOX);
    expect(rounded.inner.x).toBeCloseTo(10 + 6 * 0.3, 5);
    expect(rounded.inner.width).toBeCloseTo(120 - 2 * 6 * 0.3, 5);
    expect(rounded.inner.y).toBe(20);
    expect(rounded.inner.height).toBe(60);
    const eight = drawGeometry('rounded', BOX, { rx: 8 });
    const part = eight.parts[0];
    expect(part?.tag).toBe('rect');
    if (part?.tag === 'rect') expect(part.rx).toBe(8);
    expect(eight.inner.x).toBeCloseTo(10 + 8 * 0.3, 5);
  });

  it('uses a 50% × 50% inner box for the diamond', () => {
    const inner = drawGeometry('diamond', BOX).inner;
    expect(inner.x).toBe(40);
    expect(inner.y).toBe(35);
    expect(inner.width).toBe(60);
    expect(inner.height).toBe(30);
  });

  it('uses 70.7% inner boxes for ellipses and the inscribed square for circles', () => {
    const ellipse = drawGeometry('ellipse', BOX).inner;
    expect(ellipse.width).toBeCloseTo(120 * 0.70710678, 4);
    expect(ellipse.height).toBeCloseTo(60 * 0.70710678, 4);
    const circleBox: Box = { x: 0, y: 0, width: 80, height: 80 };
    const circle = drawGeometry('circle', circleBox, { params: {} });
    expect(circle.inner.width).toBeCloseTo(80 * 0.70710678, 4);
    expect(circle.inner.height).toBeCloseTo(80 * 0.70710678, 4);
    expect(circle.inner.x).toBeCloseTo((80 - 80 * 0.70710678) / 2, 4);
    expect(CORE_GEOMETRY.circle.fit).toEqual({ mode: 'aspect' });
    expect(CORE_GEOMETRY['circle-solid'].fit).toEqual({ mode: 'caption' });
    expect(CORE_GEOMETRY['circle-end'].fit).toEqual({ mode: 'caption' });
    expect(CORE_GEOMETRY.circle.minSize).toEqual({ w: 40, h: 40 });
  });

  it('draws the end ring with an inner dot of 0.6R', () => {
    const d = drawGeometry('circle-end', { x: 0, y: 0, width: 60, height: 60 });
    expect(d.parts.map((p) => p.tag)).toEqual(['ellipse', 'ellipse']);
    const inner = d.parts[1];
    expect(inner?.tag).toBe('ellipse');
    if (inner?.tag === 'ellipse') expect(inner.rx).toBeCloseTo(18, 5);
    expect(d.body).toBe(0);
  });

  it('draws the note fold as min(0.2·min(w,h), 14) with a shade triangle', () => {
    const wide = drawGeometry('note', { x: 0, y: 0, width: 100, height: 50 });
    expect(wide.parts.some((p) => p.role === 'shade')).toBe(true);
    expect(wide.inner.y).toBeCloseTo(10, 5);
    const tall = drawGeometry('note', { x: 0, y: 0, width: 100, height: 200 });
    expect(tall.inner.y).toBeCloseTo(14, 5);
    const body = tall.parts[0];
    if (body?.tag === 'path') expect(body.d).toContain('H86');
  });

  it('draws bar, text and line primitives', () => {
    const bar = drawGeometry('bar', { x: 0, y: 0, width: 80, height: 8 });
    expect(bar.parts[0]).toMatchObject({ tag: 'rect', role: 'solid', w: 80, h: 8 });
    expect(CORE_GEOMETRY.bar.fit).toEqual({ mode: 'none' });
    expect(CORE_GEOMETRY.text.fit).toEqual({ mode: 'box' });
    expect(CORE_GEOMETRY.line.fit).toEqual({ mode: 'none' });
    const line = drawGeometry('line', { x: 0, y: 5, width: 100, height: 0 });
    expect(line.parts[0]).toMatchObject({ tag: 'path', role: 'body', d: 'M0 5H100' });
  });

  it('keeps the icon figure box invisible with a caption fit', () => {
    expect(CORE_GEOMETRY.icon.fit).toEqual({ mode: 'caption' });
    expect(CORE_GEOMETRY.icon.minSize).toEqual({ w: 24, h: 24 });
    const drawing = drawGeometry('icon', BOX);
    expect(drawing.parts).toHaveLength(1);
    expect(drawing.inner).toEqual({ x: 10, y: 20, width: 120, height: 60 });
    expect(drawing.outline).toContain('M10 20');
  });

  it('draws zone and composite bands', () => {
    const zone = drawGeometry('zone', BOX);
    expect(zone.parts[0]).toMatchObject({ tag: 'rect', rx: 8 });
    expect(zone.inner.x).toBeCloseTo(10 + 8 * 0.3, 5);
    const comp = drawGeometry('composite', { x: 0, y: 0, width: 200, height: 100 });
    expect(comp.inner).toEqual({ x: 0, y: 0, width: 200, height: 30 });
    expect(CORE_GEOMETRY.composite.fit).toEqual({ mode: 'band' });
  });
});
