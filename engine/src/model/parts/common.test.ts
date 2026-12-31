import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../model.js';
import { getAt } from '../path.js';
import { duplicateAfter, outermost } from './common.js';

describe('outermost', () => {
  it('keeps in document order the paths that are not inside another', () => {
    expect(outermost(['a.10', 'a.2.b.1', 'a.2', 'a.2.b', 'a.2', 'a.1.b', 'a.20'])).toEqual(['a.1.b', 'a.2', 'a.10', 'a.20']);
  });
});

describe('duplicateAfter', () => {
  const doc: JsonObject = { list: [{ id: 'a', inside: [{ id: 'x' }] }, { id: 'b' }, { id: 'c' }] };

  it('puts each copy after its own, and tells where they are in document order', () => {
    const edit = duplicateAfter(doc, ['list.2', 'list.0', 'list.0.inside.0']);
    expect(getAt(edit?.doc ?? {}, 'list')).toMatchObject([{ id: 'a' }, { id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'c' }]);
    expect(edit?.paths).toEqual(['list.1', 'list.4']);
  });

  it('finds the places of many copies with one walk', () => {
    const count = 3000;
    const many: JsonObject = { list: Array.from({ length: count }, (_, i) => ({ id: `t${i}` })) };
    const paths = Array.from({ length: count }, (_, i) => `list.${i}`);
    expect(duplicateAfter(many, paths)?.paths).toEqual(paths.map((_, i) => `list.${i * 2 + 1}`));
  });
});
