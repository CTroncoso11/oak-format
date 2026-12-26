import { describe, expect, it } from 'vitest';
import type { Action } from '../model/scene/data.js';
import { actionMs, presetIn, stepMs } from './timing.js';

const MOTIONS = { latido: { durationMs: 600, frames: [{ at: 0, scale: 1 }] } };

describe('how long an action lasts', () => {
  it.each<[Action, number]>([
    [{ do: 'send', packet: 'p', path: ['a', 'b', 'c'] }, 1800],
    [{ do: 'send', packet: 'p', path: ['a', 'b'], delayMs: 50, count: 3, overMs: 1000 }, 1450],
    [{ do: 'send', packet: 'p', path: ['a', 'b'], count: 2, everyMs: 10 }, 910],
    [{ do: 'play', motion: 'latido', on: 'a', times: 3, delayMs: 5 }, 1805],
    [{ do: 'play', motion: 'nada', on: 'a' }, 0],
    [{ do: 'play', motion: 'nada', on: 'a', overMs: 300 }, 300],
    [{ do: 'set', on: 'a', look: {} }, 250],
    [{ do: 'show', on: ['a'], delayMs: 100 }, 500],
  ])('%j', (action, ms) => {
    expect(actionMs(action, MOTIONS)).toBe(ms);
  });
});

describe('how long a step lasts', () => {
  it('is until its last action ends, or its hold when it is longer', () => {
    const first: Action = {
      do: 'send', packet: 'pedido', path: ['app', 'api'], overMs: 1000,
      then: [{ do: 'play', motion: 'latido', on: 'api' }, { do: 'send', packet: 'pedido', path: ['api', 'db'], overMs: 800, then: [{ do: 'set', on: 'db', look: { fill: '#e3f4e1' }, overMs: 300 }] }],
    };
    expect(stepMs({ actions: [first] }, MOTIONS)).toBe(2100);
    expect(stepMs({ actions: [{ do: 'send', packet: 'recibo', path: ['db', 'api', 'app'] }], holdMs: 2000 }, MOTIONS)).toBe(2000);
  });

  it('without actions is the one of always', () => {
    expect([{ ids: ['a'] }, { ids: ['a'], label: 'A' }, { ids: ['a'], holdMs: 10 }].map((step) => stepMs(step))).toEqual([1700, 2600, 10]);
  });
});

it('plays scene when there are actions and no preset', () => {
  const steps = [{ actions: [{ do: 'hide' as const, on: ['a'] }] }];
  expect(presetIn({ steps })).toBe('scene');
  expect(presetIn({ steps, preset: 'build' })).toBe('build');
  expect(presetIn({ steps: [{ ids: ['a'] }] })).toBeUndefined();
  expect(presetIn(undefined)).toBeUndefined();
});
