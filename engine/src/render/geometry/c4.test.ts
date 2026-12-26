import { describe, expect, it } from 'vitest';
import { checkRecipes } from '../../test-utils/geometry-conformance.js';
import { drawGeometry } from '../shape-geometry.js';
import { C4_GEOMETRY } from './c4.js';
import { rectD } from './paths.js';

const BOX = { x: 0, y: 0, width: 200, height: 180 };

const clampHead = (h: number): number => Math.min(56, Math.max(36, 0.28 * h));

describe('c4 geometry', () => {
  checkRecipes(C4_GEOMETRY);

  it('draws the person as one outline, head and shoulders, with d clamped to 36..56', () => {
    const headOf = (height: number): { radius: string | undefined; parts: number } => {
      const { parts } = drawGeometry('person', { ...BOX, height });
      const d = parts[0]?.tag === 'path' ? parts[0].d : '';
      return { radius: /A([\d.]+) \1 0 1 1/.exec(d)?.[1], parts: parts.length };
    };
    expect(headOf(80)).toEqual({ radius: '18', parts: 1 });
    expect(headOf(300)).toEqual({ radius: '28', parts: 1 });
    const d = clampHead(BOX.height);
    expect(drawGeometry('person', BOX).body).toBe(0);
    expect(drawGeometry('person', BOX).inner).toEqual({ x: 8, y: d + 6, width: BOX.width - 16, height: BOX.height - (d + 6) });
  });

  it('draws the boundary with a dashed body, a capped arc and an inset of 10', () => {
    const normal = drawGeometry('boundary', { x: 0, y: 0, width: 200, height: 100 });
    expect(normal.parts[0]).toMatchObject({ tag: 'rect', role: 'body', rx: 20, dash: 'dashed' });
    expect(normal.inner).toEqual({ x: 10, y: 10, width: 180, height: 80 });

    const capped = drawGeometry('boundary', { x: 0, y: 0, width: 400, height: 300 });
    expect(capped.parts[0]).toMatchObject({ tag: 'rect', role: 'body', rx: 24, dash: 'dashed' });
  });

  it('draws the database cylinder3 lip as a shade ellipse and insets below it', () => {
    const drawn = drawGeometry('c4-database', { x: 0, y: 0, width: 240, height: 120 });
    expect(drawn.parts[0]).toMatchObject({ tag: 'path', role: 'body' });
    const lip = drawn.parts.find((p) => p.tag === 'ellipse');
    expect(lip).toMatchObject({ role: 'shade', cx: 120, cy: 15, rx: 120, ry: 15 });
    expect(drawn.parts.some((p) => p.role === 'detail')).toBe(true);
    expect(drawn.inner).toEqual({ x: 0, y: 30, width: 240, height: 120 - 30 - 15 });
    const shorter = drawGeometry('c4-database', { x: 0, y: 0, width: 120, height: 40 });
    expect(shorter.parts.find((p) => p.tag === 'ellipse')).toMatchObject({ cy: 10, ry: 10 });
  });

  it('draws the queue as a horizontal cylinder with a right shade lip between the ends', () => {
    const drawn = drawGeometry('c4-queue', { x: 0, y: 0, width: 240, height: 120 });
    expect(drawn.parts[0]).toMatchObject({ tag: 'path', role: 'body' });
    expect(drawn.parts.find((p) => p.tag === 'ellipse')).toMatchObject({ role: 'shade', cx: 225, cy: 60, rx: 15, ry: 60 });
    expect(drawn.inner).toEqual({ x: 15, y: 0, width: 240 - 15 - 30, height: 120 });
  });

  it('draws the webapp bar with three white dots and a rounded address bar', () => {
    const drawn = drawGeometry('c4-webapp', { x: 0, y: 0, width: 240, height: 160 });
    expect(drawn.parts[0]).toMatchObject({ tag: 'rect', role: 'body', rx: 8 });
    const dots = drawn.parts.filter((p) => p.role === 'light' && p.tag === 'ellipse');
    expect(dots).toHaveLength(3);
    for (const dot of dots) expect(dot).toMatchObject({ tag: 'ellipse', rx: 2.5, ry: 2.5, cy: 11 });
    const address = drawn.parts.filter((p) => p.tag === 'rect' && p.role === 'light');
    expect(address).toHaveLength(1);
    expect(address[0]).toMatchObject({ tag: 'rect', y: 6, h: 10, rx: 5 });
    expect(drawn.inner.y).toBe(22);
  });

  it('draws the mobile phone with its inner equal to the screen and white speaker and home button', () => {
    const drawn = drawGeometry('c4-mobile', { x: 0, y: 0, width: 140, height: 240 });
    expect(drawn.parts[0]).toMatchObject({ tag: 'rect', role: 'body', rx: 0.12 * 140 });
    expect(drawn.inner).toEqual({ x: 8, y: 26, width: 140 - 16, height: 240 - 52 });
    const screen = drawn.parts.find((p) => p.tag === 'rect' && p.role === 'detail');
    expect(screen).toMatchObject({ tag: 'rect', x: drawn.inner.x, y: drawn.inner.y, w: drawn.inner.width, h: drawn.inner.height });
    expect(drawn.parts.filter((p) => p.role === 'light' && p.tag === 'rect')).toHaveLength(1);
    expect(drawn.parts.filter((p) => p.role === 'light' && p.tag === 'ellipse')).toHaveLength(1);
  });

  it('draws the component with a 16x16 icon inside the box and its text centred between two insets of 28', () => {
    const box = { x: 10, y: 20, width: 240, height: 120 };
    const drawn = drawGeometry('c4-component', box, { params: { arc: 0.06 } });
    const rad = 0.06 * box.height;
    expect(drawn.parts[0]).toMatchObject({ tag: 'rect', role: 'body' });
    if (drawn.parts[0]?.tag === 'rect') expect(drawn.parts[0].rx).toBeCloseTo(rad, 5);
    expect(drawn.inner.x).toBeCloseTo(box.x + 28, 5);
    expect(drawn.inner.x + drawn.inner.width).toBeCloseTo(box.x + box.width - 28, 5);

    const details = drawn.parts.filter((p) => p.tag === 'rect' && p.role === 'light');
    expect(details.length).toBeGreaterThan(0);
    const xs = details.map((p) => (p.tag === 'rect' ? p.x : 0));
    const ys = details.map((p) => (p.tag === 'rect' ? p.y : 0));
    const x2 = details.map((p) => (p.tag === 'rect' ? p.x + p.w : 0));
    const y2 = details.map((p) => (p.tag === 'rect' ? p.y + p.h : 0));
    expect(Math.min(...xs)).toBeCloseTo(box.x + box.width - 8 - 16, 5);
    expect(Math.max(...x2)).toBeCloseTo(box.x + box.width - 8, 5);
    expect(Math.min(...ys)).toBeCloseTo(box.y + 8, 5);
    expect(Math.max(...y2)).toBeCloseTo(box.y + 8 + 16, 5);
    expect(Math.max(...x2) - Math.min(...xs)).toBeCloseTo(16, 5);
    expect(Math.max(...y2) - Math.min(...ys)).toBeCloseTo(16, 5);
    for (const p of details) {
      if (p.tag !== 'rect') continue;
      expect(p.x).toBeGreaterThanOrEqual(box.x);
      expect(p.y).toBeGreaterThanOrEqual(box.y);
      expect(p.x + p.w).toBeLessThanOrEqual(box.x + box.width);
      expect(p.y + p.h).toBeLessThanOrEqual(box.y + box.height);
    }
  });

  it('draws the deployment node with the 2 px double border and a 24 px title band', () => {
    const drawn = drawGeometry('c4-deployment', { x: 0, y: 0, width: 200, height: 140 });
    expect(drawn.parts[0]).toMatchObject({ tag: 'rect', role: 'body', rx: 0 });
    expect(drawn.parts[1]).toMatchObject({ tag: 'rect', role: 'detail', x: 1.5, y: 1.5, w: 197, h: 137 });
    expect(drawn.parts.some((p) => p.tag === 'path' && p.role === 'detail')).toBe(true);
    expect(drawn.inner).toEqual({ x: 1.5, y: 0, width: 197, height: 24 });
    expect(C4_GEOMETRY['c4-deployment'].fit).toEqual({ mode: 'band' });
  });
});
