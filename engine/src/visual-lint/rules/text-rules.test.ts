import { describe, expect, it } from 'vitest';
import { Check } from '../check.js';
import { regionOfBox } from '../../geometry.js';
import type { LabelItem, NodeItem, PaintItem, Snapshot, TextRun } from '../types.js';
import { TEXT_RULES, lossOf } from './text-rules.js';

const WHITE = { r: 1, g: 1, b: 1, a: 1 };
const BLACK = { r: 0, g: 0, b: 0, a: 1 };

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

function run(text: string, { size = 12, scale = 1, ink = box(10, 10, 40, 8), ...rest }: Partial<Omit<TextRun, 'ink'>> & { scale?: number; ink?: ReturnType<typeof box> } = {}): TextRun {
  return { id: `text:${text}`, text, start: { x: ink.x, y: ink.y + ink.height }, end: { x: ink.x + ink.width, y: ink.y + ink.height }, ink: regionOfBox(ink), box: ink, size, shown: size * scale, thinnest: size * scale, weight: 400, family: 'Lato', color: BLACK, opacity: 1, z: 5, confidence: 'measured', ...rest };
}
const node = (name: string, at = box(0, 0, 100, 40), rest: Partial<NodeItem> = {}): NodeItem => ({ id: `node:${name}`, name, kind: 'node', body: regionOfBox(at), box: at, z: 1, opacity: 1, border: 1, ...rest });
const label = (owner: string, one: TextRun, rest: Partial<LabelItem> = {}): LabelItem => ({ id: `label:${owner}:${one.id}`, role: 'node', owner: `node:${owner}`, runs: [one], box: one.box, z: 5, isPinned: false, ...rest });

function check(id: string, items: { nodes?: NodeItem[]; labels?: LabelItem[]; paints?: PaintItem[] }, scale = 1): Check {
  const snapshot: Snapshot = { context: { theme: 'light', scale, timeMs: 0 }, type: 'flow', canvas: box(0, 0, 500, 500), nodes: [], routes: [], labels: [], paints: [], broken: [], reserves: [], background: WHITE, isTransparent: false, unread: [], confidence: 'measured', ...items };
  const out = new Check(snapshot, 'standard');
  const rule = TEXT_RULES.find((r) => r.id === id);
  if (!rule) throw new Error(id);
  out.run(rule.id, rule.run);
  return out;
}

describe('T01, the size on the screen', () => {
  const sized = (size: number, scale = 1, rest: Partial<LabelItem> = {}) => check('T01', { nodes: [node('a')], labels: [label('a', run('A', { size, scale }), rest)] }, scale);

  it('finds a name of 12 at a scale of 0.45, and says that the drawing is what is small', () => {
    const [finding] = sized(12, 0.45).findings;
    expect(finding).toMatchObject({ id: 'T01', severity: 'high', subject: ['drawing'] });
    expect(finding?.measurement.value).toBeCloseTo(5.4);
    expect(finding?.measurement.zoom).toBeCloseTo(12 / 5.4);
  });
  it('is happy with 12 at its own size', () => expect(sized(12).findings).toEqual([]));
  it.each([[11.4, 1], [11.5, 0], [11.6, 0]])('a name of %d gives %d findings', (size, count) => expect(sized(size).findings).toHaveLength(count));
  it.each([[8.4, 1], [8.5, 0], [9, 0]])('a text of a line of %d gives %d findings', (size, count) => expect(sized(size, 1, { role: 'edge' }).findings).toHaveLength(count));
  it.each([[5.99, 'high'], [6, 'medium']])('%d is %s', (size, severity) => expect(sized(size).findings[0]?.severity).toBe(severity));
  it('tells once the texts of the same size', () => {
    const own = check('T01', { nodes: [node('a'), node('b')], labels: [label('a', run('A', { size: 8 })), label('b', run('B', { size: 8 }))] });
    expect(own.findings).toHaveLength(1);
    expect(own.findings[0]?.measurement.affected).toBe(2);
    expect(own.counts.T01?.fail).toBe(2);
  });
  it('does not ask to read a ghost', () => expect(check('T01', { nodes: [node('a')], labels: [label('a', run('A', { size: 4, opacity: 0.1 }))] }).counts.T01?.na).toBe(1));
  it('does not know the size of a font that is not there', () => expect(check('T01', { nodes: [node('a')], labels: [label('a', run('A', { isSubstituted: true }))] }).pending).toHaveLength(1));
});

describe('T02, a text out of its box', () => {
  const upTo = (x: number, confidence: TextRun['confidence'] = 'measured', rest: Partial<NodeItem> = {}) => check('T02', { nodes: [node('a', box(0, 0, 100, 40), rest)], labels: [label('a', run('A', { ink: box(20, 10, x - 20, 8), confidence }))] });

  it('finds ink that goes 6 out with a height of 8', () => {
    const [finding] = upTo(106).findings;
    expect(finding?.severity).toBe('critical');
    expect(finding?.measurement.value).toBeCloseTo(48);
    expect(finding?.measurement.by).toBeCloseTo(6);
  });
  it('is happy when it ends at the border', () => expect(upTo(100).counts.T02).toMatchObject({ pass: 1, fail: 0 }));
  it.each([[100.06, 0], [100.07, 1]])('ink up to %d gives %d findings', (x, count) => expect(upTo(x).findings).toHaveLength(count));
  it('is not sure of an estimate that goes out a little', () => {
    const own = upTo(102, 'estimated');
    expect(own.findings).toEqual([]);
    expect(own.counts.T02?.unknown).toBe(1);
  });
  it('leaves a text beside its piece, and the one of a bar', () => {
    expect(check('T02', { nodes: [node('a')], labels: [label('a', run('A', { ink: box(20, 50, 200, 8) }))] }).counts.T02?.na).toBe(1);
    expect(upTo(150, 'measured', { kind: 'part' }).counts.T02?.na).toBe(1);
  });
});

describe('T03, a text that lost something', () => {
  const shown = (whole: string | undefined, text: string) => check('T03', { labels: [label('a', run(text), whole === undefined ? {} : { whole })] });

  it('finds a sign that went away', () => {
    const [finding] = shown('−12 ms', '12 ms').findings;
    expect(finding).toMatchObject({ severity: 'critical', measurement: { lost: ['−'] } });
  });
  it('is high for an ellipsis that hides words', () => expect(shown('Orders of the month', 'Orders of…').findings[0]).toMatchObject({ severity: 'high', measurement: { lost: ['themonth'] } }));
  it('is happy with the whole text, in other lines or in capitals', () => {
    expect(shown('Orders of the month', 'ORDERS OF  THE MONTH').counts.T03?.pass).toBe(1);
    expect(shown('Wait…', 'Wait…').counts.T03?.pass).toBe(1);
  });
  it('says nothing without the text of the file, or with another text', () => {
    expect(shown(undefined, 'A…').counts.T03?.na).toBe(1);
    expect(shown('node.title', 'Título').counts.T03?.na).toBe(1);
  });
  it('knows a cut number and a lost unit, and counts what a person counts', () => {
    expect(lossOf('1250', '12…')?.isMeaning).toBe(true);
    expect(lossOf('12 ms', '12…')?.isMeaning).toBe(true);
    expect(lossOf('Orders API', 'Orders…')?.isMeaning).toBe(false);
    expect(lossOf('👩‍💻ab', '👩‍💻…')?.kept).toBeCloseTo(1 / 3);
  });
});

describe('T04, sizes that do not go together', () => {
  const sizes = (...all: number[]) => check('T04', { nodes: all.map((_, i) => node(`n${i}`)), labels: all.map((size, i) => label(`n${i}`, run(`t${i}`, { size }))) });

  it('finds the 15 among the 12, as advice', () => {
    const { findings } = sizes(12, 12, 12, 15);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ severity: 'medium', blocking: false, subject: ['t3'], measurement: { median: 12, size: 15 } });
    expect(findings[0]?.measurement.threshold).toBeCloseTo(1.2);
  });
  it.each([[13, 0], [13.2, 0], [13.3, 1]])('12, 12, 12 and %d gives %d findings', (size, count) => expect(sizes(12, 12, 12, size).findings).toHaveLength(count));
  it('needs four to compare', () => expect(sizes(12, 12, 15).counts.T04?.na).toBe(1));
  it('leaves a piece that somebody made bigger', () => {
    const labels = [12, 12, 12, 12].map((size, i) => label(`n${i}`, run(`t${i}`, { size, shown: i === 3 ? 26 : 12 })));
    expect(check('T04', { nodes: labels.map((_, i) => node(`n${i}`)), labels }).findings).toEqual([]);
  });
});
