import { afterEach, describe, expect, it } from 'vitest';
import { analyze } from '../analysis/analyze.js';
import { langFrom } from '../i18n/lang.js';
import { DRAWN_MARKS_MAX, LINE_VALUES_PER_MARK, WIREFRAME_HEIGHT_MAX } from '../model/limits.js';
import { checkDiagram, readDiagram, readPages } from '../read-diagram.js';
import { isTooBig } from './drawing-size.js';

const list = <T>(length: number, make: (i: number) => T): T[] => Array.from({ length }, (_, i) => make(i));
const chart = (kind: string, categories: number, series: number): Record<string, unknown> => ({
  type: 'chart',
  kind,
  categories: list(categories, (i) => `C${i}`),
  series: list(series, (s) => ({ name: `S${s}`, values: list(categories, (i) => i % 9) })),
});
const day = (n: number): string => new Date(Date.UTC(1000, 0, 1) + n * 86_400_000).toISOString().slice(0, 10);
const plan = (days: number, owners: number, more: object): Record<string, unknown> => ({
  type: 'gantt',
  sections: [{ title: 'S', tasks: list(owners, (i) => ({ id: `t${i}`, name: `T${i}`, owner: `O${i}`, start: day(0), end: day(days) })) }],
  ...more,
});
const screen = (...elements: object[]): Record<string, unknown> => ({ type: 'wireframe', screens: [{ elements }] });
const sizesOf = (raw: unknown): { path: (string | number)[]; message: string }[] => readDiagram(raw).notices.filter(({ isSize }) => isSize);

afterEach(() => langFrom(() => 'es'));

describe('the size of a drawing', () => {
  it.each([
    ['bars at the limit', chart('bar', 200, DRAWN_MARKS_MAX / 200)],
    ['lines without dots', chart('line', 500, (DRAWN_MARKS_MAX * LINE_VALUES_PER_MARK) / 500)],
    ['a radar, which draws eight axes', chart('radar', 1000, 100)],
    ['a funnel, which draws one series', chart('funnel', 100, 1000)],
    ['ten years by days with the load of fifty people', plan(3650, 50, { scale: 'day', workload: true })],
    ['five years by weeks with the load of a hundred people', plan(1825, 100, { scale: 'week', workload: true })],
    ['a century by days', plan(36_500, 3, { scale: 'day' })],
    ['a long wireframe', screen({ kind: 'card', height: WIREFRAME_HEIGHT_MAX })],
    ['tall elements side by side', screen({ kind: 'row', children: list(3, () => ({ kind: 'card', height: WIREFRAME_HEIGHT_MAX - 1 })) })],
  ])('says nothing of %s', (_name, raw) => {
    expect(sizesOf(raw)).toEqual([]);
  });

  it.each([
    ['bars', chart('bar', 500, 500), 'series', '250.000'],
    ['a heatmap', { type: 'chart', format: 3, kind: 'heatmap', matrix: { x: list(500, String), y: list(500, String), values: list(500, () => [1]) } }, 'matrix', '250.000'],
    ['points', { type: 'chart', format: 3, kind: 'scatter', points: list(DRAWN_MARKS_MAX + 1, (i) => ({ x: i, y: i })) }, 'points', '40.001'],
    ['a plan of millennia', plan(1_500_000, 1, { scale: 'day' }), 'sections', '49.342'],
    ['the load of many people', plan(255_500, 50, { scale: 'week', workload: true }), 'workload', '1.825.007'],
    ['a wireframe', screen({ kind: 'button' }, { kind: 'card', height: 1e9 }), 'screens.0.elements.1.height', '1.000.000.000'],
    ['many tall elements', screen({ kind: 'column', children: list(3, (i) => ({ kind: 'card', height: 20_000 + i })) }), 'screens.0.elements.0.children.2.height', '60.003'],
  ])('tells that %s is too big, and does not refuse it', (_name, raw, place, amount) => {
    const { spec, notices } = readDiagram(raw);
    expect(spec.type).toBe(Reflect.get(raw, 'type'));
    expect(isTooBig(notices)).toBe(true);
    const [found, ...more] = sizesOf(raw);
    expect(more).toEqual([]);
    expect(found?.path.join('.')).toBe(place);
    expect(found?.message).toContain(amount);
    expect(() => checkDiagram(raw)).not.toThrow();
  });

  it('counts what a query makes of its table', () => {
    const rows = list(500, (i) => [i, `a${i}`, `b${i}`, 1]);
    const columns = [{ name: 'id', type: 'number' }, { name: 'a', type: 'text' }, { name: 'b', type: 'text' }, { name: 'n', type: 'number' }];
    const query = (more: object): object => ({ type: 'chart', format: 3, kind: 'bar', datasets: { sales: { columns, rows } }, data: { from: 'sales', by: 'a', split: 'b', sum: 'n', ...more } });
    expect(sizesOf(query({})).map(({ path, message }) => [path, message.includes('250.000')])).toEqual([[['data'], true]]);
    expect(sizesOf(query({ top: 5 }))).toEqual([]);
  });

  it('gives the place in a file with pages, in the language of the person', () => {
    langFrom(() => 'en');
    const { notices } = readPages({ type: 'pages', pages: [{ id: 'a', name: 'A', diagram: chart('bar', 2, 2) }, { id: 'b', name: 'B', diagram: chart('bar', 300, 300) }] });
    expect(notices).toEqual([{ path: ['pages', 1, 'diagram', 'series'], message: 'This chart draws 90,000 values, and over 40,000 it gets very slow. Show fewer categories or fewer series.', isHint: true, isSize: true }]);
  });

  it('is a notice on its line for the editor, and leaves the drawing whole', () => {
    const { problems, drawable } = analyze('wireframe\n  screen "A"\n    card [height: 90000]\n', 'oak');
    expect(problems.map(({ line, isNotice, fixes }) => [line, isNotice, fixes])).toEqual([[3, true, []]]);
    expect(drawable).toBeDefined();
  });
});
