import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { rustSource } from '../test-utils/rust-source.js';
import type { Box, Point } from './geometry.js';
import type { LaidEdge, LayoutEdgeIn, RouteContext, TidyRoom } from './route.js';
import { rustReady } from './rust-module.js';
import { inRust } from './tidy-rust.js';
import { SOURCE } from './rust-wasm.js';
import { Tidy } from './tidy.js';

/** Another first one looks at other drawings. */
const FIRST = Number(process.env['FIRST'] ?? 1);
const MANY = Number(process.env['MANY'] ?? 100);

const box = (x: number, y: number, width = 100, height = 60): Box => ({ x, y, width, height });
const context = (leaves: Record<string, Box>, edges: LayoutEdgeIn[]): RouteContext => ({ leaves, edges, obstacles: [], centered: [] });
const at = (x: number, y: number): Point => ({ x, y });

/** A drawing with lines that run into each other, some with a text, a port, a wide side or a turned box. */
function scene(seed: number): [RouteContext, Map<string, LaidEdge>, TidyRoom] {
  let state = seed * 7919 + 1;
  const random = (most: number): number => (state = (state * 16_807) % 2_147_483_647) % most;
  const size = 4 + random(14);
  const leaves = Object.fromEntries(Array.from({ length: size }, (_, i) => [`n${i}`, box((i % 5) * (110 + random(90)) + random(40), Math.floor(i / 5) * (80 + random(90)) + random(30), 30 + random(90), 20 + random(60))]));
  const edges = Array.from({ length: size + random(size) }, (_, i): LayoutEdgeIn => ({
    id: `e${i}`,
    from: `n${random(size)}`,
    to: `n${random(size)}`,
    ...(random(3) === 0 ? { label: { width: 20 + random(70), height: 14 } } : {}),
    ...(random(6) === 0 ? { side: 1 + random(9) } : {}),
    ...(random(9) === 0 ? { route: 'curved' as const } : {}),
    ...(random(7) === 0 ? { exit: 'right' as const, exitAt: 0.5 } : {}),
    ...(random(7) === 0 ? { enter: 'top' as const, enterAt: random(3) / 2 } : {}),
  }));
  const lines = new Map(edges.map((edge): [string, LaidEdge] => {
    const [a, b] = [leaves[edge.from] ?? box(0, 0), leaves[edge.to] ?? box(0, 0)];
    const [p, q] = [at(a.x + a.width, a.y + random(a.height + 1)), at(b.x, b.y + random(b.height + 1))];
    const middle = p.x + random(60);
    const points = random(6) === 0 ? [p, q] : [p, at(middle, p.y), at(middle, q.y), q];
    return [edge.id, { id: edge.id, points, ...(edge.label ? { label: { ...edge.label, x: middle + random(40) - 20, y: (p.y + q.y) / 2 + random(40) - 20 } } : {}) }];
  }));
  const room = random(2) === 0 ? {} : { frames: [box(-20, -20, 700, 300)], titles: [box(random(500), random(300), 90, 14)] };
  return [{ ...context(leaves, edges), centered: random(3) === 0 ? ['n0', 'n1'] : [], ...(random(3) === 0 ? { turns: { n2: { angle: 30 } } } : {}) }, lines, room];
}

/** The same one with figures, outlines and lines to places that are not there. */
function odd(seed: number): [RouteContext, Map<string, LaidEdge>, TidyRoom] {
  const [route, lines, room] = scene(seed);
  const diamond = { angle: 0, outline: [[at(0.5, 0), at(1, 0.5), at(0.5, 1), at(0, 0.5), at(0.5, 0)]] };
  const edges = route.edges.map((e, i): LayoutEdgeIn => ({ ...e, ...(i % 5 === 1 && e.label ? { clear: true as const } : {}), ...(i % 11 === 3 ? { to: 'gone' } : {}), ...(i % 7 === 5 ? { route: 'straight' as const } : {}), ...(i % 9 === 4 && e.label ? { labelAt: 0.5 } : {}) }));
  const turns = { n0: diamond, n1: { angle: 0, figure: box(0.2, 0, 0.6, 0.7) }, n2: { angle: [30, 90, 217.5][seed % 3] as number }, n3: { ...diamond, angle: 45 } };
  return [{ ...route, edges, turns }, lines, { ...room, outlines: { n1: diamond } }];
}

const plain = (lines: ReadonlyMap<string, LaidEdge> | undefined): unknown =>
  lines && [...lines.values()].map(({ id, points, label }) => [id, points.map(({ x, y }) => [x, y]), label && [label.x, label.y, label.width, label.height]]);

it('is built from the code that is in rust/', () => {
  expect(SOURCE, 'run `npm run rust`').toBe(rustSource(fileURLToPath(new URL('../../../rust', import.meta.url))));
});

describe('the lines put right in Rust', () => {
  beforeAll(rustReady);

  it.each([['plain', scene], ['odd', odd]] as const)('are the same ones, in %s drawings', (_, make) => {
    let changed = 0;
    for (let seed = FIRST; seed < FIRST + MANY; seed++) {
      const args = make(seed);
      const wanted = plain(new Tidy(...args).run());
      if (wanted !== undefined) changed++;
      const made = inRust(new Tidy(...args).drawing());
      expect(made, `seed ${seed}`).toBeDefined();
      expect(plain(made?.lines), `seed ${seed}`).toEqual(wanted);
    }
    expect(changed).toBeGreaterThan(MANY / 2);
  }, 60_000);
});

describe('without the module', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  /** The lines of a drawing, and how many times it was asked for the module, with another WebAssembly. */
  const linesWith = async (instantiate: () => Promise<unknown>): Promise<{ lines: unknown; asked: number }> => {
    vi.resetModules();
    const asked = vi.fn(instantiate);
    vi.stubGlobal('WebAssembly', { instantiate: asked });
    const [{ rustReady: ready }, { tidiedLines }] = await Promise.all([import('./rust-module.js'), import('./tidy.js')]);
    await ready();
    const lines = plain(tidiedLines(...scene(2)));
    await ready();
    return { lines, asked: asked.mock.calls.length };
  };
  const [route, laid, room] = scene(2);
  const wanted = plain(new Map([...laid, ...(new Tidy(route, laid, room).run() ?? [])]));

  it('puts the same lines right where WebAssembly is not allowed, and asks once', async () => {
    expect(await linesWith(() => Promise.reject(new Error('CSP')))).toEqual({ lines: wanted, asked: 1 });
  });

  it('goes on when the module stops, and gets a new one for the next drawing', async () => {
    const exports = { memory: { buffer: new ArrayBuffer(8_000_000) }, room: () => 0, answer: () => 0, tidy: () => { throw new Error('unreachable'); } };
    expect(await linesWith(() => Promise.resolve({ instance: { exports } }))).toEqual({ lines: wanted, asked: 2 });
  });
});
