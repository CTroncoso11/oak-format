import { describe, expect, it } from 'vitest';
import {
  BPMN_GEOMETRIES,
  C4_GEOMETRIES,
  CORE_GEOMETRIES,
  ER_GEOMETRIES,
  FLOWCHART_GEOMETRIES,
  GENERAL_GEOMETRIES,
  UML_BEHAVIOR_GEOMETRIES,
  UML_STRUCTURE_GEOMETRIES,
  type ShapeGeometry,
} from '../model/kinds.js';
import type { Box } from './geometry.js';
import { BPMN_GEOMETRY } from './geometry/bpmn.js';
import { C4_GEOMETRY } from './geometry/c4.js';
import { CORE_GEOMETRY } from './geometry/core.js';
import { ER_GEOMETRY } from './geometry/er.js';
import { FLOWCHART_GEOMETRY } from './geometry/flowchart.js';
import { GENERAL_GEOMETRY } from './geometry/general.js';
import { UML_BEHAVIOR_GEOMETRY } from './geometry/uml-behavior.js';
import { UML_STRUCTURE_GEOMETRY } from './geometry/uml-structure.js';
import { drawGeometry, fitGeometry, geometryMarkup, geometryParams, recipeOf, type ShapePart } from './shape-geometry.js';

const GEOMETRIES: readonly ShapeGeometry[] = [
  ...CORE_GEOMETRIES,
  ...GENERAL_GEOMETRIES,
  ...FLOWCHART_GEOMETRIES,
  ...UML_STRUCTURE_GEOMETRIES,
  ...UML_BEHAVIOR_GEOMETRIES,
  ...C4_GEOMETRIES,
  ...ER_GEOMETRIES,
  ...BPMN_GEOMETRIES,
];

const BOX: Box = { x: 10, y: 20, width: 120, height: 60 };
const SMALL: Box = { x: 0, y: 0, width: 4, height: 4 };

const finite = (v: number): boolean => Number.isFinite(v);
const inside = (inner: Box, outer: Box): boolean =>
  finite(inner.x) &&
  finite(inner.y) &&
  finite(inner.width) &&
  finite(inner.height) &&
  inner.width >= 0 &&
  inner.height >= 0 &&
  inner.x >= outer.x - 0.001 &&
  inner.y >= outer.y - 0.001 &&
  inner.x + inner.width <= outer.x + outer.width + 0.001 &&
  inner.y + inner.height <= outer.y + outer.height + 0.001;

function validPart(p: ShapePart): boolean {
  if (p.tag === 'path') return p.d.length > 0 && !/NaN|undefined/.test(p.d);
  if (p.tag === 'rect') return [p.x, p.y, p.w, p.h, p.rx].every(finite) && p.w >= 0 && p.h >= 0 && p.rx >= 0;
  if (p.tag === 'ellipse') return [p.cx, p.cy, p.rx, p.ry].every(finite) && p.rx >= 0 && p.ry >= 0;
  return [p.x, p.y, p.size].every(finite) && p.size > 0 && p.text.length > 0;
}

const countMatches = (s: string, re: RegExp): number => s.match(re)?.length ?? 0;

describe('geometry registry', () => {
  it('has one recipe for every ShapeGeometry id', () => {
    expect(new Set(GEOMETRIES).size).toBe(GEOMETRIES.length);
    expect(Object.keys(CORE_GEOMETRY).sort()).toEqual([...CORE_GEOMETRIES].sort());
    expect(Object.keys(GENERAL_GEOMETRY).sort()).toEqual([...GENERAL_GEOMETRIES].sort());
    expect(Object.keys(FLOWCHART_GEOMETRY).sort()).toEqual([...FLOWCHART_GEOMETRIES].sort());
    expect(Object.keys(UML_STRUCTURE_GEOMETRY).sort()).toEqual([...UML_STRUCTURE_GEOMETRIES].sort());
    expect(Object.keys(UML_BEHAVIOR_GEOMETRY).sort()).toEqual([...UML_BEHAVIOR_GEOMETRIES].sort());
    expect(Object.keys(C4_GEOMETRY).sort()).toEqual([...C4_GEOMETRIES].sort());
    expect(Object.keys(ER_GEOMETRY).sort()).toEqual([...ER_GEOMETRIES].sort());
    expect(Object.keys(BPMN_GEOMETRY).sort()).toEqual([...BPMN_GEOMETRIES].sort());
    for (const id of GEOMETRIES) {
      const recipe = recipeOf(id);
      expect(recipe, id).toBeDefined();
      expect(typeof recipe.build, id).toBe('function');
      expect(['box', 'aspect', 'caption', 'band', 'none'], id).toContain(recipe.fit.mode);
      expect(finite(recipe.minSize.w) && finite(recipe.minSize.h), id).toBe(true);
    }
  });

  it.each(GEOMETRIES)('draws a valid %s with an outline and inner box inside the shape box', (g) => {
    const d = drawGeometry(g, BOX);
    expect(d.parts.length).toBeGreaterThan(0);
    expect(d.outline.trim().length).toBeGreaterThan(0);
    expect(d.outline).not.toMatch(/NaN|undefined/);
    for (const p of d.parts) expect(validPart(p), `${g}:${p.tag}`).toBe(true);
    if (d.body !== undefined) {
      expect(d.body).toBeGreaterThanOrEqual(0);
      expect(d.body).toBeLessThan(d.parts.length);
    }
    expect(inside(d.inner, BOX), g).toBe(true);
  });

  it.each(GEOMETRIES)('keeps %s valid on a small box', (g) => {
    const d = drawGeometry(g, SMALL);
    expect(d.parts.length).toBeGreaterThan(0);
    expect(d.outline).not.toMatch(/NaN|undefined/);
    for (const p of d.parts) expect(validPart(p), `${g}:${p.tag}`).toBe(true);
    expect(inside(d.inner, SMALL), g).toBe(true);
  });

  it('maps DrawOptions.rx to params.radius and honours radius for rounded and rect', () => {
    const clamped = drawGeometry('rounded', BOX, { rx: 1000 });
    const rect = clamped.parts[0];
    expect(rect?.tag).toBe('rect');
    if (rect?.tag === 'rect') expect(rect.rx).toBe(30);
    const viaRx = drawGeometry('rounded', BOX, { rx: 12 }).parts[0];
    const viaParams = drawGeometry('rounded', BOX, { params: { radius: 20 } }).parts[0];
    const rectViaParams = drawGeometry('rect', BOX, { params: { radius: 10 } }).parts[0];
    if (viaRx?.tag === 'rect' && viaParams?.tag === 'rect') {
      expect(viaRx.rx).toBe(12);
      expect(viaParams.rx).toBe(20);
    }
    if (rectViaParams?.tag === 'rect') expect(rectViaParams.rx).toBe(10);
    expect(drawGeometry('diamond', BOX, { rx: 20 }).parts[0]?.tag).toBe('path');
  });

  it.each(GEOMETRIES)('rounds the corners of %s only when it is a rectangle', (g) => {
    const plain = drawGeometry(g, BOX);
    const square = drawGeometry(g, BOX, { params: { radius: 0 } });
    const round = drawGeometry(g, BOX, { params: { radius: 22 } });
    if (!recipeOf(g).corners) {
      expect([square, round]).toEqual([plain, plain]);
      return;
    }
    expect(round.outline).not.toBe(square.outline);
    expect(round.outline).toContain('A');
    expect(square.outline).not.toContain('A');
    for (const d of [square, round, drawGeometry(g, BOX, { params: { radius: 999 } })]) {
      expect(d.outline).not.toMatch(/NaN|undefined/);
      for (const p of d.parts) expect(validPart(p), `${g}:${p.tag}`).toBe(true);
      expect(inside(d.inner, BOX), g).toBe(true);
    }
  });

  it('applies params.dash to the body part only', () => {
    const ellipse = drawGeometry('ellipse', BOX, { params: { dash: 'dashed' } });
    expect(ellipse.parts[ellipse.body ?? 0]).toMatchObject({ dash: 'dashed' });
    const dotted = drawGeometry('ellipse', BOX, { params: { dash: 'dotted' } });
    expect(dotted.parts[dotted.body ?? 0]).toMatchObject({ dash: 'dotted' });
    const composite = drawGeometry('composite', BOX, { params: { dash: 'dashed' } });
    expect(composite.parts[0]).toMatchObject({ role: 'body', dash: 'dashed' });
    expect(composite.parts[1]).not.toHaveProperty('dash');
  });

  it('merges entry params with PARAM_FIELDS of the object', () => {
    const params = geometryParams(
      { params: { arc: 0.1, radius: 4 } },
      { direction: 'down', marker: 'service', ports: 'both', radius: 9, orient: 'v', text: 'no', list: [1, 2], flag: true },
    );
    expect(params).toEqual({ arc: 0.1, radius: 9, direction: 'down', marker: 'service', ports: 'both', orient: 'v' });
    expect(geometryParams(undefined, { direction: 'left' })).toEqual({ direction: 'left' });
    expect(geometryParams({}, { radius: null, unknown: 'x' })).toEqual({});
  });

  it('marks composite geometries with no single silhouette', () => {
    for (const g of ['multi-document', 'package', 'actor'] as const) {
      expect(drawGeometry(g, BOX).body, g).toBeUndefined();
    }
    expect(drawGeometry('annotation', BOX).body).toBe(1);
    expect(drawGeometry('cube', BOX).parts.some((p) => p.role === 'shade')).toBe(true);
    expect(drawGeometry('circle-end', BOX).parts.map((p) => p.role)).toEqual(['body', 'solid']);
  });

  it('clamps inner insets so they never invert on tiny shapes', () => {
    for (const g of GEOMETRIES) {
      const d = drawGeometry(g, { x: 0, y: 0, width: 0.5, height: 0.5 });
      expect(inside(d.inner, { x: 0, y: 0, width: 0.5, height: 0.5 }), g).toBe(true);
    }
  });
});

describe('geometryMarkup', () => {
  it.each(GEOMETRIES)('emits exactly one data-body marker with round joins for %s', (g) => {
    const d = drawGeometry(g, BOX);
    const markup = geometryMarkup(d, (role) => `cls-${role}`);
    expect(countMatches(markup, /\bdata-body(?=[\s/>])/g)).toBe(1);
    for (const p of d.parts) expect(markup).toContain(`class="cls-${p.role}`);
    expect(markup).toContain('stroke-linejoin="round"');
    expect(markup).toContain('stroke-linecap="round"');
    if (d.body === undefined) {
      expect(markup).toContain(`<path class="oak-body" data-body d="${d.outline}"`);
    } else {
      expect(markup).not.toContain('oak-body');
    }
  });

  it('puts non-scaling stroke on detail parts and dash arrays on dashed parts', () => {
    const drawing = drawGeometry('cube', BOX);
    const markup = geometryMarkup(drawing, (role) => `cls-${role}`);
    expect(markup).toMatch(/class="cls-detail"[^>]*vector-effect="non-scaling-stroke"/);
    const dashed = geometryMarkup(drawGeometry('ellipse', BOX, { params: { dash: 'dotted' } }), (role) => `cls-${role}`);
    expect(dashed).toContain('stroke-dasharray="1.5 3"');
    const dashedLine = geometryMarkup(drawGeometry('ellipse', BOX, { params: { dash: 'dashed' } }), (role) => `cls-${role}`);
    expect(dashedLine).toContain('stroke-dasharray="6 4"');
  });

  it('renders glyph parts as text and keeps the annotation hit rect as the body', () => {
    const glyph = geometryMarkup(
      {
        parts: [{ tag: 'glyph', x: 10, y: 12, size: 14, text: 'H', bold: true, role: 'detail' }],
        body: undefined,
        outline: 'M0 0H20V20H0Z',
        inner: { x: 0, y: 0, width: 20, height: 20 },
      },
      () => 'cls-detail',
    );
    expect(glyph).toContain('<text');
    expect(glyph).toContain('>H</text>');
    expect(glyph).toContain('class="cls-detail oak-glyph"');
    const d = drawGeometry('annotation', BOX);
    const markup = geometryMarkup(d, () => 'ann-hit');
    expect(markup).toMatch(/<rect class="ann-hit"[^>]*data-body\/>/);
  });
});

describe('fitGeometry', () => {
  const holds = (g: ShapeGeometry, size: { w: number; h: number }, text: { w: number; h: number }): boolean => {
    const inner = drawGeometry(g, { x: 0, y: 0, width: size.w, height: size.h }).inner;
    return inner.width >= text.w - 0.05 && inner.height >= text.h - 0.05;
  };

  it.each(GEOMETRIES)('fits text for %s without going below the floor', (g) => {
    const floor = { w: 80, h: 48 };
    const text = { w: 40, h: 12 };
    const size = fitGeometry(g, text, floor);
    expect(size.w).toBeGreaterThanOrEqual(floor.w);
    expect(size.h).toBeGreaterThanOrEqual(floor.h);
    expect(finite(size.w) && finite(size.h)).toBe(true);
    expect(holds(g, size, text), g).toBe(true);
  });

  it('returns the floor when the text already fits', () => {
    for (const g of GEOMETRIES) {
      const floor = { w: 120, h: 80 };
      expect(fitGeometry(g, { w: 10, h: 8 }, floor), g).toEqual(floor);
    }
  });

  it('returns finite sizes when the floor is tiny', () => {
    for (const g of GEOMETRIES) {
      const size = fitGeometry(g, { w: 20, h: 10 }, { w: 1, h: 1 });
      expect(finite(size.w) && finite(size.h), g).toBe(true);
      expect(size.w).toBeGreaterThan(0);
      expect(size.h).toBeGreaterThan(0);
    }
  });
});
