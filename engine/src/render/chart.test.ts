import { describe, expect, it } from 'vitest';
import { ChartSpecSchema, type ChartKind } from '../types.js';
import { LabelPlacer, formatNumber, niceDomain, valueFormatter, withUnit } from './chart-common.js';
import { renderChart } from './chart.js';

const KINDS: ChartKind[] = ['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'donut'];

const base = {
  type: 'chart',
  title: 'Ventas por país',
  unit: '%',
  categories: ['Chile', 'Perú', 'Colombia', 'Argentina'],
  series: [
    { name: '2025', values: [42.5, 30, 18, 9.5] },
    { name: '2026', values: [45, 28.25, 17, 9.75], status: 'prop' },
  ],
} as const;

const spec = (extra: Record<string, unknown> = {}) => ChartSpecSchema.parse({ ...base, ...extra });

describe('números es-CL', () => {
  it('agrupa miles con punto y usa coma decimal', () => {
    expect(formatNumber(1234.5, 1)).toBe('1.234,5');
    expect(formatNumber(1234567, 0)).toBe('1.234.567');
    expect(formatNumber(-1234, 0)).toBe('−1.234');
    expect(formatNumber(0.5, 1)).toBe('0,5');
    expect(formatNumber(-0.01, 0)).toBe('0');
  });

  it('pone la unidad como sufijo o prefijo monetario', () => {
    expect(withUnit('12,5', '%')).toBe('12,5 %');
    expect(withUnit('1.234', 'ms')).toBe('1.234 ms');
    expect(withUnit('1.234', '$')).toBe('$1.234');
    expect(withUnit('−5', 'US$')).toBe('−US$5');
    expect(withUnit('7', undefined)).toBe('7');
  });

  it('usa decimales por valor cuando las cifras son grandes', () => {
    const fmt = valueFormatter([{ name: 'a', values: [1250.5, 980, 640.25] }]);
    expect([fmt(1250.5), fmt(980), fmt(640.25)]).toEqual(['1.250,5', '980', '640,3']);
    const small = valueFormatter([{ name: 'a', values: [3, 2.75] }]);
    expect([small(3), small(2.75)]).toEqual(['3,00', '2,75']);
  });
});

describe('eje con números redondos', () => {
  it('redondea el dominio a pasos 1-2-2,5-5', () => {
    expect(niceDomain(0, 1380, {})).toMatchObject({ min: 0, max: 1500, ticks: [0, 500, 1000, 1500] });
    expect(niceDomain(-1.5, 6.1, {})).toMatchObject({ min: -2, max: 8, ticks: [-2, 0, 2, 4, 6, 8] });
  });

  it('respeta yMin / yMax', () => {
    const d = niceDomain(0, 1380, { min: 200, max: 2000 });
    expect(d.min).toBe(200);
    expect(d.max).toBe(2000);
    expect(d.ticks[0]).toBeGreaterThanOrEqual(200);
    expect(d.ticks[d.ticks.length - 1]).toBeLessThanOrEqual(2000);
  });

  it('no falla con un dominio plano', () => {
    expect(niceDomain(5, 5, {}).max).toBeGreaterThan(niceDomain(5, 5, {}).min);
    expect(niceDomain(0, 0, {})).toMatchObject({ min: 0, max: 1 });
  });
});

describe('renderChart', () => {
  it.each(KINDS)('dibuja el tipo %s sin valores inválidos', async (kind) => {
    const out = await renderChart(spec({ kind }));
    expect(out.svg).toContain('data-oak="chart"');
    expect(out.svg).not.toMatch(/NaN|Infinity|undefined/);
    expect(out.width).toBeGreaterThan(300);
    expect(out.height).toBeGreaterThan(200);
  });

  it('muestra leyenda solo con más de una serie', async () => {
    const two = await renderChart(spec({ kind: 'bar' }));
    expect(two.legend).toContain('2025');
    expect(two.legend).toContain('2026');
    const one = await renderChart(spec({ kind: 'bar', series: [base.series[0]] }));
    expect(one.legend).toBe('');
    const off = await renderChart(spec({ kind: 'bar', legend: false }));
    expect(off.legend).toBe('');
  });

  it('marca series en propuesta y riesgo con sus clases', async () => {
    const out = await renderChart(spec({ kind: 'line', series: [{ name: 'Meta', values: [1, 2, 3, 4], status: 'prop' }, { name: 'Real', values: [1, 1, 2, 2], status: 'risk' }] }));
    expect(out.svg).toContain('ch-line ch-prop');
    expect(out.svg).toContain('ch-line ch-risk');
  });

  it('maneja valores negativos en barras', async () => {
    const out = await renderChart(spec({ kind: 'bar', unit: undefined, series: [{ name: 'Margen', values: [12, -5, 8, -1.5] }] }));
    expect(out.svg).toContain('>−5<');
    expect(out.svg).not.toMatch(/height="-/);
  });

  it('pie: leyenda de categorías con porcentaje', async () => {
    const out = await renderChart(spec({ kind: 'pie', unit: undefined, series: [{ name: 'Ventas', values: [50, 25, 15, 10] }] }));
    expect(out.legend).toContain('Chile · 50 (50 %)');
    expect(out.legend).toContain('Argentina · 10 (10 %)');
  });

  it('donut: total al centro', async () => {
    const out = await renderChart(spec({ kind: 'donut', unit: undefined, series: [{ name: 'Incidentes', values: [3, 12, 41, 87] }] }));
    expect(out.svg).toContain('>143<');
    expect(out.svg).toContain('>Total<');
  });

  it('respeta aspect', async () => {
    const out = await renderChart(spec({ kind: 'bar', aspect: 2 }));
    expect(out.height).toBe(Math.round(out.width / 2));
  });

  it('inclina las categorías cuando no caben', async () => {
    const categories = Array.from({ length: 14 }, (_, i) => `Tienda número ${i + 1} de la región`);
    const out = await renderChart(spec({ kind: 'bar', categories, series: [{ name: 'Ventas', values: categories.map((_, i) => i * 10) }] }));
    expect(out.svg).toContain('rotate(-35');
  });

  it('agrupa barras, puntos, porciones, series y categorías por su ruta JSON', async () => {
    const hook = (path: string): RegExp => new RegExp(`<g class="(?:ch-series )?oak-node" (?:data-series="\\d+" )?data-path="${path.replace(/\./g, '\\.')}" data-x="[\\d.-]+" data-y="[\\d.-]+" data-w="[\\d.]+" data-h="[\\d.]+">`);
    const bar = (await renderChart(spec({ kind: 'bar' }))).svg;
    expect(bar).toMatch(hook('series.1.values.3'));
    expect(bar).toMatch(hook('series.0'));
    expect(bar).toMatch(hook('categories.2'));
    expect(bar).toMatch(/<g class="oak-node" data-path="series\.0\.values\.0"[^>]*><rect class="ch-bar /);
    const line = (await renderChart(spec({ kind: 'line' }))).svg;
    expect(line).toMatch(/<g class="ch-series oak-node" data-series="1" data-path="series\.1"[^>]*><path class="ch-line /);
    expect(line).toMatch(/<g class="oak-node" data-path="series\.0\.values\.2"[^>]*><circle class="ch-dot /);
    expect(line).toMatch(hook('categories.0'));
    const pie = (await renderChart(spec({ kind: 'pie', series: [{ name: 'Ventas', values: [50, 25, 15, 10] }] }))).svg;
    expect(pie).toMatch(/<g class="oak-node" data-path="series\.0\.values\.1"[^>]*><path class="ch-slice /);
    expect(pie).toMatch(hook('series.0'));
    expect(pie).toMatch(hook('categories.0'));
  });
});

describe('numbers at the limits', () => {
  const chart = (kind: ChartKind, values: number[], extra: Record<string, unknown> = {}): Promise<string> =>
    renderChart(ChartSpecSchema.parse({ type: 'chart', kind, categories: values.length > 0 ? values.map((_, i) => `c${i}`) : ['c0'], series: [{ name: 's', values }], ...extra })).then(({ svg }) => svg);

  it.each([[1.3e18, 1.3e18 + 256], [1e20, 1e20 + 20_000], [1, 1 + 2e-16], [5e-324, 1e-320], [-1.7e308, 1.7e308]])('ends the axis from %d to %d, with ticks that go up', (lo, hi) => {
    const { ticks, min, max } = niceDomain(lo, hi, {});
    expect(max).toBeGreaterThan(min);
    expect(Number.isFinite(max - min)).toBe(true);
    expect(ticks.length).toBeLessThanOrEqual(50);
    expect(ticks).toEqual([...new Set(ticks)].sort((a, b) => a - b));
  });

  it('keeps the usual axes as they were', () => {
    expect(niceDomain(0, 45, {})).toEqual({ min: 0, max: 50, ticks: [0, 10, 20, 30, 40, 50], decimals: 0 });
    expect(niceDomain(0, 0.012, {})).toEqual({ min: 0, max: 0.0125, ticks: [0, 0.0025, 0.005, 0.0075, 0.01, 0.0125], decimals: 4 });
  });

  it('gives a small step all of its decimals', () => {
    expect(niceDomain(0, 1e-7, {})).toMatchObject({ max: 1e-7, decimals: 8, ticks: [0, 2e-8, 4e-8, 6e-8, 8e-8, 1e-7] });
  });

  it.each<[ChartKind, number[]]>([
    ...KINDS.flatMap((kind): [ChartKind, number[]][] => [[kind, []], [kind, [1e-7, 1e-9]], [kind, [1.0000001, 1.0000002]], [kind, [1.7e308, -1.7e308]], [kind, [1.7e308, 1.7e308]], [kind, [4e24, 5e24]]]),
    ['radar', [1.7e308, 1e308, 3]],
    ['radar', [1e-7, 1e-9, 0]],
  ])('draws a %s of %j without NaN', async (kind, values) => {
    expect(await chart(kind, values)).not.toMatch(/NaN|Infinity|undefined/);
  });

  it('writes a number of more than 21 figures with its power of ten', () => {
    expect(formatNumber(4.999999999999999e24, 0)).toBe('5e24');
    expect(formatNumber(-1.25e300, 1)).toBe('−1,25e300');
    expect(formatNumber(Number.MAX_VALUE, 0)).toBe('1,79769313486232e308');
    expect(formatNumber(999_999_999_999, 0)).toBe('999.999.999.999');
  });

  it.each<ChartKind>(['bar', 'hbar', 'stacked', 'line', 'area', 'radar', 'combo', 'heatmap', 'funnel'])('draws a %s with more values than the stack holds', async (kind) => {
    const values = Array.from({ length: 400 }, (_, i) => i % 7);
    const series = Array.from({ length: 400 }, (_, i) => ({ name: `s${i}`, values }));
    const spec = { ...ChartSpecSchema.parse({ type: 'chart', kind: 'bar', categories: ['a'], series: [{ name: 's', values: [1] }] }), kind, categories: values.map((_, i) => `c${i}`), series, showValues: false };
    expect((await renderChart(spec)).svg.length).toBeGreaterThan(1000);
  });
});

describe('LabelPlacer', () => {
  it('takes the same places as looking at all the labels', () => {
    let seed = 7;
    const random = (): number => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
    const placer = new LabelPlacer();
    const placed: { x: number; y: number; width: number; height: number }[] = [];
    for (let i = 0; i < 3000; i++) {
      const isWide = random() < 0.01;
      const b = { x: random() * 1500 - 200, y: random() * 1500 - 200, width: isWide ? 6000 : random() * 90, height: isWide ? 90 : random() * 20 };
      const isFree = !placed.some((p) => b.x < p.x + p.width && p.x < b.x + b.width && b.y < p.y + p.height && p.y < b.y + b.height);
      expect(placer.tryPlace(b)).toBe(isFree);
      if (isFree) placed.push(b);
    }
    expect(placed.length).toBeGreaterThan(200);
  });
});
