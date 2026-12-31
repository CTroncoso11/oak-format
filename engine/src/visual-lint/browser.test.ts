import { describe, expect, it } from 'vitest';
import { measuredRun, measuredSnapshot, measuredWhenReady, paired, type Measured } from './browser.js';
import { BLACK, WHITE, readColor } from './color.js';
import { regionOfBox } from '../geometry.js';
import type { Snapshot, TextRun } from './types.js';

const box = { x: 10, y: 10, width: 40, height: 10 };
const run: TextRun = { id: 'text:0', text: 'Hola', start: { x: 10, y: 18 }, end: { x: 50, y: 18 }, ink: regionOfBox(box), box, size: 12, shown: 12, thinnest: 12, weight: 400, family: 'Lato', color: BLACK, opacity: 1, z: 1, confidence: 'estimated' };
const measured: Measured = { matrix: [1, 0, 0, 1, 0, 0], start: { x: 10, y: 18 }, end: { x: 60, y: 18 }, ink: { up: 9, down: 2, left: 1, right: 1 }, size: 12, weight: 700, family: 'Arial', isSubstituted: true, opacity: 1, color: WHITE };

describe('a run with the measures of a browser', () => {
  it('has the real width, ink, font and colour', () => {
    expect(measuredRun(run, measured, 0.5)).toMatchObject({ box: { x: 11, y: 9, width: 48, height: 11 }, end: { x: 60, y: 18 }, shown: 6, weight: 700, family: 'Arial', isSubstituted: true, color: WHITE, confidence: 'measured' });
  });
  it('keeps the estimated height when the page does not say the ink', () => {
    const { ink: _ink, ...rest } = measured;
    expect(measuredRun(run, rest, 1).box).toMatchObject({ x: 10, width: 50, height: 10 });
  });
  it('turns and grows with its matrix', () => {
    const turned = measuredRun(run, { ...measured, matrix: [0, 2, -2, 0, 0, 0] }, 1);
    expect(turned.shown).toBeCloseTo(24);
    expect(turned.box.width).toBeCloseTo(22);
    expect(turned.box.height).toBeCloseTo(96);
  });
});

describe('the texts of the page and the ones of the snapshot', () => {
  it('go together in order, and leave alone what only one has', () => {
    expect(paired(['a', 'b', 'a'], ['a', 'b', 'a'])).toEqual([[0, 0], [1, 1], [2, 2]]);
    expect(paired(['a', 'b', 'c'], ['x', 'a', 'c'])).toEqual([[0, 1], [2, 2]]);
  });

  it('puts the measures of a page in the snapshot', async () => {
    const matrix = (k: number) => ({ a: k, b: 0, c: 0, d: k, e: 0, f: 0, inverse: () => ({ multiply: (m: { a: number }) => matrix(m.a / k) }) });
    const style = { display: 'inline', visibility: 'visible', opacity: '1', fill: 'rgb(255, 0, 0)', fillOpacity: '1', stroke: 'none', strokeOpacity: '1', strokeWidth: '1px', paintOrder: 'normal', fontFamily: 'Lato, sans-serif', fontSize: '12px', fontWeight: '400', letterSpacing: 'normal', textTransform: 'none', backgroundColor: 'rgb(0, 0, 0)' };
    const element = (localName: string, classes: string[], rest: object = {}) => ({ localName, classList: { contains: (name: string) => classes.includes(name) }, children: [], parentElement: null, getScreenCTM: () => matrix(2), ...rest });
    const text = (content: string, classes: string[] = []) => element('text', classes, { childNodes: [{ nodeType: 3, textContent: content }], getNumberOfChars: () => content.length, getComputedTextLength: () => 55, getStartPositionOfChar: () => ({ x: 10, y: 18 }), getEndPositionOfChar: () => ({ x: 65, y: 18 }) });
    const svg = element('svg', [], {
      children: [element('defs', [], { children: [text('Hola')] }), element('g', ['oak-packets'], { children: [text('Hola')] }), text(' Hola ')],
      ownerDocument: { defaultView: { getComputedStyle: () => style }, fonts: { check: () => true, ready: Promise.resolve() }, createElement: () => ({ getContext: () => null }) },
    });
    const before: Snapshot = { context: { theme: 'light', scale: 1, timeMs: 0 }, type: 'flow', canvas: box, nodes: [], routes: [], labels: [{ id: 'label:0', role: 'loose', runs: [run], box, z: 1, isPinned: false }], paints: [], broken: [], reserves: [], background: WHITE, isTransparent: false, unread: [], confidence: 'estimated' };
    const after = measuredSnapshot(before, svg as unknown as SVGSVGElement);
    expect(after).toMatchObject({ confidence: 'measured', context: { scale: 2 }, background: BLACK });
    expect(after.labels[0]).toMatchObject({ box: { x: 10, width: 55 }, runs: [{ shown: 24, color: readColor('#ff0000'), confidence: 'measured' }] });
    expect(await measuredWhenReady(before, svg as unknown as SVGSVGElement)).toEqual(after);
  });
  it('reads the colour that a browser gives for a mix', () => expect(readColor('color(srgb 1 0.5 0 / 0.5)')).toEqual({ r: 1, g: 0.5, b: 0, a: 0.5 }));
});
