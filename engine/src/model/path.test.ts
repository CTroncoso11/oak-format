import { describe, expect, it } from 'vitest';
import type { JsonObject } from './model.js';
import { comparePaths, getAt, insertAt, isInside, moveTo, objectAt, parsePath, patchAt, pathOf, removeAll, splitPath } from './path.js';

const doc = (): JsonObject => ({
  steps: [{ a: 1 }, { block: 'loop', steps: [{ b: 1 }, { b: 2 }] }, { c: 1 }],
  root: { label: 'r', children: [{ label: 'x' }] },
});

describe('json paths', () => {
  it('parses, splits and reads paths', () => {
    expect(parsePath('steps.1.steps.0')).toEqual(['steps', 1, 'steps', 0]);
    expect(parsePath('')).toEqual([]);
    expect(splitPath('steps.1.steps.0')).toEqual({ list: 'steps.1.steps', index: 0 });
    expect(splitPath('root')).toBeUndefined();
    expect(getAt(doc(), 'steps.1.steps.1')).toEqual({ b: 2 });
    expect(objectAt(doc(), 'steps.9')).toBeUndefined();
    expect(isInside('steps.1.steps.0', 'steps.1')).toBe(true);
    expect(isInside('steps.10', 'steps.1')).toBe(false);
  });

  it('orders paths in document order', () => {
    expect(['steps.2', 'steps.1.steps.0', 'steps.10', 'steps.1'].sort(comparePaths)).toEqual(['steps.1', 'steps.1.steps.0', 'steps.2', 'steps.10']);
  });

  it('patches, inserts and removes without mutating the input', () => {
    const d = doc();
    const patched = patchAt(d, 'root', { label: '', note: 'n' });
    expect(objectAt(patched, 'root')).toEqual({ note: 'n', children: [{ label: 'x' }] });
    expect(d.root).toEqual({ label: 'r', children: [{ label: 'x' }] });

    const inserted = insertAt(d, 'root.children.0.children', 0, { label: 'y' });
    expect(inserted?.path).toBe('root.children.0.children.0');
    expect(getAt(inserted?.doc ?? {}, 'root.children.0.children.0.label')).toBe('y');

    const removed = removeAll(d, ['steps.0', 'steps.1.steps.0', 'steps.2']);
    expect(removed.steps).toEqual([{ block: 'loop', steps: [{ b: 2 }] }]);
  });

  it('moves elements across arrays and reports the new path', () => {
    const d = doc();
    const down = moveTo(d, 'steps.0', 'steps.1.steps', 2);
    expect(down?.path).toBe('steps.0.steps.2');
    expect(getAt(down?.doc ?? {}, 'steps.0.steps.2')).toEqual({ a: 1 });

    const reorder = moveTo(d, 'steps.0', 'steps', 3);
    expect(reorder?.path).toBe('steps.2');
    expect(moveTo(d, 'steps.0', 'steps', 1)).toBeUndefined();
    expect(moveTo(d, 'steps.1', 'steps.1.steps', 0)).toBeUndefined();
  });

  it('finds the path of an object by identity', () => {
    const d = doc();
    const target = objectAt(d, 'steps.1.steps.1');
    expect(target && pathOf(d, target)).toBe('steps.1.steps.1');
  });
});
