import { describe, expect, it } from 'vitest';
import { PACKETS_ON_SCREEN_MAX } from '../model/limits.js';
import type { JsonObject } from '../model/model.js';
import { MOTION_PRESETS, type MotionPreset } from '../motion/types.js';
import { canRead, readDiagram } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';
import { HEAVIEST } from '../test-utils/heavy.js';
import { HOSTILE_TEXTS, ICON, MARK, NOT_A_NUMBER, NOT_A_TEXT, PROTOTYPE_NAMES, PULSE, everything, expectQuick, placesIn, randomFrom, withValue } from '../test-utils/hostile.js';
import { buildScene, presetIn, sceneSourceOf, type Scene } from './index.js';

/* The scene of any file that can be read: numbers that a drawing can use, in their order, and no text of the person out of its place. */

/** Draws a file and gives what makes its scene, so that only this last part is measured. */
async function sceneOf(file: unknown): Promise<((preset?: MotionPreset) => Scene) | undefined> {
  const { spec } = readDiagram(file);
  const source = sceneSourceOf(spec);
  if (!source) return undefined;
  const { svg } = await renderDiagram(spec);
  return (preset) => buildScene(svg, source, preset ?? presetIn(source.animate));
}

function wrongNumbers(value: unknown, at = ''): string[] {
  if (typeof value === 'number') return Number.isFinite(value) ? [] : [`${at} = ${value}`];
  return typeof value === 'object' && value !== null ? Object.entries(value).flatMap(([key, child]) => wrongNumbers(child, `${at}.${key}`)) : [];
}

const inOrder = (numbers: readonly number[]): boolean => numbers.every((n, i) => i === 0 || n >= (numbers[i - 1] ?? n));

/** At most so many packets at the same instant. */
function mostAtOnce(trips: Scene['trips']): number {
  const changes = trips.flatMap(({ startMs, durationMs }) => [[startMs, 1], [startMs + durationMs, -1]] as const).sort(([a, up], [b, down]) => a - b || up - down);
  let now = 0;
  return changes.reduce((most, [, change]) => Math.max(most, (now += change)), 0);
}

function expectSound(scene: Scene, what: string): void {
  expect(wrongNumbers(scene), what).toEqual([]);
  expect(scene.totalMs, what).toBeGreaterThan(0);
  expect(scene.bounds.width > 0 && scene.bounds.height > 0, what).toBe(true);
  for (const { points, piece, property } of scene.tracks) {
    const at = points.map(({ atMs }) => atMs);
    expect(inOrder(at) && at[0] === 0 && at.at(-1) === scene.totalMs, `${what}: ${piece} ${property} ${at.slice(0, 20).join()}`).toBe(true);
  }
  for (const { startMs, durationMs, way } of scene.trips) {
    expect(startMs >= 0 && durationMs > 0 && way.length > 1, what).toBe(true);
    expect(inOrder(way.map(({ at }) => at)), what).toBe(true);
  }
  for (const { travelMs, everyMs, way } of scene.cargo) expect(travelMs > 0 && everyMs > 0 && way.length > 1, what).toBe(true);
  for (const { periodMs } of scene.loops) expect(periodMs, what).toBeGreaterThan(0);
  expect(mostAtOnce(scene.trips), what).toBeLessThanOrEqual(PACKETS_ON_SCREEN_MAX);
  expect(JSON.stringify([scene.tracks, scene.loops, scene.bounds]), what).not.toContain(MARK);
}

describe('a file changed at random', () => {
  const SCENE = ['motions', 'packets', 'animate'];
  /** Without its boxes and its connections there is no drawing, and no scene. */
  const LOOKS = ['label', 'motion', 'carry', 'every', 'icon', 'dash', 'fillTo', 'fillAngle', 'radius', 'shadowX', 'shadowBlur', 'shadowOpacity'];
  const PLACES = placesIn(everything()).filter((path) => SCENE.includes(String(path[0])) || (['nodes', 'edges'].includes(String(path[0])) && LOOKS.includes(String(path[2]))));
  const VALUES: readonly unknown[] = [
    ...HOSTILE_TEXTS, ...NOT_A_TEXT, ...NOT_A_NUMBER, ...PROTOTYPE_NAMES, 0, 0.5, 1, 3, 20, 99, 100, 600, 60_000, 1e-9, 'a', 'b', 'c', 's', 'latido', 'pedido', 'marca', 'back', 'smooth', 'draw', 'grow', 'none',
    ['a', 'b', 'c'], ['c', 'a'], [4, 2], [0, 5, 1, -4], { from: 'c', to: 'b' }, { from: 'a', to: 'a' }, PULSE, ICON, [{ do: 'show', on: ['a'], with: 'grow' }], [{ do: 'set', on: 'a', look: { scale: 0, x: 1000, rotate: -3600 } }],
  ];

  it('gives a scene that can be drawn whenever it can be read', async () => {
    const random = randomFrom(4_989);
    let made = 0;
    for (let n = 0; n < 4000 && made < 600; n++) {
      let file = everything();
      for (let times = 1 + random(3); times > 0; times--) file = withValue(file, PLACES[random(PLACES.length)] ?? [], VALUES[random(VALUES.length)]);
      const data = JSON.parse(JSON.stringify(file)) as JsonObject;
      if (!canRead(data)) continue;
      const make = await sceneOf(data);
      if (!make) continue;
      made++;
      for (const preset of [undefined, ...MOTION_PRESETS]) expectSound(make(preset), `${preset ?? 'own'}: ${JSON.stringify(data)}`);
    }
    expect(made).toBeGreaterThan(200);
  });
});

describe('the heaviest file that the limits let in', () => {
  it.each(HEAVIEST)('%s', async (_name, file) => {
    const make = await sceneOf(file);
    if (!make) throw new Error('no scene');
    const scene = await expectQuick(make);
    expect(scene.tracks.length + scene.trips.length + scene.loops.length + scene.cargo.length).toBeGreaterThan(0);
    expectSound(scene, 'heavy');
    expect(JSON.stringify(scene).length).toBeLessThan(30_000_000);
  });
});
