import { describe, expect, it } from 'vitest';
import { apply, areaOutside, borderGap, boxGap, boxOf, clipToBox, contains, convexIntersection, epsilonOf, hull, insideRegion, insideShares, lengthOf, matrixOf, moveRegion, pointAt, pointSegment, readPath, regionArea, regionGap, regionOfBox, ringOfEllipse, ringOfRect, segmentGap, segments, sharedArea, simplified, stretch, strokeParts, times, touching, wayOut, type Region } from './geometry.js';
import { numbersFrom, rect, ring, spot, type Spot } from './visual-lint/testing.js';

const box = (x: number, y: number, width: number, height: number): Region => regionOfBox({ x, y, width, height });
const meet = (a: Spot, b: Spot, c: Spot, d: Spot): ReturnType<typeof segments> => segments(spot(a), spot(b), spot(c), spot(d));

describe('segments', () => {
  it('crosses only inside both', () => {
    expect(meet([0, 5], [10, 5], [5, 0], [5, 10])).toMatchObject({ kind: 'cross', at: { x: 5, y: 5 }, t: 0.5, u: 0.5 });
    expect(meet([0, 5], [10, 5], [5, 5], [5, 10])).toMatchObject({ kind: 'touch', at: { x: 5, y: 5 } });
    expect(meet([0, 5], [10, 5], [5, 5.001], [5, 10])).toEqual({ kind: 'apart' });
  });

  it('tells a shared run from a parallel one and from one that only goes on', () => {
    expect(meet([0, 0], [10, 0], [4, 0], [20, 0])).toMatchObject({ kind: 'along', length: 6, sameWay: true });
    expect(meet([0, 0], [10, 0], [20, 0], [4, 0])).toMatchObject({ kind: 'along', length: 6, sameWay: false, t: [0.4, 1] });
    expect(meet([0, 0], [10, 0], [10, 0], [20, 0])).toMatchObject({ kind: 'touch', at: { x: 10, y: 0 } });
    expect(meet([0, 0], [10, 0], [12, 0], [20, 0])).toEqual({ kind: 'apart' });
    expect(meet([0, 0], [10, 0], [0, 1], [10, 1])).toEqual({ kind: 'parallel' });
  });

  it('takes a segment without length as a point', () => {
    expect(meet([5, 0], [5, 0], [0, 0], [10, 0])).toMatchObject({ kind: 'touch', u: 0.5 });
    expect(meet([0, 0], [10, 0], [3, 0], [3, 0])).toMatchObject({ kind: 'touch', t: 0.3 });
    expect(meet([5, 1], [5, 1], [0, 0], [10, 0])).toEqual({ kind: 'apart' });
  });

  it('gives the same answer far from the origin', () => {
    expect(meet([1e6, 5], [1e6 + 10, 5], [1e6 + 5, 0], [1e6 + 5, 10])).toMatchObject({ kind: 'cross', t: 0.5 });
    expect(epsilonOf(1e12)).toBeGreaterThan(epsilonOf(1));
  });

  it('has the same distance in both ways', () => {
    const { int } = numbersFrom(3);
    for (let i = 0; i < 300; i++) {
      const [a, b, c, d] = Array.from({ length: 4 }, () => ({ x: int(-20, 20), y: int(-20, 20) })) as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
      const [one, two] = [segmentGap(a, b, c, d), segmentGap(c, d, a, b)];
      expect(one.distance).toBeCloseTo(two.distance, 9);
      // No point of one is nearer than that to the other.
      let least = Infinity;
      for (let k = 0; k <= 40; k++) least = Math.min(least, pointSegment({ x: a.x + ((b.x - a.x) * k) / 40, y: a.y + ((b.y - a.y) * k) / 40 }, c, d).distance);
      expect(one.distance).toBeLessThanOrEqual(least + 1e-9);
    }
  });
});

describe('regions', () => {
  it('measures what two of them share, also when they are concave or have a hole', () => {
    expect(sharedArea(box(0, 0, 100, 60), box(95, 0, 100, 60))).toEqual({ area: 300, box: { x: 95, y: 0, width: 5, height: 60 } });
    expect(sharedArea(box(0, 0, 100, 60), box(100, 0, 100, 60)).area).toBe(0);
    const ell = ring([0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]);
    expect(regionArea(ell)).toBeCloseTo(500);
    expect(sharedArea(ell, box(10, 10, 20, 20)).area).toBeCloseTo(0);
    expect(sharedArea(ell, box(5, 5, 10, 10)).area).toBeCloseTo(75);
    const donut = [...box(0, 0, 30, 30), ...box(10, 10, 10, 10)];
    expect(regionArea(donut)).toBeCloseTo(800);
    expect(sharedArea(donut, box(10, 10, 10, 10)).area).toBeCloseTo(0);
    expect(areaOutside(box(0, 0, 94, 10), box(0, 0, 90, 10))).toEqual({ area: 40, box: { x: 90, y: 0, width: 4, height: 10 } });
  });

  it('agrees with a count of small squares', () => {
    const { int } = numbersFrom(11);
    for (let n = 0; n < 40; n++) {
      const shape = (): Region => [hull(Array.from({ length: 6 }, () => ({ x: int(0, 40), y: int(0, 40) })))];
      const [a, b] = [shape(), shape()];
      let count = 0;
      for (let x = 0.125; x < 40; x += 0.25) for (let y = 0.125; y < 40; y += 0.25) if (insideRegion({ x, y }, a) && insideRegion({ x, y }, b)) count++;
      expect(Math.abs(sharedArea(a, b).area - count / 16)).toBeLessThan(6);
      expect(sharedArea(a, b).area).toBeCloseTo(sharedArea(b, a).area, 6);
      const both = convexIntersection(a[0] ?? [], b[0] ?? []);
      expect(both.length > 2 ? regionArea([both]) : 0).toBeCloseTo(sharedArea(a, b).area, 6);
    }
  });

  it('gives the shares of a line inside, and a run along the border is not inside', () => {
    expect(insideShares(spot([0, 5]), spot([20, 5]), box(5, 0, 10, 10))).toEqual([[0.25, 0.75]]);
    expect(insideShares(spot([0, 10]), spot([20, 10]), box(5, 0, 10, 10))).toEqual([]);
    const u = ring([0, 0], [30, 0], [30, 30], [20, 30], [20, 10], [10, 10], [10, 30], [0, 30]);
    const shares = insideShares(spot([-10, 20]), spot([40, 20]), u);
    expect(shares.map(([a, b]) => [Math.round(a * 50), Math.round(b * 50)])).toEqual([[10, 20], [30, 40]]);
  });

  it('measures the gap of two regions, which is zero when one holds the other', () => {
    expect(regionGap(box(0, 0, 10, 10), box(13, 14, 10, 10)).distance).toBeCloseTo(5);
    expect(regionGap(box(0, 0, 100, 100), box(40, 40, 5, 5)).distance).toBe(0);
    expect(regionGap(box(40, 40, 5, 5), box(0, 0, 100, 100)).distance).toBe(0);
    expect(borderGap({ x: 5, y: 3 }, box(0, 0, 10, 10))).toBe(3);
  });

  it('says the shortest move that takes one out of the other', () => {
    expect(wayOut(box(0, 0, 100, 60), box(95, 0, 100, 60))).toEqual({ x: -5, y: 0 });
    expect(wayOut(box(0, 0, 10, 10), box(20, 0, 10, 10))).toBeUndefined();
    const { int } = numbersFrom(5);
    for (let n = 0; n < 60; n++) {
      const [a, b] = [box(int(0, 30), int(0, 30), int(5, 30), int(5, 30)), box(int(0, 30), int(0, 30), int(5, 30), int(5, 30))];
      const out = wayOut(a, b);
      if (!out) continue;
      expect(sharedArea([(a[0] ?? []).map((p) => ({ x: p.x + out.x, y: p.y + out.y }))], b).area).toBeLessThan(1e-6);
    }
  });
});

describe('boxes', () => {
  it('knows gaps, contact and what holds what', () => {
    expect(boxGap(rect([0, 0, 10, 10]), rect([13, 14, 5, 5]))).toBe(5);
    expect(touching(rect([0, 0, 10, 10]), rect([10, 0, 5, 5]))).toBe(true);
    expect(touching(rect([0, 0, 10, 10]), rect([12, 0, 5, 5]), 1)).toBe(false);
    expect(contains(rect([0, 0, 90, 50]), rect([10, 10, 80, 10]))).toBe(true);
    expect(contains(rect([0, 0, 90, 50]), rect([10, 10, 84, 10]))).toBe(false);
    expect(boxOf([])).toBeUndefined();
    expect(clipToBox(spot([0, 0]), spot([10, 10]), rect([2, 2, 4, 4]))?.length).toBeCloseTo(4 * Math.SQRT2);
    expect(clipToBox(spot([0, 0]), spot([10, 0]), rect([2, 2, 4, 4]))).toBeUndefined();
  });
});

describe('lines', () => {
  it('joins the straight runs and keeps a turn back', () => {
    expect(simplified([[0, 0], [5, 0], [5, 0], [10, 0], [10, 10]].map((p) => spot(p as unknown as Spot)))).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]);
    expect(simplified([[0, 0], [10, 0], [4, 0]].map((p) => spot(p as unknown as Spot)))).toHaveLength(3);
  });

  it('walks a line and paints its ink', () => {
    const line = [spot([0, 0]), spot([10, 0]), spot([10, 10])];
    expect(lengthOf(line)).toBe(20);
    expect(pointAt(line, 15)).toEqual({ x: 10, y: 5 });
    expect(pointAt(line, 99)).toEqual({ x: 10, y: 10 });
    expect(strokeParts(line, 4).map(regionArea)).toEqual([40, 40]);
  });
});

describe('transforms', () => {
  it('reads the attribute and applies it from the inside to the outside', () => {
    expect(apply(matrixOf('translate(10 20) scale(2)'), { x: 1, y: 1 })).toEqual({ x: 12, y: 22 });
    const turned = apply(matrixOf('rotate(90 10 10)'), { x: 20, y: 10 });
    expect(turned.x).toBeCloseTo(10);
    expect(turned.y).toBeCloseTo(20);
    expect(apply(matrixOf('matrix(1,0,0,1,5,6)'), { x: 0, y: 0 })).toEqual({ x: 5, y: 6 });
    expect(matrixOf(undefined)).toEqual([1, 0, 0, 1, 0, 0]);
    expect(stretch(times(matrixOf('rotate(30)'), matrixOf('scale(3 2)'))).map((v) => Math.round(v * 1e6) / 1e6)).toEqual([3, 2]);
    expect(regionArea(moveRegion(matrixOf('rotate(37)'), box(0, 0, 10, 20)))).toBeCloseTo(200);
  });
});

describe('readPath', () => {
  it('reads every command, absolute and from the last point', () => {
    const end = (d: string): unknown => readPath(d).subpaths.at(-1)?.points.at(-1);
    expect(end('M10 10h5v5H20V30l1 1')).toEqual({ x: 21, y: 31 });
    expect(end('M0 0c0 10 10 10 10 0s10-10 10 0')).toEqual({ x: 20, y: 0 });
    expect(end('M0 0q5 5 10 0t10 0')).toEqual({ x: 20, y: 0 });
    expect(end('m5 5 10 0 0 10')).toEqual({ x: 15, y: 15 });
    expect(end('M0 0a5 5 0 0110 0')).toEqual({ x: 10, y: 0 });
  });

  it('never joins two parts, and goes back to the start after a close', () => {
    const { subpaths } = readPath('M0 0H10V10ZM20 20H30');
    expect(subpaths.map((s) => [s.points.length, s.closed])).toEqual([[3, true], [2, false]]);
    expect(readPath('M5 5H10V10Zl3 0').subpaths.at(-1)?.points).toEqual([{ x: 5, y: 5 }, { x: 8, y: 5 }]);
  });

  it('gives a round corner as its corner and says what it takes', () => {
    const read = readPath('M0 0H42Q50 0 50 8V50');
    expect(simplified(read.corners[0] ?? [])).toEqual([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }]);
    expect([...read.cuts.values()]).toEqual([{ before: 8, after: 8 }]);
    expect(read.curved).toBe(false);
  });

  it('says when a number is not one, and a path of nothing is not broken', () => {
    for (const d of ['MNaN 0L1 1', 'M0 0L5', 'M0 0LInfinity 2', 'L5 5', 'M0 0C1 1 2 2']) expect(readPath(d).broken, d).toBe(true);
    for (const d of ['', '  ', 'M0 0', 'M-5-5L1e1 2.5.5 1']) expect(readPath(d).broken, d).toBe(false);
  });

  it('keeps the error of a curve under what was asked, and a finer one respects the coarse one', () => {
    for (const error of [1, 0.25, 0.05, 0.01]) {
      const arc = readPath('M100 0A100 100 0 0 1 0 100', error).subpaths[0]?.points ?? [];
      for (let i = 1; i < arc.length; i++) {
        const [p, q] = [arc[i - 1], arc[i]];
        if (p && q) expect(100 - Math.hypot((p.x + q.x) / 2, (p.y + q.y) / 2)).toBeLessThanOrEqual(error + 1e-6);
      }
      expect(Math.abs(lengthOf(arc) - 50 * Math.PI)).toBeLessThan(4 * error + 1e-6);
    }
    const [coarse, fine] = [1, 0.001].map((e) => readPath('M0 0C0 100 100 100 100 0', e).subpaths[0]?.points ?? []) as [{ x: number; y: number }[], { x: number; y: number }[]];
    for (const p of fine) expect(Math.min(...coarse.slice(1).map((b, i) => pointSegment(p, coarse[i] ?? b, b).distance))).toBeLessThanOrEqual(1.001);
  });

  it('makes rings with the area of the real shape', () => {
    expect(regionArea([ringOfEllipse(0, 0, 50, 30)])).toBeCloseTo(Math.PI * 1500, -1.5);
    expect(Math.abs(regionArea([ringOfRect(0, 0, 100, 60, 10)]) - (6000 - (4 - Math.PI) * 100))).toBeLessThan(0.05 * 20 * Math.PI);
    expect(ringOfRect(0, 0, 100, 60)).toHaveLength(4);
  });
});
