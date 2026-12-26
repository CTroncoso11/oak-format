import { describe, expect, it } from 'vitest';
import type { JsonObject } from './model.js';
import { findShape } from './shapes.js';
import { addColumn, addRow, removeColumn, removeRow, setCell, tableRows } from './table.js';

const DOC: JsonObject = {
  type: 'flow',
  nodes: [],
  edges: [],
  shapes: [
    {
      id: 't1',
      kind: 'table',
      x: 0,
      y: 0,
      width: 240,
      height: 120,
      rows: [
        ['A', 'B', 'C'],
        ['D', 'E', 'F'],
      ],
      header: true,
      colWidths: [1, 2, 3],
      rowHeights: [2, 1],
    },
    { id: 'l1', kind: 'list', x: 0, y: 0, rows: [['Uno'], ['Dos']] },
    { id: 'r1', kind: 'rect', x: 0, y: 0 },
  ],
};

const rowsOf = (doc: JsonObject, id = 't1'): unknown => findShape(doc, id)?.rows;
const shape = (doc: JsonObject, id = 't1'): JsonObject => {
  const found = findShape(doc, id);
  if (!found) throw new Error(`forma ${id} ausente`);
  return found;
};

describe('table model', () => {
  it('reads rows as a rectangular grid and supplies a default when missing', () => {
    expect(tableRows({ rows: [['a', 'b'], ['c']] })).toEqual([
      ['a', 'b'],
      ['c', ''],
    ]);
    expect(tableRows({ kind: 'table' })).toEqual([
      ['', ''],
      ['', ''],
    ]);
    expect(tableRows({ kind: 'list' })).toEqual([['']]);
  });

  it('adds rows at the end or at an index and keeps row weights in sync', () => {
    const appended = addRow(DOC, 't1');
    expect(rowsOf(appended)).toEqual([
      ['A', 'B', 'C'],
      ['D', 'E', 'F'],
      ['', '', ''],
    ]);
    expect(shape(appended).rowHeights).toEqual([2, 1, 1]);
    expect(shape(appended).colWidths).toEqual([1, 2, 3]);
    const inserted = addRow(DOC, 't1', 1);
    expect(rowsOf(inserted)).toEqual([
      ['A', 'B', 'C'],
      ['', '', ''],
      ['D', 'E', 'F'],
    ]);
    expect(shape(inserted).rowHeights).toEqual([2, 1, 1]);
    expect(addRow(DOC, 't1', 9)).toBe(DOC);
    expect(findShape(addRow(DOC, 't1'), 't1')?.rows).toEqual([
      ['A', 'B', 'C'],
      ['D', 'E', 'F'],
      ['', '', ''],
    ]);
  });

  it('adds columns at the end or at an index and keeps column weights in sync', () => {
    const appended = addColumn(DOC, 't1');
    expect(rowsOf(appended)).toEqual([
      ['A', 'B', 'C', ''],
      ['D', 'E', 'F', ''],
    ]);
    expect(shape(appended).colWidths).toEqual([1, 2, 3, 1]);
    expect(shape(appended).rowHeights).toEqual([2, 1]);
    const inserted = addColumn(DOC, 't1', 0);
    expect(rowsOf(inserted)).toEqual([
      ['', 'A', 'B', 'C'],
      ['', 'D', 'E', 'F'],
    ]);
    expect(shape(inserted).colWidths).toEqual([1, 1, 2, 3]);
    expect(addColumn(DOC, 't1', 8)).toBe(DOC);
  });

  it('removes rows and columns, refusing to leave the table empty', () => {
    const noRow = removeRow(DOC, 't1', 1);
    expect(rowsOf(noRow)).toEqual([['A', 'B', 'C']]);
    expect(shape(noRow).rowHeights).toEqual([2]);
    const noCol = removeColumn(DOC, 't1', 1);
    expect(rowsOf(noCol)).toEqual([
      ['A', 'C'],
      ['D', 'F'],
    ]);
    expect(shape(noCol).colWidths).toEqual([1, 3]);
    const single = { ...shape(DOC), rows: [['A', 'B']], rowHeights: [1], colWidths: [1, 1] };
    const oneRowDoc: JsonObject = { ...DOC, shapes: [single] };
    expect(removeRow(oneRowDoc, 't1', 0)).toBe(oneRowDoc);
    const singleCol = { ...shape(DOC), rows: [['A'], ['B']], rowHeights: [1, 1], colWidths: [1] };
    const oneColDoc: JsonObject = { ...DOC, shapes: [singleCol] };
    expect(removeColumn(oneColDoc, 't1', 0)).toBe(oneColDoc);
    expect(removeRow(DOC, 't1', 5)).toBe(DOC);
    expect(removeColumn(DOC, 't1', -1)).toBe(DOC);
  });

  it('sets one cell and refuses unknown shapes, other kinds and bad indexes', () => {
    const next = setCell(DOC, 't1', 1, 2, 'Nuevo');
    expect(rowsOf(next)).toEqual([
      ['A', 'B', 'C'],
      ['D', 'E', 'Nuevo'],
    ]);
    expect(shape(next).colWidths).toEqual([1, 2, 3]);
    expect(shape(next).rowHeights).toEqual([2, 1]);
    expect(setCell(DOC, 't1', 0, 0, 'A')).toBe(DOC);
    expect(setCell(DOC, 't1', 9, 0, 'x')).toBe(DOC);
    expect(setCell(DOC, 't1', 0, 9, 'x')).toBe(DOC);
    expect(setCell(DOC, 'nada', 0, 0, 'x')).toBe(DOC);
    expect(setCell(DOC, 'r1', 0, 0, 'x')).toBe(DOC);
    expect(addRow(DOC, 'l1')).toBeDefined();
    expect(findShape(addRow(DOC, 'l1'), 'l1')?.rows).toEqual([['Uno'], ['Dos'], ['']]);
    expect(shape(addRow(DOC, 'l1'), 'l1')).not.toHaveProperty('rowHeights');
  });

  it('keeps weights absent when the shape never had them', () => {
    const plain: JsonObject = {
      type: 'flow',
      nodes: [],
      edges: [],
      shapes: [{ id: 't', kind: 'table', x: 0, y: 0, rows: [['A', 'B']] }],
    };
    const next = addRow(plain, 't');
    expect(findShape(next, 't')?.rows).toEqual([
      ['A', 'B'],
      ['', ''],
    ]);
    expect(findShape(next, 't')).not.toHaveProperty('colWidths');
    expect(findShape(next, 't')).not.toHaveProperty('rowHeights');
  });
});
