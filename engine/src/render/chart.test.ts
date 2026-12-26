import { describe, expect, it } from 'vitest';
import { ChartSpecSchema, type ChartKind } from '../types.js';
import { formatNumber, niceDomain, valueFormatter, withUnit } from './chart-common.js';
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
