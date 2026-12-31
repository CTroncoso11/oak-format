import { describe, expect, it } from 'vitest';
import { Check } from '../check.js';
import { readColor, type Rgba } from '../color.js';
import { regionOfBox } from '../../geometry.js';
import type { LabelItem, NodeItem, PaintItem, RouteItem, Snapshot, TextRun } from '../types.js';
import { COLOR_RULES, checkThemes, readingsOf, tonesOf } from './color-rules.js';

const color = (hex: string): Rgba => readColor(hex) as Rgba;
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

function label(name: string, hex: string, rest: Partial<TextRun> = {}, owner = 'node:a'): LabelItem {
  const at = box(10, 10, 60, 10);
  const run: TextRun = { id: `text:${name}`, text: name, start: { x: 10, y: 20 }, end: { x: 70, y: 20 }, ink: regionOfBox(at), box: at, size: 14, shown: 14, thinnest: 14, weight: 400, family: 'Lato', color: color(hex), opacity: 1, z: 5, confidence: 'estimated', ...rest };
  return { id: `label:${name}`, role: 'node', owner, runs: [run], box: at, z: 5, isPinned: false };
}
const paint = (id: string, fill: PaintItem['fill'], rest: Partial<PaintItem> = {}): PaintItem => ({ id: `paint:${id}`, box: box(0, 0, 100, 40), z: 2, classes: new Set(), region: regionOfBox(box(0, 0, 100, 40)), strokeWidth: 0, isDashed: false, line: [], ...(fill ? { fill } : {}), ...rest });
const route = (index: number, hex: string, rest: Partial<RouteItem> = {}): RouteItem => ({ id: `edge:${index}`, index, from: `a${index}`, to: `b${index}`, contract: 'ortho', isManual: false, corners: [], cuts: new Map(), subpaths: [{ points: [{ x: 0, y: 100 + index * 20 }, { x: 200, y: 100 + index * 20 }], closed: false }], width: 1.5, color: color(hex), isDashed: false, markers: [], box: box(0, 99 + index * 20, 200, 2), z: 3, ...rest });
const node = (rest: Partial<NodeItem> = {}): NodeItem => ({ id: 'node:a', name: 'a', kind: 'node', body: regionOfBox(box(0, 0, 100, 40)), box: box(0, 0, 100, 40), z: 1, opacity: 1, border: 1, ...rest });

const snapshot = (items: Partial<Snapshot>): Snapshot => ({ context: { theme: 'light', scale: 1, timeMs: 0 }, type: 'flow', canvas: box(0, 0, 500, 500), nodes: [], routes: [], labels: [], paints: [], broken: [], reserves: [], background: color('#fff'), isTransparent: false, unread: [], confidence: 'estimated', ...items });
function check(id: string, items: Partial<Snapshot>): Check {
  const out = new Check(snapshot(items), 'standard');
  const rule = COLOR_RULES.find((r) => r.id === id);
  if (!rule) throw new Error(id);
  out.run(rule.id, rule.run);
  return out;
}

describe('C01, the letters and what is behind them', () => {
  it('finds #777777 on white, and does not round it up', () => {
    const [finding] = check('C01', { labels: [label('A', '#777777')] }).findings;
    expect(finding).toMatchObject({ severity: 'critical', blocking: true, measurement: { threshold: 4.5, color: '#777777', ground: '#ffffff' } });
    expect(finding?.measurement.value).toBeCloseTo(4.4781, 3);
    expect(finding?.message).toContain('4.47');
    expect(finding?.suggestions[0]?.candidate).toMatch(/^#7[0-6]/);
  });
  it('is happy with #767676', () => expect(check('C01', { labels: [label('A', '#767676')] }).counts.C01).toMatchObject({ pass: 1, fail: 0 }));
  it.each([[23.9, 400, 1], [24, 400, 0], [18.6, 700, 1], [18.7, 700, 0], [18.7, 600, 1]])('at %d px and weight %d gives %d findings', (shown, weight, count) => expect(check('C01', { labels: [label('A', '#777777', { shown, weight })] }).findings).toHaveLength(count));
  it('does not take a big letter of a small drawing for a big one', () => expect(check('C01', { labels: [label('A', '#777777', { size: 40, shown: 12 })] }).findings).toHaveLength(1));
  it('looks at the fill below and not at the page, nor at what is above', () => {
    expect(check('C01', { labels: [label('A', '#ffffff')], paints: [paint('0', color('#1e1a16')), paint('1', color('#ffffff'), { z: 9 })] }).findings).toEqual([]);
    expect(check('C01', { labels: [label('A', '#1e1a16')], paints: [paint('0', color('#1e1a16'))] }).findings[0]?.measurement.value).toBeCloseTo(1);
  });
  it('stands on its halo', () => expect(check('C01', { labels: [label('A', '#000000', { halo: { color: color('#fff'), width: 3 } })], paints: [paint('0', color('#111'))] }).findings).toEqual([]));
  it('finds a text that is half on a dark box', () => expect(check('C01', { labels: [label('A', '#1e1a16')], paints: [paint('0', color('#1e1a16'), { region: regionOfBox(box(40, 0, 60, 40)), box: box(40, 0, 60, 40) })] }).findings).toHaveLength(1));
  it('tells once a colour that fails in many texts', () => {
    const { findings, counts } = check('C01', { labels: [label('A', '#aaaaaa'), label('B', '#aaaaaa')] });
    expect(findings).toHaveLength(1);
    expect(findings[0]?.measurement.affected).toBe(2);
    expect(counts.C01?.fail).toBe(2);
  });
  it('is not critical for what was faded on purpose, and leaves a ghost', () => {
    const faded = (opacity: number) => check('C01', { nodes: [node({ opacity })], labels: [label('A', '#000000', { opacity, color: { ...color('#000'), a: opacity } })], paints: [paint('0', { ...color('#fff'), a: opacity }, { owner: 'node:a' })] });
    expect(faded(0.45).findings[0]).toMatchObject({ severity: 'medium', blocking: false });
    expect(faded(0.2).counts.C01?.na).toBe(1);
  });
  it('knows, does not know, or half knows a gradient', () => {
    const on = (...gradient: string[]) => check('C01', { labels: [label('A', '#ffffff')], paints: [paint('0', { gradient: gradient.map(color) })] });
    expect(on('#111111', '#222222').counts.C01?.pass).toBe(1);
    expect(on('#eeeeee', '#ffffff').findings).toHaveLength(1);
    expect(on('#000000', '#ffffff').counts.C01?.unknown).toBe(1);
  });
  it('sees a grey between two ends that are right', () => expect(check('C01', { labels: [label('A', '#757575', { shown: 24 })], paints: [paint('0', { gradient: [color('#000'), color('#fff')] })] }).counts.C01?.unknown).toBe(1));
  it('does not know what is on a picture or a pattern', () => expect(check('C01', { labels: [label('A', '#ffffff')], paints: [paint('0', undefined, { isUnread: true })] }).counts.C01?.unknown).toBe(1));
});

describe('C02, the lines and the shapes that say something', () => {
  it('finds #aaaaaa on white', () => {
    const [finding] = check('C02', { routes: [route(0, '#aaaaaa')] }).findings;
    expect(finding?.severity).toBe('high');
    expect(finding?.measurement.value).toBeCloseTo(2.32, 2);
  });
  it.each([['#888888', 0], ['#949494', 0], ['#959595', 1]])('%s gives %d findings', (hex, count) => expect(check('C02', { routes: [route(0, hex)] }).findings).toHaveLength(count));
  it.each([[0.74, 1], [0.75, 0], [0.76, 0]])('a line of %d px gives %d findings', (width, count) => expect(check('C02', { routes: [route(0, '#000000', { width })] }).findings).toHaveLength(count));
  it('asks for it from a shape without a name, and not from the border of a box with one', () => {
    const weak = [paint('0', color('#eeeeee'), { owner: 'node:a' })];
    expect(check('C02', { nodes: [node()], paints: weak }).findings).toHaveLength(1);
    expect(check('C02', { nodes: [node()], paints: weak, labels: [label('A', '#000000')] }).counts.C02?.na).toBe(1);
  });
});

describe('C03, kinds of lines that only the colour tells apart', () => {
  const lines = (rest: (i: number) => Partial<RouteItem> = () => ({})) => ['#3e8a2c', '#3e8a2c', '#d0440f', '#d0440f'].map((hex, i) => route(i, hex, rest(i)));

  it('finds good and bad lines with the same look', () => expect(check('C03', { routes: lines() }).findings).toMatchObject([{ severity: 'high', measurement: { affected: 4 } }]));
  it('is happy with another dash, a text or a legend', () => {
    expect(check('C03', { routes: lines((i) => ({ isDashed: i > 1 })) }).findings).toEqual([]);
    const said = [0, 2].map((i): LabelItem => ({ ...label(i === 0 ? 'OK' : 'Error', '#000000', {}, `edge:${i}`), role: 'edge' }));
    expect(check('C03', { routes: lines(), labels: said }).findings).toEqual([]);
    expect(check('C03', { routes: lines(), legend: { id: 'legend', box: box(0, 0, 1, 1), z: 9, region: [], required: true } }).findings).toEqual([]);
  });
  it('leaves one line that stands out, and grey lines', () => {
    expect(check('C03', { routes: [...['#655f59', '#655f59', '#655f59'].map((hex, i) => route(i, hex)), route(3, '#d0440f')] }).findings).toEqual([]);
    expect(check('C03', { routes: ['#655f59', '#655f59', '#d0440f', '#d0440f'].map((hex, i) => route(i, hex)) }).findings).toEqual([]);
  });
});

describe('C04, one theme and the other one', () => {
  const both = (dark: string) => [snapshot({ labels: [label('A', '#222222')] }), snapshot({ context: { theme: 'dark', scale: 1, timeMs: 0 }, background: color('#111111'), labels: [label('A', dark)] })];

  it('tells once, with its two measures, a text that does not change with the page', () => {
    const causes = new Set<string>();
    const { findings } = checkThemes(both('#222222'), 'standard', { causes });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ id: 'C04', severity: 'critical', context: { theme: 'dark' }, measurement: { theme: 'dark', other: 'light' } });
    expect(findings[0]?.measurement.value).toBeCloseTo(1.19, 2);
    expect(findings[0]?.measurement.otherValue).toBeCloseTo(15.91, 2);
    const child = new Check(both('#222222')[1] as Snapshot, 'standard');
    child.run('C01', (c) => COLOR_RULES.find((r) => r.id === 'C01')?.run(c));
    expect([...causes]).toEqual(child.findings.map((f) => f.key));
  });
  it('is happy when the text changes', () => expect(checkThemes(both('#ffffff'), 'standard').findings).toEqual([]));
  it('leaves to C01 what fails in both, and has nothing to say of one theme', () => {
    const [light] = both('#222222');
    const all = [snapshot({ labels: [label('A', '#ffffff')] }), snapshot({ context: { theme: 'dark', scale: 1, timeMs: 0 }, background: color('#111111'), labels: [label('A', '#111111')] })];
    expect(checkThemes(all, 'standard').findings).toEqual([]);
    expect(checkThemes([light as Snapshot], 'standard').counts.C04?.na).toBe(1);
  });
  it('finds what is not there in a theme', () => expect(checkThemes([snapshot({ labels: [label('A', '#222222')] }), snapshot({ context: { theme: 'dark', scale: 1, timeMs: 0 } })], 'standard').findings).toMatchObject([{ severity: 'high', measurement: { theme: 'dark' } }]));
});

describe('what is kept of a snapshot', () => {
  const items = (hex: string): Partial<Snapshot> => ({ labels: [label('A', hex)], routes: [route(0, hex)] });

  it('is read once, and nobody can change it', () => {
    const own = snapshot(items('#777777'));
    expect(readingsOf(own)).toBe(readingsOf(own, {}));
    expect(tonesOf(own)).toBe(tonesOf(own, {}));
    expect(Object.isFrozen(readingsOf(own)) && Object.isFrozen(tonesOf(own))).toBe(true);
  });
  it('is not of another snapshot, nor of the other way to look for what is near', () => {
    const [dark, light] = [snapshot(items('#111111')), snapshot(items('#eeeeee'))];
    expect(readingsOf(dark).map((r) => r.status)).toEqual(['pass']);
    expect(readingsOf(light).map((r) => r.status)).toEqual(['fail']);
    expect(tonesOf(dark)[0]?.color).toBe('#111111');
    expect(tonesOf(light)[0]?.color).toBe('#eeeeee');
    expect(readingsOf(dark, { exhaustive: true })).not.toBe(readingsOf(dark));
    expect(readingsOf(dark, { exhaustive: true })).toEqual(readingsOf(dark));
  });
});

describe('C05, colours that are almost the same', () => {
  const lines = (odd: string) => [...Array.from({ length: 4 }, (_, i) => route(i, '#2266aa')), route(4, odd)];

  it('finds a colour written a little different, as advice', () => expect(check('C05', { routes: lines('#2367ab') }).findings).toMatchObject([{ severity: 'medium', blocking: false, measurement: { usual: '#2266aa', uses: 4 } }]));
  it('leaves the same colour and one that is clearly another', () => {
    expect(check('C05', { routes: lines('#2266aa') }).findings).toEqual([]);
    expect(check('C05', { routes: lines('#aa2266') }).findings).toEqual([]);
  });
  it('counts colours and families', () => expect(check('C05', { routes: lines('#2367ab') }).metrics).toEqual({ colors: 2, colorFamilies: 1, singleColors: 1 }));
});
