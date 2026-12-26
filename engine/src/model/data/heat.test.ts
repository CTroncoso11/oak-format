import { describe, expect, it } from 'vitest';
import type { Dataset, Heat } from './types.js';
import { heatAt } from './heat.js';

const dataset: Dataset = {
  title: 'Día',
  columns: [
    { name: 'servicio', type: 'text' },
    { name: 'hora', type: 'number' },
    { name: 'latency', type: 'number' },
  ],
  rows: [
    ['api', 1, 999],
    ['web', 1, 10],
    ['api', 2, 100],
    ['web', 2, 50],
    ['api', 2, 300],
    ['api', 2, null],
  ],
};

const heat: Heat = { metric: 'latency', data: 'dia', on: 'servicio', time: 'hora' };

describe('heatAt', () => {
  it('defaults to the last moment, averages repeated rows and skips null', () => {
    const out = heatAt(dataset, heat);
    expect(out.moments).toEqual([1, 2]);
    expect(out.moment).toBe(2);
    expect(out.values.get('api')).toBe(200);
    expect(out.values.get('web')).toBe(50);
    expect(out.max).toBe(200);
    expect(out.values.size).toBe(2);
  });

  it('selects a given moment', () => {
    const out = heatAt(dataset, heat, 1);
    expect(out.moment).toBe(1);
    expect(out.values.get('api')).toBe(999);
    expect(out.values.get('web')).toBe(10);
    expect(out.max).toBe(999);
  });

  it('falls back to the last moment for an unknown moment', () => {
    expect(heatAt(dataset, heat, 99).moment).toBe(2);
    expect(heatAt(dataset, heat, 'dos').moment).toBe(2);
    expect(heatAt(dataset, heat, '1').values.get('api')).toBe(999);
  });

  it('uses the max of the heat definition when given', () => {
    expect(heatAt(dataset, { ...heat, max: 900 }).max).toBe(900);
    expect(heatAt(dataset, { ...heat, max: 900 }, 1).max).toBe(900);
  });

  it('averages across all rows when there is no time column', () => {
    const out = heatAt(dataset, { metric: 'latency', data: 'dia', on: 'servicio' });
    expect(out.moments).toEqual([]);
    expect(out.moment).toBeUndefined();
    expect(out.values.get('api')).toBeCloseTo((999 + 100 + 300) / 3, 9);
    expect(out.values.get('web')).toBe(30);
  });

  it('keeps text moments in order of appearance', () => {
    const set: Dataset = {
      columns: [
        { name: 'on', type: 'text' },
        { name: 'at', type: 'text' },
        { name: 'v', type: 'number' },
      ],
      rows: [
        ['b', 'tarde', 2],
        ['a', 'mañana', 1],
        ['a', 'tarde', 4],
      ],
    };
    const out = heatAt(set, { metric: 'v', data: 'x', on: 'on', time: 'at' });
    expect(out.moments).toEqual(['tarde', 'mañana']);
    expect(out.moment).toBe('mañana');
    expect(out.values.get('a')).toBe(1);
    expect(out.values.has('b')).toBe(false);
  });

  it('works with column and id names that shadow object prototypes', () => {
    const set: Dataset = {
      columns: [
        { name: '__proto__', type: 'text' },
        { name: 'constructor', type: 'number' },
      ],
      rows: [
        ['__proto__', 4],
        ['constructor', 6],
        ['toString', 8],
        ['toString', null],
      ],
    };
    const out = heatAt(set, { metric: 'constructor', data: 'x', on: '__proto__' });
    expect(out.values).toBeInstanceOf(Map);
    expect(out.values.get('__proto__')).toBe(4);
    expect(out.values.get('constructor')).toBe(6);
    expect(out.values.get('toString')).toBe(8);
  });

  it('skips nulls, non numeric metrics and rows without an on value', () => {
    const set: Dataset = {
      columns: [
        { name: 'on', type: 'text' },
        { name: 'v', type: 'number' },
      ],
      rows: [
        [null, 1],
        ['a', null],
        ['b', 10],
        ['b', -5],
      ],
    };
    const out = heatAt(set, { metric: 'v', data: 'x', on: 'on' });
    expect([...out.values.entries()]).toEqual([['b', 2.5]]);
    expect(out.max).toBe(2.5);
  });

  it('returns empty maps for missing columns and empty data', () => {
    expect(heatAt(dataset, { metric: 'nope', data: 'dia', on: 'servicio' })).toEqual({ values: new Map(), max: 0, moments: [] });
    expect(heatAt(dataset, { metric: 'latency', data: 'dia', on: 'nope', max: 50 })).toEqual({ values: new Map(), max: 50, moments: [] });
    const empty: Dataset = { columns: dataset.columns, rows: [] };
    const out = heatAt(empty, heat);
    expect(out.values.size).toBe(0);
    expect(out.moments).toEqual([]);
    expect(out.moment).toBeUndefined();
    expect(out.max).toBe(0);
  });

  it('converts numeric node ids to map keys', () => {
    const set: Dataset = {
      columns: [
        { name: 'id', type: 'number' },
        { name: 'v', type: 'number' },
      ],
      rows: [
        [1, 5],
        [2, 9],
      ],
    };
    const out = heatAt(set, { metric: 'v', data: 'x', on: 'id' });
    expect(out.values.get('1')).toBe(5);
    expect(out.values.get('2')).toBe(9);
  });
});
