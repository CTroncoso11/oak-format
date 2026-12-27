import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../model/model.js';
import { parseOak } from '../dsl/index.js';
import { analyze } from './analyze.js';
import { drawableOf } from './drawable.js';
import { issuesIn } from './issues.js';

const drawable = (data: JsonObject): unknown => drawableOf(data, issuesIn(data).issues);

describe('what can be drawn while the person writes', () => {
  it('is the same object when nothing is wrong, also with names that a drawing leaves out', () => {
    const data: JsonObject = { type: 'flow', format: 2, nodes: [{ id: 'a', label: 'A', class: 'nadie' }], edges: [] };
    expect(drawable(data)).toBe(data);
  });

  it('has no wrong field, and the rest of its element stays', () => {
    expect(drawable({ type: 'architecture', nodes: [{ id: 'a', title: 'A', tech: 'raect' }], edges: [] })).toEqual({ type: 'architecture', nodes: [{ id: 'a', title: 'A' }], edges: [] });
  });

  it('has no element without what it needs, nor the connections that named it', () => {
    const data: JsonObject = { type: 'architecture', nodes: [{ id: 'a', title: 'A' }, { id: 'b' }, { id: 'c', title: 'C' }], edges: [{ from: 'a', to: 'b' }, { from: 'a', to: 'c' }, { from: 'c', to: 'nadie' }] };
    expect(drawable(data)).toEqual({ type: 'architecture', nodes: [{ id: 'a', title: 'A' }, { id: 'c', title: 'C' }], edges: [{ from: 'a', to: 'c' }] });
  });

  it('loses a wrong definition, and one page but not the others', () => {
    const page = { type: 'flow', nodes: [{ id: 'a', label: 'A' }], edges: [] };
    const file = { type: 'pages', format: 2, colors: { marca: 'rojo', otra: '#112233' }, pages: [{ id: 'uno', name: 'Uno', diagram: { type: 'chart', kind: 'bar', series: [] } }, { id: 'dos', name: 'Dos', diagram: page }] };
    expect(drawable(file)).toEqual({ type: 'pages', format: 2, colors: { otra: '#112233' }, pages: [{ id: 'dos', name: 'Dos', diagram: page }] });
  });

  it('is nothing when the file cannot stand', () => {
    expect(drawable({ type: 'floww' })).toBeUndefined();
    expect(analyze('zzz right\na "A"')).not.toHaveProperty('drawable');
  });

  it('does not change what was read', () => {
    const data: JsonObject = { type: 'flow', nodes: [{ id: 'a', label: 'A' }], edges: [{ from: 'a', to: 'b' }] };
    const before = structuredClone(data);
    drawable(data);
    expect(data).toEqual(before);
  });

  it('has the lines that are right around one that is half written', () => {
    const { drawable: found } = analyze('flow right\na "A"\nb "B\nc "C" [\n\na -> b\nb -> \nb -> d');
    const { data } = parseOak('flow right\na "A"\nb "B"\nc "C"\n\na -> b');
    expect(found).toEqual(data);
  });
});
