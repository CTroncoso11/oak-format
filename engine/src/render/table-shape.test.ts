import { describe, expect, it } from 'vitest';
import { ShapeSchema } from '../specs/common.js';
import type { Shape } from '../types.js';
import { drawTableShape } from './table-shape.js';

const BOX = { x: 10, y: 20, width: 240, height: 120 };

function shapeOf(input: Record<string, unknown>): Shape {
  return ShapeSchema.parse({ id: 's1', kind: 'table', x: 0, y: 0, ...input });
}

const countClass = (svg: string, cls: string): number => (svg.match(new RegExp(`class="${cls}"`, 'g')) ?? []).length;

function gridLines(svg: string): Record<string, string>[] {
  return [...svg.matchAll(/<line class="sh-grid"[^>]*\/>/g)].map((match) => {
    const attrs: Record<string, string> = {};
    for (const attr of match[0].matchAll(/(\w+)="([^"]*)"/g)) {
      if (attr[1] && attr[2] !== undefined) attrs[attr[1]] = attr[2];
    }
    return attrs;
  });
}

describe('drawTableShape', () => {
  it('draws the right number of grid lines for a table', () => {
    const two = drawTableShape(shapeOf({ rows: [['A', 'B'], ['C', 'D']] }), BOX);
    expect(countClass(two, 'sh-grid')).toBe(2);
    expect(gridLines(two).filter((l) => l.y1 === l.y2)).toHaveLength(1);
    expect(gridLines(two).filter((l) => l.x1 === l.x2)).toHaveLength(1);
    const three = drawTableShape(
      shapeOf({
        rows: [
          ['A', 'B', 'C'],
          ['D', 'E', 'F'],
          ['G', 'H', 'I'],
        ],
      }),
      BOX,
    );
    expect(countClass(three, 'sh-grid')).toBe(4);
    expect(three).toContain('<rect class="sh-body"');
    expect(three).toContain('class="sh-t"');
    expect(three).toContain('>A<');
  });

  it('draws the header band only when header is true and marks its text bold', () => {
    const withHeader = drawTableShape(shapeOf({ rows: [['Nombre', 'Valor'], ['A', '1']], header: true }), BOX);
    expect(countClass(withHeader, 'sh-band')).toBe(1);
    expect(withHeader).toContain('font-weight="600"');
    expect(withHeader).toContain('Nombre');
    const without = drawTableShape(shapeOf({ rows: [['Nombre', 'Valor'], ['A', '1']], header: false }), BOX);
    expect(countClass(without, 'sh-band')).toBe(0);
    expect(without).not.toContain('font-weight="600"');
  });

  it('uses relative column and row weights and keeps rows at least 24 px', () => {
    const weighted = drawTableShape(shapeOf({ rows: [['A', 'B'], ['C', 'D']], colWidths: [2, 1], rowHeights: [3, 1] }), BOX);
    const lines = gridLines(weighted);
    const vertical = lines.find((l) => l.x1 === l.x2);
    const horizontal = lines.find((l) => l.y1 === l.y2);
    expect(Number(vertical?.x1)).toBeCloseTo(10 + 160, 5);
    expect(Number(horizontal?.y1)).toBeCloseTo(20 + 90, 5);
    const five = Array.from({ length: 5 }, () => ['x', 'y']);
    const small = drawTableShape(shapeOf({ rows: five }), BOX);
    const ys = gridLines(small)
      .filter((l) => l.y1 === l.y2)
      .map((l) => Number(l.y1));
    expect(ys).toEqual([44, 68, 92, 116]);
  });

  it('wraps cell text and clips overflow with an ellipsis', () => {
    const svg = drawTableShape(
      shapeOf({ rows: [['Texto muy largo que no cabe en la celda']], colWidths: [1] }),
      { x: 0, y: 0, width: 80, height: 40 },
    );
    expect(svg).toContain('…');
    expect(svg).not.toContain('Texto muy largo que no cabe en la celda');
    const wide = drawTableShape(
      shapeOf({ rows: [['Texto que cabe']] }),
      { x: 0, y: 0, width: 240, height: 40 },
    );
    expect(wide).toContain('>Texto que cabe<');
    expect(wide).not.toContain('…');
  });

  it('draws lists without vertical lines and prefixes items with bullets or numbers', () => {
    const numbered = drawTableShape(
      shapeOf({ kind: 'list', rows: [['Título'], ['Uno'], ['Dos']], header: true, listStyle: 'number' }),
      { x: 0, y: 0, width: 200, height: 120 },
    );
    const lines = gridLines(numbered);
    expect(lines).toHaveLength(2);
    expect(lines.every((l) => l.y1 === l.y2)).toBe(true);
    expect(numbered).toContain('>1. Uno<');
    expect(numbered).toContain('>2. Dos<');
    expect(numbered).not.toContain('1. Título');
    expect(countClass(numbered, 'sh-band')).toBe(1);
    const bullet = drawTableShape(
      shapeOf({ kind: 'list', rows: [['Punto uno'], ['Punto dos']], listStyle: 'bullet' }),
      { x: 0, y: 0, width: 200, height: 80 },
    );
    expect(bullet).toContain('>• Punto uno<');
    expect(bullet).toContain('>• Punto dos<');
    expect(gridLines(bullet)).toHaveLength(1);
    expect(gridLines(bullet).every((l) => l.y1 === l.y2)).toBe(true);
  });
});
