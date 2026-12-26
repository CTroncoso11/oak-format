import { describe, expect, it } from 'vitest';
import type { Ease } from '../model/kinds.js';
import { cover, isAlways, pointsOf, rangeOf, still, valueAt, type Curve } from './curve.js';
import { cutEase, easeAt, easeRange } from './easing.js';

const EASES: readonly Ease[] = ['linear', 'in', 'out', 'smooth', 'back', [0.2, 0.9, 0.3, 1.2], [0, 3, 1, -2], [0.3, 1.8, 0.6, -0.9]];
const PARTS: readonly (readonly [number, number])[] = [[0, 1], [0, 0.3], [0.25, 0.6], [0.7, 1], [0.499, 0.501]];

describe('the curves', () => {
  it('a part of a curve is the same curve', () => {
    for (const ease of EASES)
      for (const [from, to] of PARTS) {
        const parts = cutEase(ease, from, to);
        expect(parts[0]?.from).toBe(from);
        expect(parts.at(-1)?.to).toBe(to);
        for (const part of parts)
          for (const s of [0, 0.2, 0.5, 0.8, 1]) {
            const seen = part.start + (part.end - part.start) * easeAt(part.ease, s);
            expect(seen, `${JSON.stringify(ease)} ${from}..${to} at ${s}`).toBeCloseTo(easeAt(ease, part.from + (part.to - part.from) * s), 3);
          }
      }
  });

  it('knows how far a curve goes past its ends', () => {
    expect(easeRange('smooth')).toEqual([0, 1]);
    for (const ease of EASES) {
      const seen = Array.from({ length: 2001 }, (_, i) => easeAt(ease, i / 2000));
      const [least, most] = easeRange(ease);
      expect(least).toBeCloseTo(Math.min(...seen), 3);
      expect(most).toBeCloseTo(Math.max(...seen), 3);
    }
    expect(easeRange('back')[1]).toBeGreaterThan(1.05);
  });
});

describe('what a property does in time', () => {
  const ramp: Curve = [{ from: 0, to: 1000, start: 0, end: 10, ease: 'linear' }];

  it('covers only while the other one lasts', () => {
    const covered = cover(ramp, still(50, 200, 400));
    expect([100, 200, 399, 400, 500].map((at) => valueAt(covered, at))).toEqual([1, 50, 50, 4, 5]);
    expect(pointsOf(covered)).toEqual([
      { atMs: 0, value: 0 },
      { atMs: 200, value: 2, ease: 'linear' },
      { atMs: 200, value: 50, ease: 'jump' },
      { atMs: 400, value: 4, ease: 'jump' },
      { atMs: 1000, value: 10, ease: 'linear' },
    ]);
  });

  it('covers from the start, to the end and the whole of it', () => {
    expect(pointsOf(cover(ramp, still(1, 0, 500))).map(({ atMs, value }) => [atMs, value])).toEqual([[0, 1], [500, 5], [1000, 10]]);
    expect(pointsOf(cover(ramp, still(1, 500, 1000))).map(({ atMs, value }) => [atMs, value])).toEqual([[0, 0], [500, 5], [500, 1], [1000, 1]]);
    expect(isAlways(cover(ramp, still(1, 0, 1000)), 1)).toBe(true);
    expect(cover(ramp, [])).toBe(ramp);
  });

  it('mixes the colours of the file, and lets the browser mix those of the theme', () => {
    const between = (start: string, end: string) => valueAt([{ from: 0, to: 100, start, end, ease: 'linear' }], 25);
    expect(between('#000000', '#ff8800')).toBe('#402200');
    expect(between('var(--surface)', '#ff8800')).toBe('color-mix(in srgb, var(--surface) 75%, #ff8800)');
    expect(between('', '#ff8800')).toBe('');
  });

  it('finds the least and the most, also past the ends', () => {
    expect(rangeOf(ramp)).toEqual([0, 10]);
    expect(rangeOf([{ from: 0, to: 1, start: 1, end: 2, ease: 'back' }])?.[1]).toBeGreaterThan(2.05);
    expect(rangeOf(still('#000000', 0, 1))).toBeUndefined();
  });
});
