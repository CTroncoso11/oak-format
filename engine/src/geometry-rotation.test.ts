import { describe, expect, it } from 'vitest';
import { normalizeAngle, rayHitRotatedBox, rotatePoint, rotatedBounds, rotatedCorners } from './geometry-rotation.js';
import type { Point } from './render/geometry.js';

const BOX = { x: 100, y: 50, width: 80, height: 40 };
const CENTRE = { x: 140, y: 70 };

function near(p: Point | undefined, x: number, y: number): void {
  expect(p?.x).toBeCloseTo(x, 6);
  expect(p?.y).toBeCloseTo(y, 6);
}

describe('normalizeAngle', () => {
  it.each([
    [0, 0], [30, 30], [360, 0], [-360, 0], [-30, 330], [765, 45], [-0, 0], [359.999, 0], [12.345, 12.35],
  ])('%d becomes %d', (given, expected) => {
    expect(Object.is(normalizeAngle(given), expected)).toBe(true);
  });
});

describe('rotatePoint', () => {
  it('turns clockwise on screen', () => {
    expect(rotatePoint({ x: 180, y: 70 }, CENTRE, 90)).toEqual({ x: 140, y: 110 });
    expect(rotatePoint({ x: 180, y: 70 }, CENTRE, -90)).toEqual({ x: 140, y: 30 });
  });

  it('comes back with the opposite angle', () => {
    const p = { x: 101, y: 57 };
    near(rotatePoint(rotatePoint(p, CENTRE, 37), CENTRE, -37), p.x, p.y);
  });
});

describe('rotatedBounds', () => {
  it('is the box itself at 0 and 180 and swaps its sides at 90', () => {
    expect(rotatedBounds(BOX, 0)).toEqual(BOX);
    expect(rotatedBounds(BOX, 180)).toEqual(BOX);
    expect(rotatedBounds(BOX, 90)).toEqual({ x: 120, y: 30, width: 40, height: 80 });
  });

  it('holds every corner of the turned box and touches them', () => {
    for (const angle of [15, 45, 100, 200, 333]) {
      const b = rotatedBounds(BOX, angle);
      const corners = rotatedCorners(BOX, angle);
      expect(Math.min(...corners.map((c) => c.x))).toBeCloseTo(b.x, 6);
      expect(Math.max(...corners.map((c) => c.x))).toBeCloseTo(b.x + b.width, 6);
      expect(Math.min(...corners.map((c) => c.y))).toBeCloseTo(b.y, 6);
      expect(Math.max(...corners.map((c) => c.y))).toBeCloseTo(b.y + b.height, 6);
    }
  });
});

describe('where a line enters a turned box', () => {
  it('meets the slanted outline of a square standing on its corner', () => {
    const square = { x: -10, y: -10, width: 20, height: 20 };
    near(rayHitRotatedBox({ x: -50, y: 4 }, { x: 1, y: 0 }, square, 45), 4 - 10 * Math.SQRT2, 4);
  });

  it('misses a corner that the turn moved away', () => {
    expect(rayHitRotatedBox({ x: 0, y: 51 }, { x: 1, y: 0 }, BOX, 0)).toBeDefined();
    expect(rayHitRotatedBox({ x: 101, y: 0 }, { x: 0, y: 1 }, BOX, 90)).toBeUndefined();
  });

  it('takes any direction, and a ray from inside gives where it leaves', () => {
    near(rayHitRotatedBox({ x: 0, y: -70 }, { x: 1, y: 1 }, BOX, 0), 120, 50);
    near(rayHitRotatedBox(CENTRE, { x: 1, y: 0 }, BOX, 90), 160, 70);
    expect(rayHitRotatedBox({ x: 0, y: 70 }, { x: -1, y: 0 }, BOX, 0)).toBeUndefined();
    expect(rayHitRotatedBox({ x: 0, y: 70 }, { x: 0, y: 0 }, BOX, 0)).toBeUndefined();
  });
});
