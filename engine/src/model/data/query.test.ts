import { describe, expect, it } from 'vitest';
import type { DataQuery, Dataset } from './types.js';
import { flows, matrix, percentages, points, queryProblems, series } from './query.js';

const pedidos = (): Dataset => ({
  columns: [
    { name: 'id', type: 'number' },
    { name: 'producto', type: 'text' },
    { name: 'ciudad', type: 'text' },
    { name: 'total', type: 'number' },
    { name: 'estado', type: 'text' },
    { name: 'hora', type: 'number' },
    { name: 'fecha', type: 'text' },
  ],
  rows: [
    [1, 'Zapatillas', 'Santiago', 10000, 'pagado', 9, '2026-01-03'],
    [2, 'Polera', 'Temuco', 5000, 'pagado', 10, '2026-01-01'],
    [3, 'Mochila', 'Santiago', 7000, 'rechazado', 9, '2026-01-02'],
    [4, 'Zapatillas', 'Temuco', null, 'pendiente', 11, '2026-01-01'],
    [5, 'Jeans', 'Santiago', 3000, 'pagado', 10, '2026-01-03'],
  ],
});

const floats = (): Dataset => ({
  columns: [
    { name: 'k', type: 'text' },
    { name: 'g', type: 'text' },
    { name: 'v', type: 'number' },
  ],
  rows: [
    ['a', 'x', 0.1],
    ['b', 'x', 0.2],
    ['c', 'x', null],
    ['d', 'y', 1],
    ['e', 'y', 3],
  ],
});

describe('series', () => {
  it('sums by text in order of appearance with a split', () => {
    const result = series(pedidos(), { from: 'pedidos', by: 'producto', sum: 'total' });
    expect(result.categories).toEqual(['Zapatillas', 'Polera', 'Mochila', 'Jeans']);
    expect(result.ordered).toBe(false);
    expect(result.series).toEqual([{ name: '', values: [10000, 5000, 7000, 3000] }]);
    const split = series(pedidos(), { from: 'pedidos', by: 'producto', sum: 'total', split: 'estado' });
    expect(split.series.map((line) => line.name)).toEqual(['pagado', 'rechazado', 'pendiente']);
    expect(split.series.find((line) => line.name === 'pagado')?.values).toEqual([10000, 5000, 0, 3000]);
    expect(split.series.find((line) => line.name === 'rechazado')?.values).toEqual([0, 0, 7000, 0]);
    expect(split.series.find((line) => line.name === 'pendiente')?.values).toEqual([0, 0, 0, 0]);
  });

  it('counts rows and averages skipping null numbers without float noise', () => {
    const set = floats();
    expect(series(set, { from: 'd', by: 'g', sum: 'v' })).toEqual({
      categories: ['x', 'y'],
      ordered: false,
      series: [{ name: '', values: [0.3, 4] }],
    });
    expect(series(set, { from: 'd', by: 'g', avg: 'v' }).series[0]?.values).toEqual([0.15, 2]);
    expect(series(set, { from: 'd', by: 'g' }).series[0]?.values).toEqual([3, 2]);
    expect(series(set, { from: 'd', by: 'k', sum: 'v' }).series[0]?.values).toEqual([0.1, 0.2, 0, 1, 3]);
    expect(series(set, { from: 'd', by: 'k', avg: 'v' }).series[0]?.values).toEqual([0.1, 0.2, 0, 1, 3]);
  });

  it('orders numbers and ISO dates ascending and marks them ordered', () => {
    const byHour = series(pedidos(), { from: 'pedidos', by: 'hora', sum: 'total' });
    expect(byHour.ordered).toBe(true);
    expect(byHour.categories).toEqual(['9', '10', '11']);
    expect(byHour.series[0]?.values).toEqual([17000, 8000, 0]);
    const byDate = series(pedidos(), { from: 'pedidos', by: 'fecha', sum: 'total' });
    expect(byDate.ordered).toBe(true);
    expect(byDate.categories).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
    expect(byDate.series[0]?.values).toEqual([5000, 7000, 13000]);
    const notDate: Dataset = {
      columns: [{ name: 'd', type: 'text' }, { name: 'v', type: 'number' }],
      rows: [['2026-01-03', 1], ['hola', 2]],
    };
    expect(series(notDate, { from: 'd', by: 'd', sum: 'v' }).ordered).toBe(false);
  });

  it('sorts by value or name and groups the rest into the given word', () => {
    const byValue = series(pedidos(), { from: 'pedidos', by: 'producto', sum: 'total', sort: 'value' });
    expect(byValue.categories).toEqual(['Zapatillas', 'Mochila', 'Polera', 'Jeans']);
    expect(byValue.series[0]?.values).toEqual([10000, 7000, 5000, 3000]);
    const byName = series(pedidos(), { from: 'pedidos', by: 'producto', sum: 'total', sort: 'name' });
    expect(byName.categories).toEqual(['Jeans', 'Mochila', 'Polera', 'Zapatillas']);
    expect(byName.series[0]?.values).toEqual([3000, 7000, 5000, 10000]);
    const top = series(pedidos(), { from: 'pedidos', by: 'producto', sum: 'total', top: 2 }, 'Other');
    expect(top.categories).toEqual(['Zapatillas', 'Mochila', 'Other']);
    expect(top.series[0]?.values).toEqual([10000, 7000, 8000]);
    const topDefault = series(pedidos(), { from: 'pedidos', by: 'producto', sum: 'total', top: 2, sort: 'value' });
    expect(topDefault.categories).toEqual(['Zapatillas', 'Mochila', 'Otros']);
    expect(topDefault.series[0]?.values).toEqual([10000, 7000, 8000]);
    const topName = series(pedidos(), { from: 'pedidos', by: 'producto', sum: 'total', top: 2, sort: 'name' }, 'Other');
    expect(topName.categories).toEqual(['Mochila', 'Zapatillas', 'Other']);
  });

  it('merges the rest of a split chart and averages with its counts', () => {
    const set: Dataset = {
      columns: [
        { name: 'by', type: 'text' },
        { name: 'split', type: 'text' },
        { name: 'v', type: 'number' },
      ],
      rows: [
        ['A', 's1', 10],
        ['A', 's1', 20],
        ['B', 's1', 30],
        ['C', 's2', 40],
        ['A', 's2', 50],
        ['B', 's2', 60],
      ],
    };
    const top = series(set, { from: 'd', by: 'by', avg: 'v', split: 'split', top: 1 });
    expect(top.categories).toEqual(['B', 'Otros']);
    expect(top.series).toEqual([
      { name: 's1', values: [30, 15] },
      { name: 's2', values: [60, 45] },
    ]);
  });

  it('returns empty categories for missing columns', () => {
    expect(series(pedidos(), { from: 'pedidos', by: 'nope', sum: 'total' })).toEqual({ categories: [], ordered: false, series: [] });
    expect(series(pedidos(), { from: 'pedidos', by: 'producto', sum: 'nope' })).toEqual({ categories: [], ordered: false, series: [] });
    expect(series(pedidos(), { from: 'pedidos', by: 'producto', split: 'nope' })).toEqual({ categories: [], ordered: false, series: [] });
  });
});

describe('points', () => {
  it('skips missing numbers and maps group, size and label', () => {
    const set: Dataset = {
      columns: [
        { name: 'id', type: 'number' },
        { name: 'x', type: 'number' },
        { name: 'y', type: 'number' },
        { name: 'color', type: 'text' },
        { name: 'size', type: 'number' },
      ],
      rows: [
        [1, 2, 10, 'pagado', 3],
        [2, null, 20, 'pendiente', 4],
        [3, 4, null, 'pagado', 5],
        [4, 5, 15, null, null],
      ],
    };
    expect(points(set, { from: 'd', x: 'x', y: 'y', color: 'color', size: 'size' })).toEqual([
      { x: 2, y: 10, group: 'pagado', size: 3, label: '1' },
      { x: 5, y: 15, label: '4' },
    ]);
    expect(points(set, { from: 'd', x: 'x' })).toEqual([]);
    expect(points(set, { from: 'd', x: 'x', y: 'y', color: 'nope' })).toEqual([]);
  });
});

describe('matrix', () => {
  const heat = (): Dataset => ({
    columns: [
      { name: 'servicio', type: 'text' },
      { name: 'hora', type: 'number' },
      { name: 'latency', type: 'number' },
    ],
    rows: [
      ['api', 14, 600],
      ['tienda', 14, 500],
      ['api', 14, 700],
      ['api', 15, null],
      ['tienda', 15, 300],
    ],
  });

  it('averages rows of the same cell and orders axes', () => {
    const result = matrix(heat(), { from: 'dia', x: 'hora', y: 'servicio', color: 'latency' });
    expect(result.xs).toEqual(['14', '15']);
    expect(result.ys).toEqual(['api', 'tienda']);
    expect(result.values).toEqual([
      [650, null],
      [500, 300],
    ]);
    expect(result.max).toBe(650);
    expect(matrix(heat(), { from: 'dia', x: 'hora', y: 'servicio', color: 'latency', max: 900 }).max).toBe(900);
  });

  it('takes the axes from by and split, adds up a sum and counts rows', () => {
    const at = (q: Omit<DataQuery, 'from'>) => matrix(heat(), { from: 'dia', ...q }).values;
    expect(at({ by: 'hora', split: 'servicio', avg: 'latency' })).toEqual(at({ x: 'hora', y: 'servicio', color: 'latency' }));
    expect(at({ x: 'hora', y: 'servicio', sum: 'latency' })).toEqual([[1300, null], [500, 300]]);
    expect(at({ x: 'hora', y: 'servicio', count: true })).toEqual([[2, 1], [1, 1]]);
  });

  it('returns an empty matrix when a column is missing', () => {
    expect(matrix(heat(), { from: 'dia', x: 'hora', y: 'servicio' })).toEqual({ xs: [], ys: [], values: [], max: 0 });
  });
});

describe('flows', () => {
  it('makes one node per level even with the same word and aggregates links', () => {
    const set: Dataset = {
      columns: [
        { name: 'a', type: 'text' },
        { name: 'b', type: 'text' },
        { name: 'v', type: 'number' },
      ],
      rows: [
        ['inicio', 'pago', 10],
        ['inicio', 'pago', 5],
        ['inicio', 'fin', 2],
        ['pago', 'pago', 3],
        ['pago', 'fin', 0],
        ['inicio', 'pago', null],
      ],
    };
    const result = flows(set, { from: 'd', steps: ['a', 'b'], sum: 'v' });
    expect(result.nodes).toEqual([
      { id: '0:inicio', title: 'inicio', level: 0 },
      { id: '0:pago', title: 'pago', level: 0 },
      { id: '1:pago', title: 'pago', level: 1 },
      { id: '1:fin', title: 'fin', level: 1 },
    ]);
    expect(result.links).toEqual([
      { from: '0:inicio', to: '1:pago', value: 15 },
      { from: '0:inicio', to: '1:fin', value: 2 },
      { from: '0:pago', to: '1:pago', value: 3 },
    ]);
    expect(result.links).toHaveLength(3);
  });

  it('counts rows by default and rejects missing steps', () => {
    const set: Dataset = {
      columns: [
        { name: 'a', type: 'text' },
        { name: 'b', type: 'text' },
      ],
      rows: [
        ['x', 'y'],
        ['x', 'y'],
        ['x', 'z'],
      ],
    };
    const result = flows(set, { from: 'd', steps: ['a', 'b'] });
    expect(result.links).toEqual([
      { from: '0:x', to: '1:y', value: 2 },
      { from: '0:x', to: '1:z', value: 1 },
    ]);
    expect(flows(set, { from: 'd', steps: ['a', 'nope'] })).toEqual({ nodes: [], links: [] });
    expect(flows(set, { from: 'd' })).toEqual({ nodes: [], links: [] });
  });
});

describe('percentages', () => {
  it('adds up to 100 with the largest remainder', () => {
    expect(percentages([1, 2, 3])).toEqual([17, 33, 50]);
    expect(percentages([1, 1, 1])).toEqual([34, 33, 33]);
    const six = percentages([1, 1, 1, 1, 1, 1]);
    expect(six.reduce((sum, value) => sum + value, 0)).toBe(100);
    expect(six).toEqual([17, 17, 17, 17, 16, 16]);
    expect(percentages([0.1, 0.2, 0.7])).toEqual([10, 20, 70]);
    expect(percentages([0, 0])).toEqual([0, 0]);
    expect(percentages([-1, 1])).toEqual([0, 100]);
    expect(percentages([])).toEqual([]);
  });
});

describe('queryProblems', () => {
  it('reports missing fields, missing columns and non-number measures', () => {
    const set = pedidos();
    expect(queryProblems(set, { from: 'pedidos', by: 'producto', sum: 'total' })).toEqual([]);
    expect(queryProblems(set, { from: 'pedidos' })).toEqual([{ key: 'by', code: 'missing' }]);
    expect(queryProblems(set, { from: '', by: 'producto' })).toEqual([{ key: 'from', code: 'missing' }]);
    expect(queryProblems(set, { from: 'p', by: 'nope', sum: 'total' })).toEqual([{ key: 'by', column: 'nope', code: 'noColumn' }]);
    expect(queryProblems(set, { from: 'p', by: 'producto', sum: 'producto' })).toEqual([
      { key: 'sum', column: 'producto', code: 'notNumber' },
    ]);
    expect(queryProblems(set, { from: 'p', by: 'producto', avg: 'estado', size: 'ciudad' })).toEqual([
      { key: 'avg', column: 'estado', code: 'notNumber' },
      { key: 'size', column: 'ciudad', code: 'notNumber' },
    ]);
    expect(queryProblems(set, { from: 'p', by: '', sum: 'total' })).toEqual([{ key: 'by', code: 'missing' }]);
    expect(queryProblems(set, { from: 'p', x: 'hora' })).toEqual([{ key: 'y', code: 'missing' }]);
    expect(queryProblems(set, { from: 'p', y: 'total' })).toEqual([{ key: 'x', code: 'missing' }]);
    expect(queryProblems(set, { from: 'p', steps: [] })).toEqual([{ key: 'steps', code: 'missing' }]);
    expect(queryProblems(set, { from: 'p', steps: ['ciudad', 'nope'] })).toEqual([
      { key: 'steps', column: 'nope', code: 'noColumn' },
    ]);
    expect(queryProblems(set, { from: 'p', steps: ['ciudad', 'estado'], sum: 'total' }).filter((problem) => problem.code === 'noColumn')).toEqual([]);
  });

  it('works with hostile column names', () => {
    const set: Dataset = {
      columns: [
        { name: '__proto__', type: 'text' },
        { name: 'constructor', type: 'number' },
      ],
      rows: [['a', 1]],
    };
    expect(queryProblems(set, { from: 'd', by: '__proto__', sum: 'constructor' })).toEqual([]);
    expect(series(set, { from: 'd', by: '__proto__', sum: 'constructor' })).toEqual({
      categories: ['a'],
      ordered: false,
      series: [{ name: '', values: [1] }],
    });
  });
});

describe('hard cases', () => {
  const two = (rows: Dataset['rows']): Dataset => ({
    columns: [
      { name: 'k', type: 'text' },
      { name: 'v', type: 'number' },
    ],
    rows,
  });

  it('adds decimals without noise, also when big terms cancel', () => {
    const set = two([
      ['a', 100.1],
      ['a', -100],
      ['b', 1e-7],
      ['b', 2e-7],
    ]);
    expect(series(set, { from: 'd', by: 'k', sum: 'v' }).series[0]?.values).toEqual([0.1, 3e-7]);
  });

  it('labels the rows without a value and keeps prototype words apart', () => {
    const set = two([
      [null, 1],
      ['__proto__', 2],
      ['toString', 3],
      ['', 4],
    ]);
    const out = series(set, { from: 'd', by: 'k', sum: 'v' });
    expect(out.categories).toEqual(['—', '__proto__', 'toString']);
    expect(out.series[0]?.values).toEqual([5, 2, 3]);
  });

  it('sorts names with accents and digits as a person would', () => {
    const set = two([
      ['Zapato', 1],
      ['Árbol', 1],
      ['item 10', 1],
      ['item 9', 1],
    ]);
    expect(series(set, { from: 'd', by: 'k', sort: 'name' }).categories).toEqual(['Árbol', 'item 9', 'item 10', 'Zapato']);
  });

  it('keeps the first of a tie at the limit and folds a category already called like the rest', () => {
    const set = two([
      ['Otros', 100],
      ['a', 5],
      ['b', 5],
      ['c', 1],
    ]);
    const out = series(set, { from: 'd', by: 'k', sum: 'v', top: 1 });
    expect(out.categories).toEqual(['a', 'Otros']);
    expect(out.series[0]?.values).toEqual([5, 106]);
  });

  it('is not ordered once sorted by value or folded', () => {
    const set: Dataset = { columns: [{ name: 'n', type: 'number' }], rows: [[3], [1], [1], [2]] };
    expect(series(set, { from: 'd', by: 'n' }).ordered).toBe(true);
    expect(series(set, { from: 'd', by: 'n', sort: 'value' }).ordered).toBe(false);
    expect(series(set, { from: 'd', by: 'n', top: 1 }).ordered).toBe(false);
    expect(series(set, { from: 'd', by: 'n', top: 3 }).ordered).toBe(true);
  });

  it('gives empty results for a dataset without rows', () => {
    const set = two([]);
    expect(series(set, { from: 'd', by: 'k' })).toEqual({ categories: [], ordered: false, series: [] });
    expect(points(set, { from: 'd', x: 'v', y: 'v' })).toEqual([]);
    expect(matrix(set, { from: 'd', x: 'k', y: 'k', color: 'v' })).toEqual({ xs: [], ys: [], values: [], max: 0 });
    expect(flows(set, { from: 'd', steps: ['k', 'k'] })).toEqual({ nodes: [], links: [] });
  });

  it('drops the nodes that no link with a positive value reaches', () => {
    const set = two([
      ['a', 1],
      ['b', -1],
    ]);
    expect(flows(set, { from: 'd', steps: ['k', 'k'], sum: 'v' }).nodes.map((node) => node.id)).toEqual(['0:a', '1:a']);
  });

  it('keeps percentages exact with ties, huge and tiny values', () => {
    expect(percentages([1e308, 1e308])).toEqual([50, 50]);
    expect(percentages([29, 71])).toEqual([29, 71]);
    expect(percentages([NaN, Infinity, 5])).toEqual([0, 0, 100]);
    expect(percentages(Array.from({ length: 200 }, () => 1)).reduce((a, b) => a + b, 0)).toBe(100);
  });
});
