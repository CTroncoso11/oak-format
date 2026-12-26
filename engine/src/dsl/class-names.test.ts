import { expect, test } from 'vitest';
import type { JsonObject } from '../model/model.js';
import { parseOak, toOak } from './index.js';

const NAMES = ['title', 'kicker', 'lead', 'aspect', 'lang', 'legend', 'direction', 'positions', 'set', 'shape', 'comment', 'animate', 'color', 'style', 'motion', 'packet', 'icon', 'dataset', 'body', 'scenario', 'on', 'trace', 'heat', 'class', 'node', '__proto__'];

const FORMATS: JsonObject[] = [{}, { format: 2 }, { format: 3 }];
const CARDINALITIES: JsonObject[] = [{}, { fromCard: '1' }, { toCard: '*' }, { fromCard: '1', toCard: '0..*' }];

test.each(NAMES)('a relation that starts in the class %s comes back, with any cardinality', (id) => {
  for (const format of FORMATS) {
    for (const cards of CARDINALITIES) {
      const doc: JsonObject = { type: 'class', ...format, classes: [{ id }, { id: 'b' }], relations: [{ from: id, to: 'b', kind: 'association', ...cards }] };
      const { data, errors } = parseOak(toOak(doc));
      expect(errors).toEqual([]);
      expect(data).toMatchObject({ classes: [{ id }, { id: 'b' }], relations: [{ from: id, to: 'b', ...cards }] });
      expect(parseOak(toOak(data)).data).toEqual(data);
    }
  }
});

test('a title with an arrow in its text is still a title', () => {
  expect(parseOak('class\ntitle "a --> b"\nclass a\n').data).toMatchObject({ title: 'a --> b' });
  expect(parseOak('class\ntitle uno --> dos\nclass uno\n').data).toMatchObject({ title: expect.any(String) });
});
