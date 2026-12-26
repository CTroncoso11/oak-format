import { describe, expect, it } from 'vitest';
import { checkRecipes } from '../../test-utils/geometry-conformance.js';
import type { Box } from '../geometry.js';
import { drawGeometry, geometryMarkup } from '../shape-geometry.js';
import { ADVANCED_GEOMETRY } from './advanced.js';

const BOX: Box = { x: 10, y: 20, width: 120, height: 60 };

describe('advanced geometry', () => {
  checkRecipes(ADVANCED_GEOMETRY);

  it('draws table as an outer body with no label fit', () => {
    expect(ADVANCED_GEOMETRY.table.fit).toEqual({ mode: 'none' });
    const table = drawGeometry('table', BOX);
    expect(table.body).toBe(0);
    expect(table.parts).toHaveLength(1);
    expect(table.parts[0]).toMatchObject({ tag: 'rect', x: 10, y: 20, w: 120, h: 60, rx: 0, role: 'body' });
    expect(table.inner).toEqual(BOX);
    expect(ADVANCED_GEOMETRY.table.minSize.w).toBeGreaterThanOrEqual(48);
  });

  it('draws a 28 px header band for lists and containers only when header is true', () => {
    for (const id of ['list', 'container'] as const) {
      expect(ADVANCED_GEOMETRY[id].fit).toEqual({ mode: 'band' });
      const withHeader = drawGeometry(id, BOX, { params: { header: true } });
      expect(withHeader.inner).toEqual({ x: 10, y: 20, width: 120, height: 28 });
      expect(withHeader.parts.some((p) => p.role === 'shade')).toBe(true);
      expect(withHeader.parts.some((p) => p.role === 'detail')).toBe(true);
      expect(withHeader.body).toBeDefined();
      const withoutHeader = drawGeometry(id, BOX, { params: { header: false } });
      expect(withoutHeader.inner).toEqual(BOX);
      expect(withoutHeader.parts.some((p) => p.role === 'shade')).toBe(false);
    }
  });

  it('strokes only the sides of partial-rect and uses a hidden outline for selection', () => {
    const left = drawGeometry('partial-rect', BOX, { params: { sides: 'left' } });
    expect(left.body).toBeUndefined();
    expect(left.parts).toHaveLength(1);
    expect(left.parts[0]).toMatchObject({ tag: 'path', role: 'body', d: 'M10 20V80' });
    expect(left.outline).toBe('M10 20H130V80H10Z');
    const markup = geometryMarkup(left, (role) => `cls-${role}`);
    expect(markup).toContain('class="cls-body"');
    expect(markup).toContain('<path class="oak-body" data-body d="M10 20H130V80H10Z"');
    const topBottom = drawGeometry('partial-rect', BOX, { params: { sides: 'top,bottom' } });
    const d = topBottom.parts[0];
    expect(d?.tag === 'path' ? d.d : '').toBe('M10 20H130 M10 80H130');
    const all = drawGeometry('partial-rect', BOX);
    const allD = all.parts[0];
    expect(allD?.tag === 'path' ? allD.d : '').toBe('M10 20H130 M130 20V80 M10 80H130 M10 20V80');
  });
});
