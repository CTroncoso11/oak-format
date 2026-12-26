import { describe, expect, it } from 'vitest';
import { ChartSpecSchema } from '../specs/chart.js';
import type { Dataset } from '../model/data/types.js';
import { drawChartAt, renderChart, type BoxChart } from './chart.js';
import { isBlankChart, isOrderedAxis, resolveChart } from './chart-data.js';
import { heatLevel } from './chart-heatmap.js';
import { foldPie } from './chart-pie.js';
import { accumulated } from './chart-combo.js';

const orders: Dataset = {
  columns: [
    { name: 'id', type: 'number' },
    { name: 'producto', type: 'text' },
    { name: 'estado', type: 'text' },
    { name: 'total', type: 'number' },
    { name: 'hora', type: 'number' },
  ],
  rows: [
    [1, 'Zapatillas', 'pagado', 45990, 9],
    [2, 'Polera', 'pagado', 12990, 9],
    [3, 'Mochila', 'rechazado', null, 10],
  ],
};
const datasets = { pedidos: orders };
const hand = { type: 'chart', categories: ['a', 'b', 'c', 'd'], series: [{ name: 'x', values: [4, 3, 2, 1] }, { name: 'y', values: [1, 2, 3, 4] }] } as const;
const spec = (extra: Record<string, unknown>) => ChartSpecSchema.parse({ ...hand, ...extra });
const clean = (svg: string): void => {
  expect(svg).not.toMatch(/NaN|Infinity|undefined|="-\d[^"]*" (?:height|rx)=|(?:width|height|r)="-/);
};
const seven = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

const free: BoxChart[] = (['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'donut', 'combo', 'radar', 'funnel', 'heatmap'] as const).map((kind) => ({
  kind,
  title: 'Ventas',
  categories: [...hand.categories],
  series: [{ name: 'x', values: [4, 3, 2, 1] }, { name: 'y', values: [1, 2, 3, 4] }],
}));

describe('the new kinds', () => {
  for (const kind of ['combo', 'radar', 'funnel', 'heatmap'] as const) {
    it(`draws ${kind}`, async () => {
      const out = await renderChart(spec({ kind }));
      expect(out.width).toBeGreaterThanOrEqual(760);
      clean(out.svg);
    });
  }

  it('draws scatter with one shape per group and a legend', async () => {
    const points = [{ x: 9, y: 45990, group: 'pagado' }, { x: 10, y: 100, group: '<b>', size: 4, label: 'uno & dos' }];
    const out = await renderChart(ChartSpecSchema.parse({ type: 'chart', kind: 'scatter', points }));
    const shapes = [...out.svg.matchAll(/class="ch-mark [^"]*" d="([^"]*)"/g)].map((m) => (m[1] ?? '').split('L').length);
    expect(new Set(shapes).size).toBe(2);
    expect(out.legend).toContain('&lt;b&gt;');
    expect(out.svg).toContain('uno &amp; dos');
    expect(out.svg).toContain('data-path="points.1"');
    clean(out.svg);
  });

  it('combo adds up the bars in one running total', () => {
    expect(accumulated(spec({ kind: 'combo' }))).toEqual([5, 10, 15, 20]);
  });

  it('funnel writes the share of the first step and the loss', async () => {
    const out = await renderChart(spec({ kind: 'funnel', categories: ['Creados', 'Pagados'], series: [{ name: 'n', values: [12, 9] }] }));
    expect(out.svg).toContain('75 % del inicio');
    expect(out.svg).toContain('se pierden 3 (25 %)');
  });

  it('funnel of zeros stays finite', async () => {
    clean((await renderChart(spec({ kind: 'funnel', series: [{ name: 'n', values: [0, 0, 0, 0] }] }))).svg);
  });

  it('radar asks for 3 axes and draws at most 8, with a warning', async () => {
    const two = await renderChart(spec({ kind: 'radar', categories: ['a', 'b'] }));
    expect(two.svg).toContain('3 ejes');
    expect(two.warnings?.[0]).toMatch(/^chart-radar-axes/);
    const nine = await renderChart(spec({ kind: 'radar', categories: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] }));
    expect(nine.svg).not.toContain('data-path="categories.8"');
    expect(nine.warnings?.[0]).toMatch(/^chart-radar-axes/);
    expect((await renderChart(spec({ kind: 'radar' }))).svg).toContain('stroke-dasharray="7 4"');
  });

  it('heatmap takes a matrix with holes and negative values', async () => {
    const matrix = { x: ['0', '1'], y: ['api'], values: [[-5, null]] };
    const out = await renderChart(ChartSpecSchema.parse({ type: 'chart', kind: 'heatmap', matrix }));
    expect(out.svg).toContain('ch-heat-none');
    clean(out.svg);
    expect([heatLevel(0, 0, 10), heatLevel(10, 0, 10), heatLevel(3, 3, 3)]).toEqual([0, 6, 6]);
  });
});

describe('pie with format 3', () => {
  const values = [1, 9, 2, 8, 3, 7, 4];
  const pie = (format?: number) => spec({ kind: 'pie', format, categories: seven, series: [{ name: 'x', values }] });

  it('joins what is over 6 parts and keeps the paths of the file', async () => {
    expect(foldPie(pie(3)).spec.categories).toEqual(['b', 'c', 'd', 'e', 'f', 'g', 'Otros'].filter((c) => c !== 'c'));
    expect(foldPie(pie(3)).source).toEqual([1, 3, 4, 5, 6, undefined]);
    const out = await renderChart(pie(3));
    expect(out.svg).toContain('data-path="series.0.values.6"');
    expect(out.svg).not.toContain('data-path="series.0.values.0"');
    const shares = [...out.legend.matchAll(/\((\d+) %\)/g)].map((m) => Number(m[1]));
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('joins the rest with a category that already has its name', () => {
    const categories = ['Otros', ...seven.slice(1)];
    const { spec: drawn, source } = foldPie(spec({ kind: 'pie', format: 3, categories, series: [{ name: 'x', values: [90, 9, 2, 8, 3, 7, 4] }] }));
    expect(drawn.categories.filter((name) => name === 'Otros')).toHaveLength(1);
    expect(drawn.series[0]?.values.at(-1)).toBe(92);
    expect(source.at(-1)).toBeUndefined();
  });

  it('leaves a file without format 3 as it was', () => {
    expect(foldPie(pie()).spec.categories).toEqual(seven);
  });
});

describe('data', () => {
  const query = (kind: string, data: Record<string, unknown>) => ChartSpecSchema.parse({ type: 'chart', kind, format: 3, data: { from: 'pedidos', ...data } });

  it('becomes categories and series, points or a matrix', () => {
    expect(resolveChart(query('bar', { by: 'producto', sum: 'total' }), datasets).spec.categories).toEqual(['Zapatillas', 'Polera', 'Mochila']);
    expect(resolveChart(query('scatter', { x: 'hora', y: 'total' }), datasets).spec.points).toHaveLength(2);
    expect(resolveChart(query('heatmap', { x: 'hora', y: 'estado', color: 'total' }), datasets).spec.matrix?.x).toEqual(['9', '10']);
  });

  it('warns for an unknown dataset, also with a name of Object', () => {
    for (const from of ['nada', '__proto__', 'toString']) expect(resolveChart(query('bar', { from }), datasets).warnings).toContain('chart-unknown-dataset');
  });

  it('warns for a line over names, not over hours', () => {
    expect(resolveChart(query('line', { by: 'producto' }), datasets).warnings).toEqual(['chart-unordered-axis']);
    expect(resolveChart(query('line', { by: 'hora' }), datasets).warnings).toEqual([]);
    expect(resolveChart(spec({ kind: 'line' })).warnings).toEqual([]);
    expect(isOrderedAxis(['Ene', 'Feb'])).toBe(true);
    expect(isOrderedAxis(['Chile', 'Perú'])).toBe(false);
  });

  it('refuses written values beside data, and still asks for categories and series', () => {
    expect(ChartSpecSchema.safeParse({ ...hand, data: { from: 'pedidos' } }).success).toBe(false);
    expect(ChartSpecSchema.safeParse({ type: 'chart' }).error?.issues.map((i) => i.path[0])).toEqual(['categories', 'series']);
    expect(ChartSpecSchema.safeParse({ type: 'chart', categories: [], series: [] }).success).toBe(true);
    expect(isBlankChart(query('bar', { by: 'producto' }))).toBe(false);
  });
});

describe('a chart in a box', () => {
  for (const size of [{ width: 280, height: 180 }, { width: 420, height: 260 }, { width: 900, height: 500 }]) {
    it(`draws every kind at ${size.width}x${size.height}`, () => {
      for (const chart of free) {
        const out = drawChartAt(chart, size);
        expect(out).toMatchObject(size);
        expect(out.svg).toContain(`viewBox="0 0 ${size.width} ${size.height}"`);
        expect(out.svg).not.toContain('data-path');
        clean(out.svg);
        for (const [, x] of out.svg.matchAll(/<(?:text|rect)[^>]* x="(-?[\d.]+)"/g)) expect(Number(x), chart.kind).toBeLessThanOrEqual(size.width);
      }
    });
  }

  it('survives many categories and data', () => {
    const many = Array.from({ length: 60 }, (_, i) => `categoría ${i}`);
    for (const kind of ['bar', 'hbar', 'stacked', 'line', 'combo', 'funnel', 'heatmap'] as const) {
      clean(drawChartAt({ kind, categories: many, series: [{ name: 'x', values: many.map((_, i) => i) }] }, { width: 280, height: 180 }).svg);
    }
    clean(drawChartAt({ kind: 'scatter', data: { from: 'pedidos', x: 'hora', y: 'total', color: 'estado' } }, { width: 280, height: 180 }, datasets).svg);
    expect(drawChartAt({ kind: 'bar' }, { width: 280, height: 180 }).svg).toContain('No hay datos');
  });
});
