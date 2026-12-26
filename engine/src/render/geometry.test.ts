import { describe, expect, it } from 'vitest';
import { CORNER, r, roundedPathData } from './geometry.js';

describe('r', () => {
  it('rounds to one decimal place', () => {
    expect(r(1.04)).toBe(1);
    expect(r(1.05)).toBe(1.1);
    expect(r(-2.36)).toBe(-2.4);
    expect(r(12)).toBe(12);
  });
});

describe('roundedPathData', () => {
  it('draws a lone point as a move command', () => {
    expect(roundedPathData([{ x: 3.14, y: 2.71 }])).toBe('M3.1 2.7');
  });

  it('draws a straight segment without curves', () => {
    expect(roundedPathData([{ x: 0, y: 0 }, { x: 10.04, y: 0 }])).toBe('M0 0L10 0');
  });

  it('rounds an L-shaped corner with the default radius', () => {
    expect(CORNER).toBe(6);
    expect(roundedPathData([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }])).toBe('M0 0L94 0Q100 0 100 6L100 100');
  });

  it('shrinks the radius to half of a segment shorter than the corner', () => {
    expect(roundedPathData([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 100 }])).toBe('M0 0L2 0Q4 0 4 2L4 100');
  });

  it('keeps collinear points on the same line', () => {
    const d = roundedPathData([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }]);
    expect(d).toBe('M0 0L44 0Q50 0 56 0L100 0');
  });

  it('uses only straight lines when the radius is zero', () => {
    expect(roundedPathData([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], 0)).toBe('M0 0L100 0L100 100');
  });

  it('gives each of two near corners half of the run between them', () => {
    const d = roundedPathData([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 6 }, { x: 100, y: 6 }]);
    expect(d).toBe('M0 0L47 0Q50 0 50 3L50 3Q50 6 53 6L100 6');
  });

  it('rounds a corner between slanted runs along each of them', () => {
    expect(roundedPathData([{ x: 0, y: 0 }, { x: 30, y: 40 }, { x: 60, y: 0 }], 10)).toBe('M0 0L24 32Q30 40 36 32L60 0');
  });

  it('honours a custom radius', () => {
    expect(roundedPathData([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], 10)).toBe('M0 0L90 0Q100 0 100 10L100 100');
  });

  it('never produces NaN for repeated points', () => {
    const d = roundedPathData([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }]);
    expect(d).not.toContain('NaN');
    expect(d.startsWith('M0 0')).toBe(true);
    expect(d.endsWith('L10 0')).toBe(true);
  });
});
