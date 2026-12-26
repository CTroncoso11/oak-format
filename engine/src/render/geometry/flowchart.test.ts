import { describe, expect, it } from 'vitest';
import type { Box } from '../geometry.js';
import { drawGeometry } from '../shape-geometry.js';
import { checkRecipes } from '../../test-utils/geometry-conformance.js';
import { FLOWCHART_GEOMETRY } from './flowchart.js';

const box = (width: number, height: number, x = 0, y = 0): Box => ({ x, y, width, height });

describe('flowchart geometry', () => {
  checkRecipes(FLOWCHART_GEOMETRY);

  it('stadium insets left and right by 0.3 of the cap radius', () => {
    const inner = drawGeometry('stadium', box(120, 60)).inner;
    expect(inner.x).toBeCloseTo(9, 6);
    expect(inner.width).toBeCloseTo(102, 6);
    expect(inner.y).toBe(0);
    expect(inner.height).toBeCloseTo(60, 6);
  });

  it('parallelogram skew is constant at 15 for h 60 even when width grows', () => {
    const narrow = drawGeometry('parallelogram', box(120, 60));
    const wide = drawGeometry('parallelogram', box(400, 60));
    expect(narrow.inner.x).toBeCloseTo(15, 6);
    expect(wide.inner.x).toBeCloseTo(15, 6);
    expect(wide.inner.x).toBeCloseTo(narrow.inner.x, 6);
    expect(wide.inner.width).toBeCloseTo(370, 6);
  });

  it('document wave depth is capped at 16', () => {
    const tall = drawGeometry('document', box(120, 300));
    expect(tall.inner.height).toBeCloseTo(284, 6);
    const body = tall.parts[0];
    expect(body?.tag).toBe('path');
    if (body?.tag === 'path') expect(body.d).toContain('V292');
    const short = drawGeometry('document', box(120, 60));
    expect(short.inner.height).toBeCloseTo(48, 6);
  });

  it('multi-document draws only L-shaped detail back sheets and insets the front sheet', () => {
    const d = drawGeometry('multi-document', box(120, 80));
    expect(d.parts).toHaveLength(3);
    expect(d.parts.map((part) => part.role)).toEqual(['detail', 'detail', 'body']);
    expect(d.body).toBeUndefined();
    for (const part of d.parts.slice(0, 2)) {
      expect(part.tag).toBe('path');
      if (part.tag === 'path') {
        expect(part.d).not.toContain('Z');
        expect(part.d).not.toContain('Q');
      }
    }
    expect(d.parts.filter((part) => part.role === 'body')).toHaveLength(1);
    expect(d.inner.x).toBe(0);
    expect(d.inner.width).toBeCloseTo(110, 6);
    expect(d.inner.y).toBeCloseTo(10, 6);
  });

  it('predefined has square corners and verticals at 12 capped', () => {
    const d = drawGeometry('predefined', box(300, 60));
    expect(d.parts[0]).toMatchObject({ tag: 'rect', rx: 0, role: 'body' });
    expect(d.inner.x).toBeCloseTo(12, 6);
    expect(d.inner.width).toBeCloseTo(276, 6);
    const lines = d.parts[1];
    expect(lines?.tag).toBe('path');
    if (lines?.tag === 'path') expect(lines.d).toBe('M12 0V60M288 0V60');
    expect(drawGeometry('predefined', box(100, 60)).inner.x).toBeCloseTo(10, 6);
  });

  it('hexagon point is fixed at 24 for both h 60 and h 120', () => {
    expect(drawGeometry('hexagon', box(120, 60)).inner.x).toBeCloseTo(24, 6);
    expect(drawGeometry('hexagon', box(120, 120)).inner.x).toBeCloseTo(24, 6);
  });

  it('off-page point is capped at 14', () => {
    const tall = drawGeometry('off-page', box(100, 100));
    expect(tall.inner.height).toBeCloseTo(86, 6);
    const body = tall.parts[0];
    if (body?.tag === 'path') {
      expect(body.d).toContain('L100 86');
      expect(body.d).toContain('L50 100');
    }
    const short = drawGeometry('off-page', box(100, 40));
    const shortBody = short.parts[0];
    if (shortBody?.tag === 'path') expect(shortBody.d).toContain('L100 30');
  });

  it('annotation draws a 12 px bracket, transparent hit rect and hugs given text', () => {
    const d = drawGeometry('annotation', box(120, 60));
    const bracket = d.parts[0];
    expect(bracket?.tag).toBe('path');
    if (bracket?.tag === 'path') expect(bracket.d).toBe('M12 0H0V60H12');
    expect(d.parts[1]).toMatchObject({ tag: 'rect', role: 'body', w: 120, h: 60 });
    expect(d.inner.x).toBeCloseTo(12, 6);
    const withText = drawGeometry('annotation', box(120, 60), { text: { w: 40, h: 30 } });
    const hugged = withText.parts[0];
    if (hugged?.tag === 'path') expect(hugged.d).toBe('M12 9H0V51H12');
  });

  it('delay and display use half the cap radius as right inset', () => {
    const delay = drawGeometry('delay', box(120, 60));
    expect(delay.inner.x).toBe(0);
    expect(delay.inner.width).toBeCloseTo(105, 6);
    const display = drawGeometry('display', box(120, 60));
    expect(display.inner.x).toBeCloseTo(18, 6);
    expect(display.inner.width).toBeCloseTo(120 - 18 - 15, 6);
  });

  it('manual-input slope is 12 px capped at 0.3h and manual-operation dx is capped at 0.3h', () => {
    const input = drawGeometry('manual-input', box(120, 60));
    expect(input.inner.y).toBeCloseTo(12, 6);
    const low = drawGeometry('manual-input', box(120, 30));
    expect(low.inner.y).toBeCloseTo(9, 6);
    const op = drawGeometry('manual-operation', box(400, 60));
    expect(op.inner.x).toBeCloseTo(18, 6);
  });

  it('cylinder caps the rim radius at 12 and draws it as detail', () => {
    const d = drawGeometry('cylinder', box(120, 180));
    expect(d.inner.y).toBeCloseTo(24, 6);
    expect(d.inner.height).toBeCloseTo(180 - 24 - 12, 6);
    expect(d.parts[1]).toMatchObject({ tag: 'path', role: 'detail' });
    const short = drawGeometry('cylinder', box(120, 60));
    expect(short.inner.y).toBeCloseTo(20, 6);
    expect(short.inner.height).toBeCloseTo(60 - 20 - 10, 6);
  });

  it('loop-limit cuts both top corners by 0.2h', () => {
    const d = drawGeometry('loop-limit', box(120, 60));
    expect(d.inner.y).toBeCloseTo(12, 6);
    expect(d.parts[0]?.tag).toBe('path');
    if (d.parts[0]?.tag === 'path') expect(d.parts[0].d).toBe('M0 12L12 0L108 0L120 12L120 60L0 60Z');
  });

  it('internal-storage draws detail lines 15 px from top and left', () => {
    const d = drawGeometry('internal-storage', box(100, 80));
    expect(d.inner).toMatchObject({ x: 15, y: 15, width: 85, height: 65 });
    const lines = d.parts[1];
    expect(lines?.tag).toBe('path');
    if (lines?.tag === 'path') expect(lines.d).toBe('M0 15H100M15 0V80');
  });

  it('stored-data arcs have depth min(0.15w, 0.3h)', () => {
    const d = drawGeometry('stored-data', box(400, 60));
    expect(d.inner.x).toBeCloseTo(18, 6);
    expect(d.inner.width).toBeCloseTo(400 - 36, 6);
    const body = d.parts[0];
    if (body?.tag === 'path') expect(body.d).toContain('A18 30');
    const narrow = drawGeometry('stored-data', box(100, 100));
    expect(narrow.inner.x).toBeCloseTo(15, 6);
  });

  it('direct-data is a horizontal cylinder with the front rim on the right', () => {
    const d = drawGeometry('direct-data', box(120, 60));
    expect(d.inner.x).toBeCloseTo(18, 6);
    expect(d.inner.width).toBeCloseTo(120 - 18 - 36, 6);
    const body = d.parts[0];
    if (body?.tag === 'path') expect(body.d).toContain('A18 30');
    expect(d.parts[1]).toMatchObject({ tag: 'path', role: 'detail' });
    const rim = d.parts[1];
    if (rim?.tag === 'path') expect(rim.d).toBe('M102 0A18 30 0 0 0 102 60');
  });

  it('sequential-data is an inscribed ellipse with a bottom tangent line to the corner', () => {
    const d = drawGeometry('sequential-data', box(80, 80));
    expect(d.parts[0]).toMatchObject({ tag: 'ellipse', rx: 40, ry: 40 });
    expect(d.parts[1]).toMatchObject({ tag: 'path', role: 'detail', d: 'M40 80H80' });
    expect(FLOWCHART_GEOMETRY['sequential-data'].fit).toEqual({ mode: 'aspect' });
    expect(d.inner.width).toBeCloseTo(80 * Math.SQRT1_2, 4);
  });

  it('sort has a midline detail and puts the inner box in the upper half of the diamond', () => {
    const d = drawGeometry('sort', box(80, 80));
    expect(d.parts[1]).toMatchObject({ tag: 'path', role: 'detail', d: 'M0 40H80' });
    expect(d.inner).toMatchObject({ x: 20, y: 20, width: 40, height: 20 });
  });

  it('collate is an hourglass of two triangles with no label fit', () => {
    const d = drawGeometry('collate', box(80, 80));
    expect(FLOWCHART_GEOMETRY.collate.fit).toEqual({ mode: 'none' });
    const body = d.parts[0];
    expect(body?.tag).toBe('path');
    if (body?.tag === 'path') {
      expect(body.d.match(/L40 40/g)).toHaveLength(2);
      expect(body.d.match(/Z/g)).toHaveLength(2);
    }
  });

  it('merge triangle points down and keeps text in the wide top band', () => {
    const d = drawGeometry('merge', box(100, 80));
    const body = d.parts[0];
    if (body?.tag === 'path') expect(body.d).toBe('M0 0L100 0L50 80Z');
    expect(d.inner.x).toBeCloseTo(27.5, 6);
    expect(d.inner.y).toBeCloseTo(4, 6);
    expect(d.inner.width).toBeCloseTo(45, 6);
    expect(d.inner.height).toBeCloseTo(40, 6);
  });

  it('extract triangle points up and keeps text in the wide bottom band', () => {
    const d = drawGeometry('extract', box(100, 80));
    const body = d.parts[0];
    if (body?.tag === 'path') expect(body.d).toBe('M50 0L100 80L0 80Z');
    expect(d.inner.x).toBeCloseTo(27.5, 6);
    expect(d.inner.y).toBeCloseTo(36, 6);
    expect(d.inner.width).toBeCloseTo(45, 6);
    expect(d.inner.height).toBeCloseTo(40, 6);
  });

  it('or draws a plus inside a circle and summing-junction draws a 45 degree X', () => {
    const or = drawGeometry('or', box(60, 60));
    expect(or.parts[0]).toMatchObject({ tag: 'ellipse', rx: 30, ry: 30 });
    expect(or.parts[1]).toMatchObject({ tag: 'path', role: 'detail', d: 'M0 30H60M30 0V60' });
    const sum = drawGeometry('summing-junction', box(70, 70));
    expect(sum.parts[0]).toMatchObject({ tag: 'ellipse', rx: 35, ry: 35 });
    const line = sum.parts[1];
    expect(line?.tag).toBe('path');
    if (line?.tag === 'path') {
      expect(line.d).toContain('10.3 10.3');
      expect(line.d).toContain('59.7 59.7');
    }
    expect(FLOWCHART_GEOMETRY.or.fit).toEqual({ mode: 'none' });
    expect(FLOWCHART_GEOMETRY['summing-junction'].fit).toEqual({ mode: 'none' });
  });

  it('punched-card cuts the top-left corner by 0.2h', () => {
    const d = drawGeometry('punched-card', box(120, 60));
    const body = d.parts[0];
    if (body?.tag === 'path') expect(body.d).toBe('M0 12L12 0L120 0L120 60L0 60Z');
    expect(d.inner.x).toBeCloseTo(12, 6);
    expect(d.inner.width).toBeCloseTo(108, 6);
  });

  it('paper-tape waves are capped at amplitude 10', () => {
    const d = drawGeometry('paper-tape', box(120, 300));
    expect(d.inner.y).toBeCloseTo(20, 6);
    expect(d.inner.height).toBeCloseTo(260, 6);
    const body = d.parts[0];
    if (body?.tag === 'path') expect(body.d.startsWith('M0 10')).toBe(true);
    const short = drawGeometry('paper-tape', box(120, 60));
    expect(short.inner.y).toBeCloseTo(12, 6);
    expect(short.inner.height).toBeCloseTo(36, 6);
  });

  it('parallel-mode has two detail lines and no filled body', () => {
    const d = drawGeometry('parallel-mode', box(120, 30));
    expect(d.body).toBeUndefined();
    expect(d.parts).toHaveLength(1);
    expect(d.parts[0]).toMatchObject({ tag: 'path', role: 'detail', d: 'M0 0H120M0 30H120' });
    expect(FLOWCHART_GEOMETRY['parallel-mode'].fit).toEqual({ mode: 'none' });
  });

  it('data-store-open draws top, left and bottom but stays open on the right', () => {
    const d = drawGeometry('data-store-open', box(120, 50));
    expect(d.body).toBeUndefined();
    expect(d.parts).toHaveLength(1);
    expect(d.parts[0]).toMatchObject({ tag: 'path', role: 'detail', d: 'M120 0H0V50H120' });
    expect(d.inner).toEqual({ x: 0, y: 0, width: 120, height: 50 });
  });
});
