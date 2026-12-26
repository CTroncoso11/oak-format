import { describe, expect, it } from 'vitest';
import type { Dataset } from '../../model/data/types.js';
import { wordsIn } from '../../words.js';
import { drawTableShape } from '../table-shape.js';
import { drawMeter, meterMax, meterState } from './meter.js';
import { cellText, drawTable, tableView } from './table.js';

const ORDERS: Dataset = {
  columns: [{ name: 'id', type: 'number' }, { name: '__proto__', type: 'text' }, { name: 'total', type: 'number' }, { name: 'ok', type: 'bool' }, { name: 'extra', type: 'text' }],
  rows: Array.from({ length: 8 }, (_, i) => [20_001 + i, i === 7 ? '<script>"x"</script>' : `Producto ${'muy largo '.repeat(i)}`, i === 6 ? null : 45_990.5, i % 2 === 0, 'x']),
};
const textsOf = (svg: string): string[] => [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((found) => found[1] ?? '');

describe('a live table', () => {
  const view = tableView(ORDERS, { rows: 3 }, 260);

  it('has the last rows, the first columns and how many there are before', () => {
    const texts = textsOf(drawTable(view, { set: ORDERS }));
    expect(texts[0]).toBe('y 5 más');
    expect(texts.slice(1, 5)).toEqual(['id', expect.stringMatching(/^__/), 'total', 'ok']);
    expect(texts.filter((text) => /^200\d\d$/.test(text))).toEqual(['20006', '20007', '20008']);
    expect(texts).toContain('—');
    expect(texts).toContain('45.990,5');
  });

  it('keeps every column in its width, with what is cut ending in …', () => {
    expect(view.columns.reduce((sum, { width }) => sum + width, 0)).toBeCloseTo(260);
    const svg = drawTable(view, { set: ORDERS });
    expect(textsOf(svg).some((text) => text.startsWith('Producto') && text.endsWith('…'))).toBe(true);
    expect(svg).not.toContain('<script');
  });

  it('aligns the numbers at the right', () => {
    expect(drawTable(view, { set: ORDERS })).toMatch(/text-anchor="end"[^>]*>45\.990,5</);
  });

  it('fades what is not chosen and says what is chosen and hidden', () => {
    const svg = drawTable(view, { set: ORDERS, marked: [0, 6] });
    expect(textsOf(svg)[0]).toBe('y 5 más, 1 con marca');
    expect(svg.match(/<g opacity="0.32">/g)).toHaveLength(2);
  });

  it('writes the cells in the language of the diagram, and a key without thousands', () => {
    expect(wordsIn('en', () => [cellText(true), cellText(45_990.5), cellText(12_345, true), cellText(1234.5)])).toEqual(['yes', '45,990.5', '12345', '1234.5']);
    expect([cellText(false), cellText(1234.5), cellText(-1234567), cellText('a\n b'), cellText('')]).toEqual(['no', '1234,5', '−1.234.567', 'a b', '']);
  });

  it('is drawn without rows, without its dataset and without columns that exist', () => {
    expect(textsOf(drawTable(view, { set: { ...ORDERS, rows: [] } }))).toContain('Sin filas');
    expect(textsOf(drawTable(tableView(undefined, {}, 200), undefined))).toEqual(['Sin datos']);
    expect(textsOf(drawTable(tableView(ORDERS, { show: ['nada', 'constructor'] }, 200), { set: ORDERS }))).toEqual(['Sin datos']);
  });
});

describe('a free live table', () => {
  const box = { x: 10, y: 20, width: 300, height: 120 };
  const datasets = { orders: ORDERS };

  it('shows only the rows that fit in it', () => {
    const svg = drawTableShape({ kind: 'table', table: 'orders', tableRows: 20 }, box, datasets);
    expect(svg).toContain('data-slot="rows"');
    expect(textsOf(svg)).toContain('y 3 más');
  });

  it('leaves a table by hand as it is, also with a name that is not of a dataset', () => {
    const byHand = { kind: 'table', rows: [['a', 'b']] };
    expect(drawTableShape(byHand, box, datasets)).toBe(drawTableShape(byHand, box));
    expect(textsOf(drawTableShape({ kind: 'table', table: 'constructor' }, box, datasets))).toEqual(['Sin datos']);
  });
});

describe('a meter', () => {
  it('says the state of a value, also when low values are the bad ones', () => {
    const high = { warn: 70, crit: 85 };
    expect([10, 70, 85].map((v) => meterState(high, v))).toEqual(['ok', 'warn', 'crit']);
    const low = { warn: 99, crit: 95 };
    expect([99.9, 99, 95, 0].map((v) => meterState(low, v))).toEqual(['ok', 'warn', 'crit', 'crit']);
    expect([meterState({}, 5), meterState(high, undefined), meterState({ crit: 5 }, 5)]).toEqual([undefined, undefined, 'crit']);
  });

  it('has a scale that holds its limits', () => {
    expect(meterMax({ max: 7, crit: 100 })).toBe(7);
    expect(meterMax({ unit: '%', warn: 70, crit: 85 })).toBe(100);
    expect(meterMax({})).toBe(100);
    expect(meterMax({ warn: 300, crit: 800 })).toBeGreaterThanOrEqual(920);
  });

  it.each(['bar', 'dial', 'line', 'number'] as const)('writes the value, its unit and its state as a word in a %s', (meterAs) => {
    const look = { meter: 'cpu <1>', meterAs, warn: 70, crit: 85, unit: '%' };
    const texts = textsOf(drawMeter(look, 160, 90));
    expect(texts).toEqual(expect.arrayContaining(['90 %', 'Crítico']));
    expect(textsOf(wordsIn('en', () => drawMeter(look, 160, 72)))).toContain('Warning');
    expect(textsOf(drawMeter(look, 160, undefined))).toContain('—');
    expect(drawMeter(look, 40, -500)).not.toMatch(/NaN|Infinity|width="-/);
    expect(drawMeter(look, 160, 1e9)).not.toMatch(/NaN|Infinity/);
  });

  it('draws the history of a line, only its last values', () => {
    const svg = drawMeter({ meterAs: 'line' }, 160, 5, { history: Array.from({ length: 200 }, (_, i) => i) });
    expect(/<path d="M([^"V]*)" style="fill:none;stroke:var\(--blue\)/.exec(svg)?.[1]?.split('L')).toHaveLength(26);
  });
});
