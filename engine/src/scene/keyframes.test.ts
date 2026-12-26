import { describe, expect, it } from 'vitest';
import { groupOf } from '../motion/markup.js';
import { pointsBetween } from './join.js';
import { Rules, keyframesOf } from './keyframes.js';
import type { Move } from './moves.js';

describe('the frames of a property', () => {
  it('writes the curve that arrives to a point in the frame before it', () => {
    const css = keyframesOf('k', { totalMs: 1000, points: [{ atMs: 0, value: 'x:0' }, { atMs: 500, value: 'x:1', ease: 'smooth' }, { atMs: 1000, value: 'x:2', ease: 'linear' }] });
    expect(css).toMatch(/^@keyframes k\{0%\{x:0;animation-timing-function:cubic-bezier\([^)]+\)\}50%\{x:1\}100%\{x:2\}\}$/);
  });

  it('holds the last value until a jump', () => {
    expect(keyframesOf('k', { totalMs: 1000, points: [{ atMs: 0, value: 'x:0' }, { atMs: 500, value: 'x:1', ease: 'jump' }] })).toBe('@keyframes k{0%{x:0;animation-timing-function:step-end}50%{x:1}100%{x:1}}');
  });

  it('keeps apart two points of the same instant', () => {
    const css = keyframesOf('k', { totalMs: 1000, points: [{ atMs: 0, value: 'x:0' }, { atMs: 500, value: 'x:1', ease: 'linear' }, { atMs: 500, value: 'x:5', ease: 'jump' }, { atMs: 1000, value: 'x:5' }] });
    expect(css).toContain('49.9999%{x:1;animation-timing-function:step-end}50%{x:5}');
  });
});

describe('the rules of a drawing', () => {
  const channel = { totalMs: 1000, points: [{ atMs: 0, value: 'x:0' }, { atMs: 1000, value: 'x:1' }] };

  it('shares frames and rules between elements that do the same', () => {
    const rules = new Rules(true);
    const [a, b] = [groupOf('a', []), groupOf('b', [])];
    for (const el of [a, b]) rules.add(el, [channel]);
    expect(rules.write()).toMatch(/^@keyframes oaks-k0\{[^@]*\}:is\(#oak,\.oaks-0\)\{animation:oaks-k0 1000ms linear infinite both\}$/);
    expect([a.open, b.open]).toEqual(['<g class="a oaks-0">', '<g class="b oaks-0">']);
  });

  it('plays once when the round does, unless it always goes on', () => {
    const rules = new Rules(false, 'own');
    const el = groupOf('a', []);
    rules.add(el, [channel]);
    rules.add(el, [{ ...channel, delayMs: -300 }], true);
    expect(rules.write()).toContain('{animation:own-k0 1000ms linear 1 both,own-k0 1000ms linear -300ms infinite both}');
  });

  it('shows a value that is the same in the whole round', () => {
    const rules = new Rules(true);
    rules.add(groupOf('a', []), [{ totalMs: 1000, points: [{ atMs: 0, value: 'opacity:0.34' }] }]);
    expect(rules.write()).toContain('0%{opacity:0.34}100%{opacity:0.34}');
  });
});

describe('several moves in one declaration', () => {
  const move = (totalMs: number, ...points: [number, number][]): Move => ({ totalMs, always: true, points: points.map(([atMs, value]) => ({ atMs, value, ease: 'linear' })) });
  const text = (seen: readonly unknown[]): string => seen.join('/');

  it('has a point where any of them has one', () => {
    expect(pointsBetween([move(100, [0, 0], [100, 10]), move(100, [0, 0], [50, 4], [100, 0])], [0, 0], text)?.points.map(({ atMs, value }) => [atMs, value])).toEqual([[0, '0/0'], [50, '5/4'], [100, '10/0']]);
  });

  it('repeats the one that is shorter', () => {
    expect(pointsBetween([move(200, [0, 0], [200, 2]), move(100, [0, 0], [50, 1], [100, 0])], [0, 0], text)?.points.map(({ value }) => value)).toEqual(['0/0', '0.5/1', '1/0', '1.5/1', '2/0']);
  });

  it('is nothing when all the time it is as in the drawing', () => {
    expect(pointsBetween([move(100, [0, 3], [100, 3])], [3], text)).toBeUndefined();
    expect(pointsBetween([undefined], [3], text)).toBeUndefined();
    expect(pointsBetween([move(100, [0, 4], [100, 4])], [3], text)).toBeDefined();
  });
});
