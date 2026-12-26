import { describe, expect, it } from 'vitest';
import { DATA_LIMITS } from './types.js';
import type { Cells, Dataset } from './types.js';
import { applyChange, matches, rowProblems } from './rows.js';

const base = (): Dataset => ({
  title: 'Pedidos',
  columns: [
    { name: 'id', type: 'number' },
    { name: 'producto', type: 'text' },
    { name: 'pagado', type: 'bool' },
  ],
  rows: [
    [1001, 'Zapatillas', true],
    [1002, 'Polera, azul', null],
    [1012, 'Jeans', false],
  ],
});

describe('applyChange', () => {
  it('inserts immutably and copies the new row', () => {
    const set = base();
    const row: (string | number | boolean | null)[] = [1013, 'Mochila', true];
    const next = applyChange(set, { do: 'insert', data: 'pedidos', row });
    expect(next).not.toBe(set);
    expect(next.rows).toHaveLength(4);
    expect(next.rows[3]).toEqual(row);
    expect(set.rows).toHaveLength(3);
    row[1] = 'changed';
    expect(next.rows[3]?.[1]).toBe('Mochila');
    expect(next.title).toBe('Pedidos');
  });

  it('keeps the same dataset for a repeated key or wrong number of cells', () => {
    const set = base();
    expect(applyChange(set, { do: 'insert', data: 'pedidos', row: [1001, 'Otra', true] })).toBe(set);
    expect(applyChange(set, { do: 'insert', data: 'pedidos', row: [1003, 'Falta'] })).toBe(set);
    expect(applyChange(set, { do: 'insert', data: 'pedidos', row: [1003, 'Sobra', true, 1] })).toBe(set);
    expect(applyChange(set, { do: 'insert', data: 'pedidos', row: [1003, 'Mal tipo', 'si'] })).toBe(set);
    expect(applyChange(set, { do: 'insert', data: 'pedidos', row: [null, 'Sin clave', true] })).toBe(set);
  });

  it('compares keys as numbers when one is text', () => {
    const set = base();
    expect(applyChange(set, { do: 'insert', data: 'pedidos', row: ['1001', 'Choca', true] })).toBe(set);
    const updated = applyChange(set, { do: 'update', data: 'pedidos', key: '1012', cells: { pagado: true } });
    expect(updated.rows[2]).toEqual([1012, 'Jeans', true]);
    expect(set.rows[2]?.[2]).toBe(false);
    const deleted = applyChange(set, { do: 'delete', data: 'pedidos', key: '1002' });
    expect(deleted.rows.map((row) => row[0])).toEqual([1001, 1012]);
    expect(applyChange(set, { do: 'delete', data: 'pedidos', key: 9999 })).toBe(set);
  });

  it('updates cells, accepts null, rejects wrong types and repeated keys', () => {
    const set = base();
    const updated = applyChange(set, {
      do: 'update',
      data: 'pedidos',
      key: 1001,
      cells: { producto: null, pagado: false },
    });
    expect(updated.rows[0]).toEqual([1001, null, false]);
    expect(applyChange(set, { do: 'update', data: 'pedidos', key: 1001, cells: { pagado: 'no' } })).toBe(set);
    expect(applyChange(set, { do: 'update', data: 'pedidos', key: 1001, cells: { id: 1002 } })).toBe(set);
    expect(applyChange(set, { do: 'update', data: 'pedidos', key: 1001, cells: { nope: 'x' } })).toBe(set);
    expect(applyChange(set, { do: 'update', data: 'pedidos', key: 1001, cells: { pagado: true } })).toBe(set);
    expect(applyChange(set, { do: 'update', data: 'pedidos', key: 7, cells: { pagado: true } })).toBe(set);
  });

  it('respects the row limit and ignores select', () => {
    const rows = Array.from({ length: DATA_LIMITS.rows }, (_, index) => [index + 1, 'x', true]);
    const full: Dataset = { columns: base().columns, rows };
    expect(applyChange(full, { do: 'insert', data: 'pedidos', row: [9999, 'y', false] })).toBe(full);
    const set = base();
    expect(applyChange(set, { do: 'select', data: 'pedidos', where: { pagado: true } })).toBe(set);
  });

  it('handles hostile column names as data', () => {
    const set: Dataset = {
      columns: [
        { name: '__proto__', type: 'text' },
        { name: 'constructor', type: 'number' },
      ],
      rows: [['x', 5]],
    };
    expect(matches(set, set.rows[0] ?? [], JSON.parse('{"__proto__":"x"}') as Cells)).toBe(true);
    expect(matches(set, set.rows[0] ?? [], { constructor: 5 })).toBe(true);
    const updated = applyChange(set, { do: 'update', data: 'd', key: 'x', cells: JSON.parse('{"constructor":7}') as Cells });
    expect(updated.rows[0]).toEqual(['x', 7]);
  });
});

describe('matches', () => {
  it('matches by column name with numeric text equality and null', () => {
    const set = base();
    const row = set.rows[0] ?? [];
    expect(matches(set, row, {})).toBe(true);
    expect(matches(set, row, { pagado: true })).toBe(true);
    expect(matches(set, row, { id: '1001' })).toBe(true);
    expect(matches(set, row, { id: '01001' })).toBe(false);
    expect(matches(set, row, { producto: 'Otra' })).toBe(false);
    expect(matches(set, row, { nope: 'x' })).toBe(false);
    expect(matches(set, set.rows[1] ?? [], { pagado: null })).toBe(true);
    expect(matches(set, row, { pagado: null })).toBe(false);
  });
});

describe('rowProblems', () => {
  it('finds cells, types, duplicate columns, keys and limits', () => {
    expect(rowProblems(base())).toEqual([]);
    const bad: Dataset = {
      columns: [
        { name: 'id', type: 'number' },
        { name: 'id', type: 'text' },
        { name: 'total', type: 'number' },
      ],
      rows: [
        [1, 'a', 10],
        [1, 'b', 20],
        [2, 'c'],
        ['1012', 'd', 'no'],
        ['1012', 'e', 5],
        [null, 'f', 6],
      ],
    };
    const problems = rowProblems(bad);
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'column', column: 'id', path: ['columns', 1, 'name'] }),
        expect.objectContaining({ code: 'key', row: 1, path: ['rows', 1, 0] }),
        expect.objectContaining({ code: 'cells', row: 2, path: ['rows', 2] }),
        expect.objectContaining({ code: 'type', row: 3, column: 'id', path: ['rows', 3, 0] }),
        expect.objectContaining({ code: 'type', row: 3, column: 'total', path: ['rows', 3, 2] }),
        expect.objectContaining({ code: 'key', row: 4, path: ['rows', 4, 0] }),
        expect.objectContaining({ code: 'key', row: 5, path: ['rows', 5, 0] }),
      ]),
    );
    const manyRows: Dataset = {
      columns: [{ name: 'id', type: 'number' }],
      rows: Array.from({ length: DATA_LIMITS.rows + 1 }, (_, index) => [index]),
    };
    expect(rowProblems(manyRows)).toContainEqual({ path: ['rows', DATA_LIMITS.rows], code: 'limit', row: DATA_LIMITS.rows });
    const manyColumns: Dataset = {
      columns: Array.from({ length: DATA_LIMITS.columns + 1 }, (_, index) => ({ name: `c${index}`, type: 'text' as const })),
      rows: [],
    };
    expect(rowProblems(manyColumns)).toContainEqual({ path: ['columns', DATA_LIMITS.columns], code: 'limit' });
  });

  it('treats numeric and text keys the same across rows', () => {
    const set: Dataset = {
      columns: [{ name: 'clave', type: 'text' }],
      rows: [['1012'], ['1012']],
    };
    expect(rowProblems(set).some((problem) => problem.code === 'key' && problem.row === 1)).toBe(true);
    const numeric: Dataset = {
      columns: [{ name: 'clave', type: 'number' }],
      rows: [[1012], [1012]],
    };
    expect(rowProblems(numeric).some((problem) => problem.code === 'key' && problem.row === 1)).toBe(true);
  });
});

describe('keys', () => {
  it('can rewrite its own key in another form and keeps the dataset when nothing changes', () => {
    const set = base();
    expect(applyChange(set, { do: 'update', data: 'd', key: 1012, cells: { id: 1012 } })).toBe(set);
    expect(applyChange(set, { do: 'update', data: 'd', key: 1012, cells: { id: 2000 } }).rows[2]?.[0]).toBe(2000);
  });

  it('changes nothing in a dataset without columns', () => {
    const empty: Dataset = { columns: [], rows: [] };
    expect(applyChange(empty, { do: 'insert', data: 'd', row: [] })).toBe(empty);
  });
});
