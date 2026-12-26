import { describe, expect, test } from 'vitest';
import { DiagramSpecSchema, ShapeSchema } from '../types.js';
import { parseOak, toOak } from './index.js';

const SHAPES = [
  { id: 't', kind: 'table', x: 1, y: 2, width: 200, height: 80, rows: [['Plan', '10', 'true'], ['', 'a, "b" [c]', 'null']], header: true, colWidths: [80, 60.5, 59.5], rowHeights: [40, 40] },
  { id: 'l', kind: 'list', x: 1, y: 200, rows: [['uno'], ['2']], header: false, listStyle: 'number' },
  { id: 'e', kind: 'table', x: 1, y: 300, rows: [] },
  { id: 'i', kind: 'icon', x: 1, y: 400, icon: 'si:react' },
  { id: 'r', kind: 'partial-rect', x: 1, y: 500, sides: ['top', 'left'] },
];

describe('free shapes in .oak', () => {
  test('every field of a shape reads back as it was written', () => {
    const doc = { type: 'flow', nodes: [{ id: 'a', label: 'A' }], edges: [], shapes: SHAPES };
    const { data, errors } = parseOak(toOak(doc));
    expect(errors).toEqual([]);
    expect(data).toEqual(doc);
    expect(DiagramSpecSchema.safeParse(data).error?.issues ?? []).toEqual([]);
  });

  test('cells written without quotes are text', () => {
    const { data, errors } = parseOak('flow right\na "A"\nshape t table [rows: [[Plan, 10], [si, -2.5]], header] @ 1,2\n');
    expect(errors).toEqual([]);
    expect(data).toMatchObject({ shapes: [{ rows: [['Plan', '10'], ['si', '-2.5']], header: true }] });
  });

  test('no field of the schema is unknown to the language', () => {
    const unknown = Object.keys(ShapeSchema.shape)
      // The text calls the last one `rows`.
      .filter((key) => !['id', 'kind', 'tableRows'].includes(key))
      .filter((key) => parseOak(`flow right format 3\na "A"\nshape s ${['chart', 'data'].includes(key) ? 'chart' : 'rect'} [${key}: 1] @ 1,2\n`).errors.some(({ message }) => message.includes(`«${key}»`) && message.includes('desconocido')));
    expect(unknown).toEqual([]);
  });
});
