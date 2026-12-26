import { describe, expect, it } from 'vitest';
import type { ShapeGeometry } from '../model/kinds.js';
import type { Box } from '../render/geometry.js';
import { drawGeometry } from '../render/shape-geometry.js';
import type { GeometryFamily, GeometryRecipe, ShapePart } from '../render/geometry/types.js';

const finite = (v: number): boolean => Number.isFinite(v);

function validPart(part: ShapePart): boolean {
  if (part.tag === 'path') return part.d.length > 0 && !/NaN|undefined/.test(part.d);
  if (part.tag === 'rect') return [part.x, part.y, part.w, part.h, part.rx].every(finite) && part.w >= 0 && part.h >= 0 && part.rx >= 0;
  if (part.tag === 'ellipse') return [part.cx, part.cy, part.rx, part.ry].every(finite) && part.rx >= 0 && part.ry >= 0;
  return [part.x, part.y, part.size].every(finite) && part.size > 0 && part.text.length > 0;
}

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

function checkBox(recipe: GeometryRecipe, id: ShapeGeometry, box: Box, label: string): void {
  const d = drawGeometry(id, box, { params: {} });
  expect(d.parts.length, `${id} ${label}: parts`).toBeGreaterThan(0);
  expect(d.outline.trim().length, `${id} ${label}: outline`).toBeGreaterThan(0);
  expect(d.outline, `${id} ${label}: outline finite`).not.toMatch(/NaN|undefined/);
  for (const part of d.parts) expect(validPart(part), `${id} ${label}: ${part.tag}`).toBe(true);
  if (d.body !== undefined) {
    expect(d.body, `${id} ${label}: body >= 0`).toBeGreaterThanOrEqual(0);
    expect(d.body, `${id} ${label}: body < parts`).toBeLessThan(d.parts.length);
  }
  expect(inside(d.inner, box), `${id} ${label}: inner ⊂ box`).toBe(true);
  expect(['box', 'aspect', 'caption', 'band', 'none'], `${id} ${label}: fit`).toContain(recipe.fit.mode);
  expect(finite(recipe.minSize.w) && finite(recipe.minSize.h), `${id} ${label}: minSize`).toBe(true);
}

export function checkRecipes<G extends ShapeGeometry>(family: GeometryFamily<G>): void {
  const ids = Object.keys(family) as G[];
  describe('geometry conformance', () => {
    for (const id of ids) {
      it(`${id} draws valid parts and inner boxes at minSize, floor, wide and tall`, () => {
        const recipe = family[id];
        const min = { x: 4, y: 8, width: recipe.minSize.w, height: recipe.minSize.h };
        const floor = { x: 4, y: 8, width: Math.max(recipe.minSize.w, 120), height: Math.max(recipe.minSize.h, 60) };
        checkBox(recipe, id, min, 'minSize');
        checkBox(recipe, id, floor, 'floor');
        checkBox(recipe, id, { ...floor, width: floor.width * 3 }, '3x wide');
        checkBox(recipe, id, { ...floor, height: floor.height * 3 }, '3x tall');
      });
    }
  });
}
