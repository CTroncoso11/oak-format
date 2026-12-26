import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../../model/model.js';
import { chartMaker } from './chart.js';

const diagram: JsonObject = {
  format: 3,
  type: 'architecture',
  datasets: { pedidos: { columns: [{ name: 'id', type: 'number' }, { name: 'total', type: 'number' }], rows: [[1, 10], [2, 20]] } },
  shapes: [
    { id: 'v', kind: 'chart', chart: 'bar', x: 5, y: 6, data: { from: 'pedidos', by: 'id', sum: 'total' } },
    { id: 'quieto', kind: 'chart', chart: 'bar', x: 0, y: 0, data: { from: 'otro', by: 'id' } },
    { id: 'r', kind: 'rect', x: 0, y: 0 },
  ],
  animate: { steps: [{ actions: [{ do: 'update', data: 'pedidos', key: 1, cells: { total: 100 } }] }] },
};

describe('chartMaker', () => {
  const [source, ...rest] = chartMaker(diagram);
  const rows = (total: number) => ({ rows: () => ({ set: { columns: [{ name: 'id', type: 'number' as const }, { name: 'total', type: 'number' as const }], rows: [[1, total], [2, 20]] } }), metric: () => undefined, written: () => [] });

  it('follows only the charts whose rows a scene changes', () => {
    expect(rest).toEqual([]);
    expect(source?.piece).toBe('v');
    expect(source?.slot).toBe('chart');
    expect(source?.reads).toEqual({ data: ['pedidos'] });
  });

  it('draws the rows of the moment, and part of the way to the next ones', () => {
    const [a, b, half] = [source?.draw(rows(10)), source?.draw(rows(100)), source?.between(rows(10), rows(100), 0.5)];
    expect(a).not.toBe(b);
    expect(half).toContain('>55<');
  });
});
