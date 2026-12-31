import { describe, expect, it } from 'vitest';
import { Backdrop, colorsOf, pairsOn, withHalo } from './backdrop.js';
import { BLACK, WHITE, contrast, hexOf, readColor, type Rgba } from './color.js';
import { regionOfBox } from '../geometry.js';
import type { PaintItem, Snapshot, TextRun } from './types.js';

const at = { x: 50, y: 50 };
const area = { x: 0, y: 0, width: 100, height: 100 };
const paint = (z: number, rest: Partial<PaintItem>): PaintItem => ({ id: `paint:${z}`, box: area, z, classes: new Set(), region: regionOfBox(area), strokeWidth: 0, isDashed: false, ...rest });
const backdrop = (...paints: PaintItem[]): Backdrop => new Backdrop({ context: { theme: 'light', scale: 1, timeMs: 0 }, type: 'flow', canvas: area, nodes: [], routes: [], labels: [], paints, broken: [], reserves: [], background: WHITE, isTransparent: false, unread: [], confidence: 'estimated' } satisfies Snapshot);
const half: Rgba = { ...BLACK, a: 0.5 };

describe('what is behind a point', () => {
  it('is the page, or the last fill before it whatever the order of the list', () => {
    expect(backdrop().at(at, 9, 5).under.map(hexOf)).toEqual(['#ffffff']);
    expect(backdrop(paint(3, { fill: BLACK }), paint(2, { fill: readColor('#ff0000') as Rgba })).at(at, 9, 5).under.map(hexOf)).toEqual(['#000000']);
    expect(backdrop(paint(3, { fill: BLACK })).at(at, 3, 5).under.map(hexOf)).toEqual(['#ffffff']);
  });
  it('mixes what lets see through', () => expect(backdrop(paint(1, { fill: half })).at(at, 9, 5).under[0]?.r).toBeCloseTo(0.5));
  it('counts a stroke only when it is as wide as asked', () => {
    const line = paint(1, { region: [], stroke: BLACK, strokeWidth: 10, line: [{ points: [{ x: 0, y: 53 }, { x: 100, y: 53 }], closed: false }] });
    expect(backdrop(line).at(at, 9, 5).under.map(hexOf)).toEqual(['#000000']);
    expect(backdrop(line).at(at, 9, 11).under.map(hexOf)).toEqual(['#ffffff']);
  });
  it('does not know a paint it cannot read, until something solid covers it', () => {
    expect(backdrop(paint(1, { isUnread: true })).at(at, 9, 5).isUnread).toBe(true);
    expect(backdrop(paint(1, { isUnread: true }), paint(2, { fill: BLACK })).at(at, 9, 5).isUnread).toBe(false);
    expect(backdrop(paint(1, { isUnread: true, classes: new Set(['oak-page-fill']) })).at(at, 9, 5).isUnread).toBe(false);
  });
  it('goes through the colours of a gradient', () => expect(colorsOf({ gradient: [BLACK, WHITE] }, at).map(hexOf)).toEqual(['#000000', '#404040', '#808080', '#bfbfbf', '#ffffff']));
});

describe('the ink on it', () => {
  it('is 3.98 for black of half opacity on white', () => {
    const [pair] = pairsOn(half, backdrop().at(at, 9, 5));
    expect(pair && contrast(pair.ink, pair.ground)).toBeCloseTo(3.98, 2);
  });
  it('fades a group once: a white text on its black box', () => {
    // The box and the text are faded together over white: the text stays white, and the box is a middle grey.
    const spot = backdrop(paint(1, { fill: half, owner: 'node:a' })).at(at, 9, 5, { owner: 'node:a', opacity: 0.5 });
    const [pair] = pairsOn({ ...WHITE, a: 0.5 }, spot);
    expect(pair && [hexOf(pair.ink), hexOf(pair.ground)]).toEqual(['#ffffff', '#808080']);
    const [whole] = pairsOn({ ...WHITE, a: 0.5 }, spot, true);
    expect(whole && hexOf(whole.ground)).toBe('#000000');
  });
  it('has the halo as its ground when it is wide enough', () => {
    const spot = backdrop().at(at, 9, 5);
    const halo = (width: number): TextRun => ({ halo: { color: BLACK, width } }) as TextRun;
    const groundOf = (width: number): string[] => pairsOn(WHITE, withHalo(spot, halo(width), 1)).map((p) => hexOf(p.ground));
    expect(groundOf(3)).toEqual(['#000000']);
    expect(groundOf(1)).toEqual(['#ffffff']);
  });
});
