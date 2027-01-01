import { describe, expect, it } from 'vitest';
import type { Box, Point } from './box.js';
import { apart, lengthOf, segments } from './geometry.js';
import { COST, findRoute, findRoutes, meetingsOf, type ManyEnd, type RouteAnswer, type RouteTask } from './routing.js';
import { numbersFrom, rect, spot } from './visual-lint/testing.js';

const task = (extra: Partial<RouteTask> = {}): RouteTask => ({ from: { point: { x: 0, y: 50 }, normal: { x: 1, y: 0 }, stub: 10 }, to: { point: { x: 200, y: 50 }, normal: { x: -1, y: 0 }, stub: 10 }, obstacles: [], others: [], gap: 10, ...extra });
const found = (answer: RouteAnswer): Extract<RouteAnswer, { status: 'found' }> => {
  if (answer.status !== 'found') throw new Error(answer.status);
  return answer;
};
const places = (points: readonly Point[]): number[][] => points.map((p) => [p.x, p.y]);
const goesInto = (b: Box, p: Point, q: Point): boolean => Math.min(p.x, q.x) < b.x + b.width - 1e-6 && Math.max(p.x, q.x) > b.x + 1e-6 && Math.min(p.y, q.y) < b.y + b.height - 1e-6 && Math.max(p.y, q.y) > b.y + 1e-6;

const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const wayOf = (n: Point): number => WAYS.findIndex(([x, y]) => x === n.x && y === n.y);

/** The least cost on the lanes given, by going over all of them again and again until nothing changes. No heap, no guess. */
function leastCost({ from, to, obstacles, others }: RouteTask, X: number[], Y: number[]): number {
  const [xs, ys] = [[...new Set(X)].sort((a, b) => a - b), [...new Set(Y)].sort((a, b) => a - b)];
  const best = new Map<string, number>();
  const start = { x: from.point.x + from.normal.x * from.stub, y: from.point.y + from.normal.y * from.stub };
  const end = { x: to.point.x + to.normal.x * to.stub, y: to.point.y + to.normal.y * to.stub };
  best.set(`${xs.indexOf(start.x)},${ys.indexOf(start.y)},${wayOf(from.normal)}`, 0);
  const runs = others.flatMap((line) => line.slice(1).map((q, i) => [line[i] as Point, q] as const));
  const step = (p: Point, q: Point): number => (obstacles.some((o) => goesInto(o, p, q)) ? Infinity : apart(p, q) + COST.crossing * runs.filter(([c, d]) => segments(p, q, c, d).kind === 'cross').length);
  const prices = new Map<string, number>();
  for (let isNew = true; isNew; ) {
    isNew = false;
    for (const [key, spent] of [...best]) {
      const [i = 0, j = 0, way = 0] = key.split(',').map(Number);
      for (const [next, [dx, dy]] of WAYS.entries()) {
        if (next === (way + 2) % 4) continue;
        const [p, q] = [{ x: xs[i] as number, y: ys[j] as number }, { x: xs[i + dx], y: ys[j + dy] }];
        if (q.x === undefined || q.y === undefined) continue;
        const name = `${i},${j},${next}`;
        const price = prices.get(name) ?? step(p, q as Point);
        prices.set(name, price);
        const cost = spent + price + (next === way ? 0 : COST.bend);
        const to_ = `${i + dx},${j + dy},${next}`;
        if (cost < (best.get(to_) ?? Infinity) - 1e-9) {
          best.set(to_, cost);
          isNew = true;
        }
      }
    }
  }
  const last = (wayOf(to.normal) + 2) % 4;
  const at = (way: number): number => best.get(`${xs.indexOf(end.x)},${ys.indexOf(end.y)},${way}`) ?? Infinity;
  return Math.min(at(last), at((last + 1) % 4) + COST.bend, at((last + 3) % 4) + COST.bend);
}

const right = (b: Box): number => b.x + b.width;
const bottom = (b: Box): number => b.y + b.height;

describe('the way of a line', () => {
  it('is straight when nothing is in the middle', () => {
    expect(found(findRoute(task()))).toMatchObject({ points: [{ x: 0, y: 50 }, { x: 200, y: 50 }], bends: 0, crossings: 0, cost: 180 });
  });

  it('goes around a box by its short side, and touches it at most', () => {
    const box = rect([80, 40, 40, 80]);
    const { points, bends } = found(findRoute(task({ obstacles: [box] })));
    expect(bends).toBe(4);
    expect(Math.min(...points.map((p) => p.y))).toBe(40);
    expect(points.slice(1).some((q, i) => goesInto(box, points[i] as Point, q))).toBe(false);
  });

  it('prefers a longer way to a crossing, and crosses when the way around costs more', () => {
    const wall = (top: number): Point[] => [spot([100, top]), spot([100, 900])];
    expect(found(findRoute(task({ others: [wall(-500)] }))).crossings).toBe(1);
    const box = rect([99, 30, 2, 870]);
    expect(found(findRoute(task({ others: [wall(30)], near: [], obstacles: [], gap: 10 }))).cost).toBeLessThanOrEqual(180 + COST.crossing);
    expect(found(findRoute(task({ others: [wall(30)], obstacles: [box] })))).toMatchObject({ crossings: 0, bends: 4 });
  });

  it('says that there is no way, or that it did not look at all of them', () => {
    const closed = [rect([150, 0, 100, 40]), rect([150, 60, 100, 40]), rect([130, 0, 30, 100]), rect([240, 0, 30, 100])];
    expect(findRoute(task({ obstacles: closed }))).toEqual({ status: 'none' });
    expect(findRoute(task({ obstacles: [rect([5, 40, 30, 20])] }))).toEqual({ status: 'none' });
    expect(findRoute(task({ obstacles: [rect([80, 40, 40, 80])], limit: 2 }))).toEqual({ status: 'exhausted' });
  });

  it('stops when every way costs as much as the one that is there', () => {
    const around = task({ obstacles: [rect([80, 40, 40, 80])] });
    const { cost, points } = found(findRoute(around));
    // The two stubs of 10 are part of the way too.
    expect(findRoute({ ...around, under: cost + 20 })).toEqual({ status: 'costly' });
    expect(found(findRoute({ ...around, under: cost + 20.01 })).points).toEqual(points);
    expect(findRoute({ ...around, under: 100 })).toEqual({ status: 'costly' });
  });

  it('has no way out of an end that does not say its side', () => {
    expect(findRoute(task({ from: { point: { x: 0, y: 50 }, normal: { x: 0, y: 0 }, stub: 10 } }))).toEqual({ status: 'none' });
  });

  it('has no way into an end that does not say its side', () => {
    expect(findRoute(task({ to: { point: { x: 200, y: 50 }, normal: { x: 0, y: 0 }, stub: 10 } }))).toEqual({ status: 'none' });
  });

  it('goes through its places in their order', () => {
    const { points } = found(findRoute(task({ via: [spot([150, 120]), spot([50, 0])] })));
    const reach = ([x, y]: [number, number]): number => {
      let gone = 0;
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1] as Point, points[i] as Point];
        if (Math.abs(apart(a, { x, y }) + apart({ x, y }, b) - apart(a, b)) < 1e-6) return gone + apart(a, { x, y });
        gone += apart(a, b);
      }
      return NaN;
    };
    expect(reach([150, 120])).toBeGreaterThan(0);
    expect(reach([50, 0])).toBeGreaterThan(reach([150, 120]));
  });

  it('arrives straight at ends that are not on a round number', () => {
    const ends = task({ from: { point: { x: 0, y: 50.004 }, normal: { x: 1, y: 0 }, stub: 10 }, to: { point: { x: 200, y: 90.1234 }, normal: { x: -1, y: 0 }, stub: 10 } });
    const { points, bends } = found(findRoute(ends));
    expect(bends).toBe(2);
    expect(points[0]).toEqual({ x: 0, y: 50.004 });
    expect(points.at(-1)).toEqual({ x: 200, y: 90.1234 });
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1] as Point, points[i] as Point];
      expect(Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeLessThan(1e-9);
    }
  });

  it('crosses a border and does not go along it', () => {
    const rail = [spot([20, 50]), spot([180, 50])] as const;
    const { points } = found(findRoute(task({ rails: [rail] })));
    const along = points.slice(1).reduce((sum, q, i) => sum + (Math.abs((points[i] as Point).y - 50) < 4 && Math.abs(q.y - 50) < 4 ? Math.max(0, Math.min(q.x, 180) - Math.max((points[i] as Point).x, 20)) : 0), 0);
    expect(along).toBeLessThan(160);
  });

  it('goes into its own boxes only with its two ends', () => {
    const own = [rect([-60, 20, 65, 60]), rect([195, 20, 65, 60])];
    const { points } = found(findRoute(task({ own, to: { point: { x: 260, y: 50 }, normal: { x: 1, y: 0 }, stub: 10 } })));
    for (const box of own) for (let i = 1; i < points.length - 2; i++) expect(goesInto(box, points[i] as Point, points[i + 1] as Point), JSON.stringify(places(points))).toBe(false);
  });

  it('gives the same answer for any order of the obstacles', () => {
    const obstacles = [rect([40, 20, 20, 90]), rect([90, 0, 20, 60]), rect([140, 40, 20, 90])];
    expect(findRoute(task({ obstacles: [...obstacles].reverse() }))).toEqual(findRoute(task({ obstacles })));
  });
});

describe('against a look at every way', () => {
  const ends = (int: (a: number, b: number) => number, pick: <T>(l: readonly T[]) => T): Pick<RouteTask, 'from' | 'to'> => {
    const normals = WAYS.map(([x, y]) => ({ x, y }));
    return { from: { point: { x: int(0, 4), y: int(0, 14) }, normal: pick(normals), stub: 1 }, to: { point: { x: int(10, 14), y: int(0, 14) }, normal: pick(normals), stub: 1 } };
  };
  const stubsHit = ({ from, to, obstacles }: RouteTask): boolean => [from, to].some(({ point, normal, stub }) => obstacles.some((o) => goesInto(o, point, { x: point.x + normal.x * stub, y: point.y + normal.y * stub })));

  it('has the least cost of its lanes, and never less than the one of a finer grid, with boxes in the middle', () => {
    let [ways, none] = [0, 0];
    for (let seed = 1; seed <= 60; seed++) {
      const { int, pick } = numbersFrom(seed);
      const obstacles = Array.from({ length: int(0, 5) }, () => rect([int(2, 11), int(-1, 12), int(1, 5), int(1, 8)]));
      const own: RouteTask = { ...ends(int, pick), obstacles, others: [], gap: 1 };
      const answer = findRoute(own);
      if (stubsHit(own)) {
        expect(answer.status).toBe('none');
        continue;
      }
      const all = Array.from({ length: 41 }, (_, i) => i / 2 - 2);
      const least = leastCost(own, all, all);
      if (least === Infinity) {
        none++;
        expect(answer.status, String(seed)).toBe('none');
        continue;
      }
      ways++;
      const { cost, points } = found(answer);
      expect(cost, `${seed} ${JSON.stringify(places(points))}`).toBeGreaterThanOrEqual(least - 1e-6);
      // Between two borders there is no lane, so a finer grid can turn back a little sooner: the least is the one of these lanes.
      const [a, b] = [own.from, own.to].map(({ point, normal }) => ({ x: point.x + normal.x, y: point.y + normal.y })) as [Point, Point];
      const X = [a.x, b.x, (a.x + b.x) / 2, ...obstacles.flatMap((o) => [o.x, right(o)])];
      const Y = [a.y, b.y, (a.y + b.y) / 2, ...obstacles.flatMap((o) => [o.y, bottom(o)])];
      expect(cost, `${seed} ${JSON.stringify(places(points))}`).toBeCloseTo(leastCost(own, X, Y), 6);
    }
    expect(ways).toBeGreaterThan(40);
    expect(none).toBeGreaterThanOrEqual(0);
  });

  it('has the least cost of its own lanes when there are lines to cross', () => {
    let crossed = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { int, pick } = numbersFrom(1000 + seed);
      const obstacles = Array.from({ length: int(0, 4) }, () => rect([int(20, 110), int(-10, 120), int(10, 50), int(10, 80)]));
      // Each line has its own fraction, so that no lane goes over a line and every meeting is a real crossing.
      const others = Array.from({ length: int(1, 4) }, (_, i): Point[] => {
        const f = 0.13 + i * 0.17;
        const [x, y] = [int(20, 130) + f, int(-20, 130) + f];
        return next(int) ? [{ x, y }, { x, y: y + int(30, 120) }] : [{ x, y }, { x: x + int(30, 100), y }];
      });
      const scaled = ends(int, pick);
      const grow = (e: RouteTask['from']): RouteTask['from'] => ({ ...e, point: { x: e.point.x * 10, y: e.point.y * 10 }, stub: 6 });
      const own: RouteTask = { from: grow(scaled.from), to: grow(scaled.to), obstacles, others, gap: 7 };
      if (stubsHit(own)) continue;
      const out = ({ point, normal, stub }: RouteTask['from']): Point => ({ x: point.x + normal.x * stub, y: point.y + normal.y * stub });
      const [a, b] = [out(own.from), out(own.to)];
      const [X, Y] = [[a.x, b.x, (a.x + b.x) / 2], [a.y, b.y, (a.y + b.y) / 2]];
      for (const o of obstacles) [X.push(o.x, right(o)), Y.push(o.y, bottom(o))];
      for (const [p, q] of others as [Point, Point][]) p.x === q.x ? X.push(p.x - 7, p.x + 7) : Y.push(p.y - 7, p.y + 7);
      const tidy = (list: number[]): number[] => list.map((v) => Math.round(v * 100) / 100);
      const answer = findRoute(own);
      const least = leastCost(own, tidy(X), tidy(Y));
      if (least === Infinity) {
        expect(answer.status, String(seed)).toBe('none');
        continue;
      }
      const { cost, points, bends, crossings } = found(answer);
      expect(cost, `${seed} ${JSON.stringify(places(points))}`).toBeCloseTo(least, 3);
      expect(meetingsOf(points, others).crossings).toBe(crossings);
      if (meetingsOf([own.from.point, a], others).crossings + meetingsOf([own.to.point, b], others).crossings === 0) expect(cost, String(seed)).toBeCloseTo(lengthOf(points) - 12 + COST.bend * bends + COST.crossing * crossings, 3);
      crossed += crossings;
    }
    expect(crossed).toBeGreaterThan(20);
  });
});

const next = (int: (a: number, b: number) => number): boolean => int(0, 1) === 1;

describe('what a line shares with the others', () => {
  it('counts crossings and the length over another line', () => {
    expect(meetingsOf([spot([0, 0]), spot([50, 0]), spot([50, 50])], [[spot([20, -10]), spot([20, 10])], [spot([50, 10]), spot([50, 30])]])).toEqual({ crossings: 1, shared: 20 });
  });
});

describe('findRoutes', () => {
  const end = (x: number, y: number, dx: number, dy: number, extra = 0): ManyEnd => ({ point: { x, y }, normal: { x: dx, y: dy }, stub: 10, extra });
  const box = { x: 80, y: 20, width: 40, height: 60 };
  const froms = [end(0, 50, 1, 0), end(-20, 30, 0, -1), end(-20, 70, 0, 1, 5)];
  const tos = [end(200, 50, -1, 0), end(220, 30, 0, -1, 15), end(220, 70, 0, 1)];

  it('the first way is as cheap as the best of all the pairs', () => {
    for (const obstacles of [[], [box], [box, { x: 130, y: -40, width: 20, height: 100 }]]) {
      const costs = froms.flatMap((from) => tos.flatMap((to) => {
        const answer = findRoute({ from, to, obstacles, others: [], gap: 10 });
        return answer.status === 'found' ? [answer.cost + from.extra + to.extra + from.stub + to.stub] : [];
      }));
      const [first] = findRoutes({ froms, tos, obstacles, others: [], gap: 10, most: 1 });
      expect(first?.cost).toBeCloseTo(Math.min(...costs));
    }
  });

  it('each way goes to another end, the cheapest first, and starts and ends at its places', () => {
    const ways = findRoutes({ froms, tos, obstacles: [box], others: [], gap: 10, most: 3 });
    expect(new Set(ways.map(({ to }) => to)).size).toBe(3);
    expect(ways.map(({ cost }) => cost)).toEqual(ways.map(({ cost }) => cost).sort((a, b) => a - b));
    for (const { points, from, to } of ways) {
      expect(points[0]).toEqual(froms[from]?.point);
      expect(points.at(-1)).toEqual(tos[to]?.point);
    }
  });

  it('gives nothing when every way costs too much or is closed', () => {
    expect(findRoutes({ froms, tos, obstacles: [], others: [], gap: 10, most: 3, under: 50 })).toEqual([]);
    expect(findRoutes({ froms: [end(0, 50, 1, 0)], tos, obstacles: [{ x: 5, y: 40, width: 30, height: 20 }], others: [], gap: 10, most: 3 })).toEqual([]);
  });

  it('takes a longer way to keep off a place beside a box', () => {
    const [from, to] = [froms.slice(0, 1), tos.slice(0, 1)];
    const room = { x: 60, y: 45, width: 80, height: 10 };
    expect(findRoutes({ froms: from, tos: to, obstacles: [], others: [], gap: 10, most: 1 })[0]?.points).toHaveLength(2);
    const [way] = findRoutes({ froms: from, tos: to, obstacles: [], own: [{ x: 60, y: 46, width: 80, height: 0 }, { x: 60, y: 30, width: 1, height: 1 }], others: [], gap: 10, most: 1, tight: { boxes: [room], cost: 40 } });
    expect(way?.points.length).toBeGreaterThan(2);
  });

  it('ends when a place is not a number, is not finite or has no way out', () => {
    const wrong = [end(Number.NaN, 50, 1, 0), end(0, Infinity, 1, 0), end(0, 50, 0, 0), end(0, 50, 1, 0, Number.NaN)];
    for (const one of wrong) {
      expect(findRoutes({ froms: [one], tos, obstacles: [box], others: [], gap: 10, most: 3 })).toEqual([]);
      expect(findRoutes({ froms, tos: [one], obstacles: [box], others: [], gap: 10, most: 3 })).toEqual([]);
    }
  });

  it('stops at its limit of corners', () => {
    const work = { corners: 0 };
    expect(findRoutes({ froms, tos, obstacles: [box], others: [], gap: 10, most: 3, limit: 2, work })).toEqual([]);
    expect(work.corners).toBe(3);
  });

  it('keeps off a line that it would go beside', () => {
    const along = [[{ x: 20, y: 50 }, { x: 180, y: 50 }]];
    const [way] = findRoutes({ froms: froms.slice(0, 1), tos: tos.slice(0, 1), obstacles: [], others: along, gap: 10, most: 1, shared: 30 });
    const longest = way?.points.slice(1).reduce((most, p, i) => { const q = way.points[i]; return q && p.y === q.y && Math.abs(p.x - q.x) > most.long ? { long: Math.abs(p.x - q.x), y: p.y } : most; }, { long: 0, y: 50 });
    expect(Math.abs((longest?.y ?? 50) - 50)).toBeGreaterThanOrEqual(4);
  });
});
