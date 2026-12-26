import { describe, expect, it } from 'vitest';
import { overlaps, type Box } from './geometry.js';
import { BoxGrid, spanOf } from './grid.js';

const box = (x: number, y: number, width = 10, height = 10): Box => ({ x, y, width, height });

describe('BoxGrid', () => {
  it('returns every item whose box touches the area, in insertion order, once', () => {
    const grid = new BoxGrid<Box>((b) => b);
    const far = box(5000, 5000);
    const wide = box(-400, 0, 2000, 5);
    const near = box(20, 20);
    [far, wide, near].forEach((b) => grid.add(b));
    expect(grid.near(box(0, 0, 50, 50))).toEqual([wide, near]);
    expect(grid.near(box(4990, 4990, 30, 30))).toEqual([far]);
    expect(grid.near(spanOf({ x: -300, y: 2 }, { x: 1500, y: 2 }))).toEqual([wide, near]);
  });

  it('finds the same items as a look at all of them, for areas of any size at both sides of the origin', () => {
    const items = Array.from({ length: 300 }, (_, i) => box(((i * 733) % 5000) - 2500, ((i * 397) % 3000) - 1500, (i * 37) % 400, (i * 53) % 300));
    const grid = new BoxGrid<Box>((b) => b);
    items.forEach((b) => grid.add(b));
    for (const side of [0, 20, 700, 9000]) {
      for (let x = -2600; x < 2600; x += 430) {
        const area = box(x, x / 2, side, side);
        const found = grid.near(area);
        expect(found.filter((b) => overlaps(b, area))).toEqual(items.filter((b) => overlaps(b, area)));
        expect(new Set(found).size).toBe(found.length);
      }
    }
  });

  it('tells whether a test holds for an item near the area', () => {
    const grid = new BoxGrid<Box>((b) => b);
    const [here, huge, far] = [box(20, 20), box(0, 0, 1e9, 5), box(5000, 5000)];
    [here, huge, far].forEach((b) => grid.add(b));
    const area = box(0, 0, 50, 50);
    expect(grid.some(area, (b) => b === here)).toBe(true);
    expect(grid.some(area, (b) => b === huge)).toBe(true);
    expect(grid.some(area, (b) => b === far)).toBe(false);
    expect(new BoxGrid<Box>((b) => b).some(area, () => true)).toBe(false);
  });

  it('tries each item only once, also one that is much larger than the others', () => {
    const grid = new BoxGrid<Box>((b) => b);
    const items = [box(0, 0, 5000, 5000), box(250, 250, 20, 20), box(-900, 255, 2000, 1), box(255, -900, 1, 2000)];
    items.forEach((b) => grid.add(b));
    const tried: Box[] = [];
    grid.some(box(200, 200, 100, 100), (b) => tried.push(b) === 0);
    expect(tried).toHaveLength(items.length);
    expect(new Set(tried)).toEqual(new Set(items));
  });

  it('finds the items that are added after a search', () => {
    const grid = new BoxGrid<Box>((b) => b);
    const area = box(0, 0, 300, 300);
    const added: Box[] = [];
    for (const size of [10, 40_000, 300, 3000, 20]) {
      const next = box(100, 100, size, 10);
      grid.add(next);
      added.push(next);
      expect(grid.near(area)).toEqual(added);
    }
  });

  it.each([1e17, 1e20, -1e300])('finds an item once at %d, where one more cell is the same number', (at) => {
    const grid = new BoxGrid<Box>((b) => b);
    const far = box(at, at);
    [box(0, 0), far, box(-at, at)].forEach((b) => grid.add(b));
    expect(grid.near(box(at, at, 50, 50))).toEqual([far]);
    expect(grid.near(spanOf({ x: at, y: at }, { x: 0, y: 0 }))).toHaveLength(2);
  });

  it('looks at a very large area fast when its items are far apart', () => {
    const grid = new BoxGrid<Box>((b) => b);
    const corners = [box(-2_000_000, -2_000_000), box(2_000_000, 2_000_000), box(0, 0)];
    corners.forEach((b) => grid.add(b));
    const start = performance.now();
    expect(grid.near(box(-1e9, -1e9, 2e9, 2e9))).toEqual(corners);
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe('spanOf', () => {
  it('is the box between two points in any order', () => {
    expect(spanOf({ x: 10, y: 5 }, { x: 2, y: 9 })).toEqual({ x: 2, y: 5, width: 8, height: 4 });
  });

  it.each([1e8, 1e20, 1e300])('keeps an item that reaches %d without filling the memory', (far) => {
    const grid = new BoxGrid<Box>((b) => b);
    const near = { x: 0, y: 0, width: 10, height: 10 };
    const wide = { x: 0, y: 0, width: far, height: 10 };
    const start = performance.now();
    grid.add(near);
    grid.add(wide);
    grid.add({ x: 5000, y: 5000, width: 10, height: 10 });
    expect(grid.near({ x: 0, y: 0, width: 5, height: 5 })).toEqual([near, wide]);
    expect(grid.near({ x: 0, y: 0, width: far, height: far })).toHaveLength(3);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
