import { afterEach, describe, expect, it } from 'vitest';
import { langFrom } from '../i18n/lang.js';
import type { JsonObject } from '../model/model.js';
import type { Dataset } from '../model/data/types.js';
import { ChartSpecSchema } from '../specs/chart.js';
import { between, chartContent, drawChartShape, planChart } from './chart-shape.js';
import { renderChart } from './chart.js';
import { resolveChart } from './chart-data.js';
import { CHART_KINDS } from '../model/parts/chart.js';
import { shapeSize } from '../size/shape.js';

const orders: Dataset = {
  columns: [
    { name: 'id', type: 'number' },
    { name: 'producto', type: 'text' },
    { name: 'estado', type: 'text' },
    { name: 'total', type: 'number' },
    { name: 'hora', type: 'number' },
  ],
  rows: [
    [1, 'Zapatillas', 'pagado', 100, 9],
    [2, 'Polera', 'creado', 40, 10],
    [3, '<b>"x"', 'creado', 20, 11],
  ],
};

const shape = (extra: JsonObject = {}): JsonObject => ({ id: 'v', kind: 'chart', chart: 'bar', x: 0, y: 0, text: 'Ventas', data: { from: 'pedidos', by: 'producto', sum: 'total' }, ...extra });
const diagram = (extra: JsonObject = {}): JsonObject => ({ format: 3, type: 'architecture', datasets: { pedidos: orders }, ...extra });
const moving = diagram({
  animate: { steps: [{ actions: [{ do: 'update', data: 'pedidos', key: 2, cells: { total: 900 } }] }] },
  taps: [{ on: 'a', actions: [{ do: 'insert', data: 'pedidos', row: [4, 'Jeans', 'creado', 5, 12] }] }],
});
const box = { x: 0, y: 0, width: 420, height: 280 };
const clean = (svg: string): void => {
  expect(svg).not.toMatch(/NaN|Infinity|undefined|(?:width|height|r)="-/);
};

describe('a chart beside a diagram', () => {
  it('has a default and a least size', () => {
    expect(shapeSize('chart', shape())).toEqual({ w: 420, h: 280 });
    expect(shapeSize('chart', shape({ width: 10, height: 10 }))).toEqual({ w: 220, h: 160 });
  });

  for (const kind of CHART_KINDS) {
    it(`draws ${kind} at both small sizes, without editor hooks`, () => {
      const data: JsonObject = kind === 'scatter' ? { from: 'pedidos', x: 'hora', y: 'total', color: 'estado' } : kind === 'heatmap' ? { from: 'pedidos', x: 'hora', y: 'producto', color: 'total' } : { from: 'pedidos', by: 'producto', sum: 'total', split: 'estado' };
      for (const size of [box, { ...box, width: 220, height: 160 }]) {
        const { svg } = drawChartShape(diagram(), shape({ chart: kind, data }), size);
        clean(svg);
        expect(svg).not.toMatch(/oak-node|data-path|data-box/);
        expect(svg).toContain('data-slot="chart"');
      }
    });
  }

  it('never throws on wrong or missing data, and says so', () => {
    const lost = drawChartShape(diagram(), shape({ data: { from: '__proto__', by: 'producto' } }), box);
    expect(lost.warnings[0]).toMatch(/^chart-unknown-dataset: .*\(v\)$/);
    expect(lost.svg).toContain('dataset');
    for (const wrong of [shape({ data: { from: 'pedidos', by: 'nada' } }), shape({ data: 4 }), shape({ chart: 'x', data: {} })]) clean(drawChartShape(diagram(), wrong, box).svg);
    expect(drawChartShape(diagram({ lang: 'en', datasets: {} }), shape(), box).svg).toContain('does not');
  });

  it('escapes what comes from the rows', () => {
    expect(drawChartShape(diagram(), shape(), box).svg).not.toContain('<b>');
  });

  it('warns about a line on an unordered axis', () => {
    expect(drawChartShape(diagram(), shape({ chart: 'line' }), box).warnings[0]).toContain('chart-unordered-axis');
    expect(drawChartShape(diagram(), shape({ chart: 'line', data: { from: 'pedidos', by: 'hora' } }), box).warnings).toEqual([]);
  });

  it('keeps the axes and the scale of the whole scene', () => {
    const plan = planChart(moving, shape());
    const start = plan.resolve(plan.set).spec;
    expect(plan.moves).toBe(true);
    expect(start.categories).toContain('Jeans');
    expect(start.hold?.y).toEqual([5, 900]);
    const later = plan.resolve({ ...orders, rows: orders.rows.slice(1) }).spec;
    expect(later.categories).toEqual(start.categories);
    expect(later.hold).toEqual(start.hold);
  });

  it('leaves out of a line what has no rows yet at its end', () => {
    const plan = planChart(moving, shape());
    const { categories, series } = plan.resolve(plan.set).spec;
    expect(categories.at(-1)).toBe('Jeans');
    expect(series[0]?.values).toHaveLength(categories.length - 1);
  });

  it('does not touch a chart whose rows never change', () => {
    const plan = planChart(diagram(), shape());
    expect(plan.moves).toBe(false);
    expect(plan.resolve(plan.set).spec.hold).toBeUndefined();
  });

  it('goes part of the way between two charts', () => {
    const plan = planChart(moving, shape());
    const a = plan.resolve(orders).spec;
    const b = plan.resolve({ ...orders, rows: [[2, 'Polera', 'creado', 900, 10]] }).spec;
    const half = between(a, b, 0.5);
    const at = half.categories.indexOf('Polera');
    expect(half.series[0]?.values[at]).toBe(470);
  });

  it.each(['funnel', 'bar', 'combo'])('%s moves a count of whole numbers little by little, and says no decimals', (kind) => {
    const box = { x: 0, y: 0, width: 420, height: 280 };
    const row = (id: number): Dataset['rows'][number] => [id, 'Jeans', 'creado', 5, 12];
    const counting = { data: { from: 'pedidos', by: 'estado' }, chart: kind };
    const plan = planChart(diagram({ animate: { steps: [{ actions: [{ do: 'insert', data: 'pedidos', row: row(4) }] }] } }), shape(counting));
    const [a, b] = [plan.resolve(orders), plan.resolve({ ...orders, rows: [...orders.rows, row(4)] })];
    const svgs = [0, 0.3, 0.6, 1].map((share) => chartContent(plan.shape, { ...b, spec: between(a.spec, b.spec, share) }, box));
    expect(new Set(svgs).size).toBe(4);
    for (const svg of svgs) for (const [, said = ''] of svg.matchAll(/class="ch-val[^>]*>([^<]*)</g)) expect(said).toMatch(/^\d+$/);
  });
});

describe('a funnel that names its stages', () => {
  const spec = ChartSpecSchema.parse({ type: 'chart', format: 3, kind: 'funnel', data: { from: 'pedidos', by: 'estado', steps: ['creado', 'pagado', 'enviado'] } });

  it('has one stage per value, in that order, with 0 for one without rows', () => {
    const { spec: made } = resolveChart(spec, { pedidos: orders });
    expect(made.categories).toEqual(['creado', 'pagado', 'enviado']);
    expect(made.series[0]?.values).toEqual([2, 1, 0]);
  });

  it('is blank without rows', () => {
    expect(resolveChart(spec, { pedidos: { ...orders, rows: [] } }).spec.categories).toEqual([]);
  });
});

describe('the language of the notices', () => {
  afterEach(() => langFrom(() => 'es'));

  it('is the one of the interface, and what is drawn keeps the one of the diagram', async () => {
    const line = shape({ chart: 'line' });
    const lost = shape({ data: { from: 'nada', by: 'hora' } });
    const own = ChartSpecSchema.parse({ type: 'chart', kind: 'radar', categories: ['a', 'b'], series: [{ name: 's', values: [1, 2] }] });
    const said = async (): Promise<(string | undefined)[]> => [drawChartShape(diagram(), line, box).warnings[0], (await renderChart(own)).warnings?.[0]];
    const spanish = await said();
    const drawn = drawChartShape(diagram(), lost, box).svg;

    langFrom(() => 'en');
    expect(await said()).toEqual([expect.stringContaining('need an ordered axis'), expect.stringMatching(/^chart-radar-axes: /)]);
    expect(await said()).not.toEqual(spanish);
    expect(drawChartShape(diagram(), lost, box).svg).toBe(drawn);

    langFrom(() => 'es');
    expect(drawChartShape({ ...diagram(), lang: 'en' }, line, box).warnings).toEqual([spanish[0]]);
  });
});
