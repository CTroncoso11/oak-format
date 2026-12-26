import { describe, expect, it } from 'vitest';
import type { JsonObject } from './model.js';
import {
  addShape,
  duplicateShapes,
  findShape,
  freeShapeFields,
  groupShapes,
  moveShapes,
  removeShapes,
  reshape,
  shapeDefaultSize,
  shapeIdBase,
  shapeLabel,
  shapeObject,
  shapesOf,
  ungroupShapes,
  withGroups,
} from './shapes.js';

const BASE: JsonObject = { type: 'flow', nodes: [{ id: 'rect' }, { id: 'b' }], edges: [] };

const withShapes = (shapes: JsonObject[]): JsonObject => ({ ...BASE, shapes });

describe('shapes', () => {
  it('adds a dragged rectangle with a fresh id and a normalised box', () => {
    const { doc, id } = addShape(BASE, { kind: 'rect', from: { x: 200, y: 120 }, to: { x: 40, y: 20 } });
    expect(id).toBe('rectangulo-redondeado');
    expect(findShape(doc, id)).toEqual({ id: 'rectangulo-redondeado', kind: 'rect', x: 40, y: 20, width: 160, height: 100 });
    expect(BASE.shapes).toBeUndefined();
  });

  it('a click gives the default size; text keeps auto size and a placeholder', () => {
    expect(shapesOf(addShape(BASE, { kind: 'ellipse', from: { x: 8, y: 8 } }).doc)[0]).toMatchObject({ width: 120, height: 80 });
    expect(shapesOf(addShape(BASE, { kind: 'text', from: { x: 8, y: 8 } }).doc)[0]).toEqual({ id: 'texto', kind: 'text', x: 8, y: 8, text: 'Texto' });
  });

  it('arrows keep both ends', () => {
    const { doc } = addShape(BASE, { kind: 'arrow', from: { x: 0, y: 0 }, to: { x: 80.4, y: 40.6 } });
    expect(shapesOf(doc)[0]).toEqual({ id: 'flecha', kind: 'arrow', x: 0, y: 0, x2: 80, y2: 41 });
  });

  it('moves boxes and both ends of arrows, and reshapes', () => {
    const doc = withShapes([
      { id: 's1', kind: 'rect', x: 0, y: 0, width: 10, height: 10 },
      { id: 'a1', kind: 'arrow', x: 0, y: 0, x2: 20, y2: 20 },
    ]);
    const moved = moveShapes(doc, ['s1', 'a1'], { x: 8, y: -8 });
    expect(shapesOf(moved)).toEqual([
      { id: 's1', kind: 'rect', x: 8, y: -8, width: 10, height: 10 },
      { id: 'a1', kind: 'arrow', x: 8, y: -8, x2: 28, y2: 12 },
    ]);
    expect(moveShapes(doc, ['s1'], { x: 0, y: 0 })).toBe(doc);
    expect(findShape(reshape(doc, 's1', { x: 4, y: 4, w: 2, h: 40 }), 's1')).toMatchObject({ x: 4, y: 4, width: 8, height: 40 });
    expect(findShape(reshape(doc, 'a1', { x: 1, y: 2, w: 30, h: -2 }), 'a1')).toMatchObject({ x: 1, y: 2, x2: 31, y2: 0 });
  });

  it('removes shapes and drops the empty list', () => {
    const doc = withShapes([{ id: 's1', kind: 'rect', x: 0, y: 0 }]);
    expect(removeShapes(doc, ['s1']).shapes).toBeUndefined();
    expect(removeShapes(doc, ['zz'])).toBe(doc);
  });

  it('groups, expands a group and ungroups', () => {
    const doc = withShapes([
      { id: 's1', kind: 'rect', x: 0, y: 0 },
      { id: 's2', kind: 'text', x: 0, y: 0 },
      { id: 's3', kind: 'rect', x: 0, y: 0 },
    ]);
    const grouped = groupShapes(doc, ['s1', 's2']);
    expect(findShape(grouped, 's1')?.group).toBe('grupo');
    expect(findShape(grouped, 's2')?.group).toBe('grupo');
    expect(withGroups(grouped, ['s2'])).toEqual(['s1', 's2']);
    expect(withGroups(grouped, ['s3'])).toEqual(['s3']);
    expect(groupShapes(doc, ['s1'])).toBe(doc);
    expect(findShape(ungroupShapes(grouped, ['s1', 's2']), 's1')).not.toHaveProperty('group');
  });

  it('duplicates with an offset; copies of a group form a new group', () => {
    const doc = withShapes([
      { id: 's1', kind: 'rect', x: 0, y: 0, group: 'g' },
      { id: 's2', kind: 'rect', x: 10, y: 0, group: 'g' },
    ]);
    const { doc: next, ids } = duplicateShapes(doc, ['s1', 's2']);
    expect(ids).toEqual(['s1-2', 's2-2']);
    expect(findShape(next, 's1-2')).toEqual({ id: 's1-2', kind: 'rect', x: 24, y: 24, group: 'g-2' });
    expect(findShape(next, 's2-2')?.group).toBe('g-2');
  });

  it('merges preset fields, keeps label as text and falls back to legacy labels and sizes', () => {
    const arrow = shapeObject({ kind: 'arrow', from: { x: 0, y: 0 }, to: { x: 50, y: 0 }, fields: { end: 'none', line: 'dashed' }, text: 'ir' }, 'a');
    expect(arrow).toEqual({ id: 'a', kind: 'arrow', x: 0, y: 0, x2: 50, y2: 0, text: 'ir', end: 'none', line: 'dashed' });
    expect(shapeLabel({ kind: 'rect', radius: 0 })).toBe('Rectángulo');
    expect(shapeLabel({ kind: 'rect' })).toBe('Rectángulo redondeado');
    expect(shapeLabel({ kind: 'chart' })).toBe('Gráfico');
    expect(shapeIdBase('rect')).toBe('rectangulo-redondeado');
    expect(shapeIdBase('arrow')).toBe('flecha');
    expect(shapeDefaultSize('text')).toEqual({ w: 160, h: 24 });
  });

  it('tells the inspector which fields apply per free shape kind', () => {
    expect(freeShapeFields('rect')).toEqual(['radius', 'line', 'weight', 'fixed']);
    expect(freeShapeFields('arrow')).toEqual(['line', 'weight', 'start', 'end', 'route', 'fixed']);
    expect(freeShapeFields('block-arrow')).toEqual(['line', 'weight', 'direction', 'fixed']);
    for (const kind of ['brace', 'bracket', 'step', 'process-arrow', 'swimlane'] as const) {
      expect(freeShapeFields(kind), kind).toContain('direction');
    }
    expect(freeShapeFields('ellipse')).not.toContain('radius');
    expect(freeShapeFields('ellipse')).not.toContain('direction');
    expect(freeShapeFields('icon')).toContain('icon');
    expect(freeShapeFields('table')).toEqual(expect.arrayContaining(['rows', 'header']));
    expect(freeShapeFields('list')).toEqual(expect.arrayContaining(['rows', 'header', 'listStyle']));
    expect(freeShapeFields('container')).toEqual(expect.arrayContaining(['header']));
    expect(freeShapeFields('table')).not.toContain('listStyle');
  });
});
