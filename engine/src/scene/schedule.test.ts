import { describe, expect, it } from 'vitest';
import { MOTION_MAX_FRAMES, frameLoop, frameTimes } from '../motion-encode/loop.js';
import { applyMotion, timelineDurationMs } from '../motion/apply.js';
import { motionOptionsOf } from '../motion/options.js';
import { parseOak } from '../dsl/index.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';
import { buildScene, sceneSourceOf } from './index.js';

/* How long the round is, and what it does to the times that the person writes for what never stops. */

interface Played {
  totalMs: number;
  /** The times of what never stops, as they are drawn. */
  every: number[];
  own: number[];
  css: string;
}

async function played(text: string): Promise<Played> {
  const { spec } = readDiagram(parseOak(text).data);
  const { svg } = await renderDiagram(spec);
  const options = motionOptionsOf(spec, { hover: false });
  const source = sceneSourceOf(spec);
  if (!source) throw new Error('no scene');
  const { totalMs, cargo, loops } = buildScene(svg, source, options.preset);
  expect(timelineDurationMs(svg, options)).toBe(totalMs);
  return { totalMs, every: cargo.map(({ everyMs }) => everyMs), own: loops.map(({ periodMs }) => periodMs), css: applyMotion(svg, options) };
}

const motion = (name: string, ms: number): string => `motion ${name} ${ms}ms\n  at 0% [scale: 1]\n  at 50% [scale: 1.1]\n  at 100% [scale: 1]`;
/** One connection, which is busy with its packets. */
const carried = (attributes: string): string => `flow right format 2\npacket p\na "A"\nb "B"\na -> b [carry: p${attributes}]`;
/** A box that moves, and a connection with the dashes of always. */
const beating = (ms: number, line = ''): string => `flow right format 2\n${motion('m', ms)}\na "A" [motion: m]\nb "B"\na -> b${line}`;

describe('a written time without steps', () => {
  it.each([
    [', every: 3s', 3000, 3000],
    [', every: 1500ms', 1500, 3000],
    [', every: 2400ms', 2400, 2400],
    ['', 1200, 2400],
    [', every: 700ms', 700, 2100],
    [', every: 60s', 60_000, 60_000],
  ])('a packet%s is the one that is seen', async (attributes, ms, totalMs) => {
    const scene = await played(carried(attributes));
    expect([scene.every, scene.totalMs]).toEqual([[ms], totalMs]);
  });

  it.each([
    [600, 3000],
    [1200, 6000],
    [1500, 3000],
    [2400, 12_000],
    [1700, 17_000],
  ])('an animation of %i ms goes on as it is, and the dashes of the others too', async (ms, totalMs) => {
    const scene = await played(beating(ms));
    expect([scene.own, scene.totalMs]).toEqual([[ms], totalMs]);
    expect(scene.css).toContain(` ${ms}ms linear infinite both`);
  });

  it('waits for slow dashes, and for none when no line has them', async () => {
    expect((await played(beating(1500, ' [speed: slow]'))).totalMs).toBe(6000);
    expect((await played(beating(2400, ' [motion: dashes]'))).totalMs).toBe(2400);
    expect((await played(`${beating(2400)}\nanimate scene`)).totalMs).toBe(2400);
  });

  it.each([
    ['a sequence', 'sequence', 'actor a "A"\nactor b "B"\na -> b : Hola', 12_000],
    ['a sequence without messages', 'sequence', 'actor a "A"\nactor b "B"', 2400],
    ['a mind map', 'mindmap', 'root "Raíz"\n  "Uno"', 2400],
    ['a gitgraph', 'gitgraph', 'commit "a"\ncommit "b"', 2400],
  ])('waits for the dashes of %s only when it has some', async (_name, type, body, ms) => {
    const { own, totalMs } = await played(`${type} format 2\n${motion('m', 2400)}\n${body}\nshape s rect "S" [width: 80, height: 40, motion: m] @ 0,300`);
    expect([own, totalMs]).toEqual([[2400], ms]);
  });

  it('does not wait for dashes in connections that are still, nor takes the speed of a packet for the one of some dashes', async () => {
    expect((await played(beating(2400, ' [motion: none]'))).totalMs).toBe(2400);
    const { every, totalMs } = await played(`${carried(', every: 3s, speed: slow')}\nc "C"\nb -> c`);
    expect([every, totalMs]).toEqual([[3000], 3000]);
    expect((await played(`${carried(', speed: slow')}\nanimate pulse 900ms`)).totalMs).toBe(1350);
  });

  it('keeps several times in the first round where they meet', async () => {
    const { every, own, totalMs } = await played(`flow right format 2\npacket p\n${motion('m', 900)}\na "A" [motion: m]\nb "B"\na -> b [carry: p]`);
    expect([every, own, totalMs]).toEqual([[1200], [900], 3600]);
  });

  it('is a whole number of frames, and an odd time only changes in less than a millisecond', async () => {
    const { every, totalMs } = await played(carried(', every: 1234ms'));
    expect(totalMs).toBe(3700);
    expect(Math.abs((every[0] ?? 0) - 1234)).toBeLessThan(1);
  });

  it('changes them a little when they would meet too late, and the file never has more frames than any other', async () => {
    const { every, own, totalMs } = await played(`flow right format 2\npacket p\n${motion('m', 1100)}\na "A" [motion: m]\nb "B"\nc "C"\na -> b [carry: p, every: 1700ms]\nb -> c`);
    expect(Math.abs((every[0] ?? 0) / 1700 - 1)).toBeLessThanOrEqual(0.02);
    expect(Math.abs((own[0] ?? 0) / 1100 - 1)).toBeLessThanOrEqual(0.02);
    for (const ms of [...every, ...own, 1000]) expect(totalMs / ms).toBeCloseTo(Math.round(totalMs / ms), 6);
    expect(frameTimes(frameLoop(totalMs, { scene: true })).length).toBeLessThanOrEqual(MOTION_MAX_FRAMES);
  });

  it.each([
    [10, 15, 30],
    [8, 12, 24],
    [8, 10, 40],
    [15, 20, 60],
    [10, 12, 60],
  ])('waits longer for two times of %i s and %i s, with no more frames than any other', async (first, second, seconds) => {
    const { every, totalMs } = await played(`flow right format 2\npacket p\na "A"\nb "B"\nc "C"\na -> b [carry: p, every: ${first}s]\nb -> c [carry: p, every: ${second}s]`);
    expect([every, totalMs]).toEqual([[first * 1000, second * 1000], seconds * 1000]);
    expect(frameTimes(frameLoop(totalMs, { scene: true })).length).toBeLessThanOrEqual(MOTION_MAX_FRAMES);
  });

  it.each([
    ['animate 8s', 8000],
    ['animate scene 8s', 8000],
    ['animate scene 1s', 3000],
    ['animate build 2s', 3000],
  ])('gives way to `%s`, which is never shorter than its slowest packet', async (animate, ms) => {
    const { every, totalMs } = await played(`${carried(', every: 3s')}\n${animate}`);
    expect([every, totalMs]).toEqual([[ms === 8000 ? 8000 / 3 : 3000], ms]);
  });

  it('keeps a written length of less than two seconds, and the dashes of always fit in one that they do not', async () => {
    expect((await played(`${carried(', every: 500ms')}\nanimate scene 1s`)).totalMs).toBe(1000);
    const { totalMs, css } = await played(`${carried(', every: 500ms')}\nc "C"\nb -> c [speed: slow]\nanimate 2500ms`);
    expect(totalMs).toBe(2500);
    expect(css).toContain('.oak-animated :is(.oak-edge:not([data-motion])>path:not(.oak-march),.sq-line,.g-dep){animation-duration:833.3333ms!important}');
    expect(css).toContain('.oak-animated .oak-edge[data-speed="slow"]:not([data-motion])>path:not(.oak-march){animation-duration:2500ms!important}');
  });

  it('gives way to a written length of the whole with several times', async () => {
    const late = await played(`flow right format 2\npacket p\n${motion('m', 1100)}\na "A" [motion: m]\nb "B"\na -> b [carry: p, every: 1700ms]\nanimate scene 5s`);
    expect([late.every, late.own, late.totalMs]).toEqual([[5000 / 3], [1000], 5000]);
  });
});

describe('a written time in a pulse', () => {
  it.each([
    ['', 1200, 3600],
    [', every: 600ms', 600, 1800],
    [', every: 3s', 3000, 9000],
  ])('a packet%s is the one that is seen, in whole turns of the pulse', async (attributes, ms, totalMs) => {
    const scene = await played(`${carried(attributes)}\nanimate pulse`);
    expect([scene.every, scene.totalMs]).toEqual([[ms], totalMs]);
  });

  it('gives way to a written length of the whole', async () => {
    const { every, totalMs } = await played(`${carried(', every: 1s')}\nanimate pulse 4s`);
    expect([every, totalMs]).toEqual([[4050 / 4], 4050]);
  });
});

describe('the rule that the docs give for times that do not meet', () => {
  /** How much each time changes, and the round. */
  const met = async (...times: number[]): Promise<{ totalMs: number; most: number }> => {
    const ids = times.map((_, i) => `n${i}`);
    const lines = times.map((ms, i) => `${ids[i]} -> z [carry: p, every: ${ms}ms]`);
    const { every, totalMs } = await played(`flow right format 2\npacket p\nz "Z"\n${ids.map((id) => `${id} "${id}"`).join('\n')}\n${lines.join('\n')}`);
    return { totalMs, most: Math.max(...times.map((ms, i) => Math.abs((every[i] ?? 0) / ms - 1))) };
  };

  it.each([
    { times: [1700, 1800], fromS: 0, untilS: 20 },
    { times: [2000, 2100], fromS: 20, untilS: 40 },
    { times: [3000, 7100, 8300], fromS: 40, untilS: 60 },
  ])('changes $times by 2 % at most, in a round of $untilS seconds at most', async ({ times, fromS, untilS }) => {
    const { totalMs, most } = await met(...times);
    expect(most).toBeGreaterThan(0.001);
    expect(most).toBeLessThanOrEqual(0.02);
    expect(totalMs).toBeGreaterThan(fromS * 1000);
    expect(totalMs).toBeLessThanOrEqual(untilS * 1000);
  });

  it('changes them more when 60 seconds are not enough', async () => {
    const { totalMs, most } = await met(7000, 11_000, 13_000);
    expect([totalMs, most]).toEqual([54_000, expect.closeTo(0.0385, 4)]);
  });
});

it('the steps keep their times, and what never stops fits in them', async () => {
  const { every, totalMs } = await played(`${carried('')}\nanimate scene\n  step : "Uno" hold 2100ms\n  step hold 2s\n    set b [fill: green]`);
  expect([every, totalMs]).toEqual([[4100 / 3], 4100]);
});
