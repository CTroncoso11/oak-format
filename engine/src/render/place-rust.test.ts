import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEEP_ZONES, deepZones } from '../test-utils/deep-zones.js';
import type { LayoutItem } from './graph.js';
import { PlacingError, placed } from './place-rust.js';
import { contains, edgeOf, first, last, onBorder } from './test-helpers.js';

const leaf = (id: string, width = 100, height = 40): LayoutItem => ({ kind: 'leaf', id, width, height });
const sizeOf = ({ width, height }: { width: number; height: number }) => ({ width, height });
const place = (items: LayoutItem[], edges: Parameters<typeof placed>[1], direction: 'right' | 'down' = 'right') => placed(items, edges, direction, sizeOf, {});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('the places in Rust', () => {
  it('has nothing to place', async () => {
    expect((await place([], [])).boxes.size).toBe(0);
  });

  it.each(['right', 'down'] as const)('joins a line to a zone at its border, from outside and from inside, when it goes %s', async (direction) => {
    const items: LayoutItem[] = [leaf('out'), { kind: 'group', id: 'zone', padTop: 34, children: [leaf('a'), leaf('b')] }, leaf('end')];
    const edges = [['out', 'zone'], ['a', 'b'], ['zone', 'end'], ['b', 'zone'], ['zone', 'zone']].map(([from = '', to = ''], n) => ({ id: `e${n}`, from, to }));
    const { boxes, edges: lines } = await place(items, edges, direction);
    const box = (id: string) => boxes.get(id) ?? { x: 0, y: 0, width: 0, height: 0 };
    for (const id of ['a', 'b']) expect(contains(box('zone'), box(id))).toBe(true);
    for (const e of edges) {
      const { points } = edgeOf(lines, e.id);
      expect(onBorder(first(points), box(e.from), 1), e.id).toBe(true);
      // One from inside ends under the head of the zone.
      const head = { ...box(e.to), height: 34 - 8 };
      expect(onBorder(last(points), box(e.to), 1) || (e.to === 'zone' && onBorder(last(points), head, 1)), e.id).toBe(true);
    }
  });

  it('puts a line at its port, and the boxes where it is straight', async () => {
    const edges = [{ id: 'e', from: 'a', to: 'b', exit: 'right' as const, exitAt: 0.9, enter: 'left' as const, enterAt: 0.1 }];
    const { boxes, edges: lines } = await place([leaf('a', 100, 200), leaf('b', 100, 200)], edges);
    const { points } = edgeOf(lines, 'e');
    expect(points).toHaveLength(2);
    expect(first(points).y - (boxes.get('a')?.y ?? 0)).toBe(180);
    expect(last(points).y - (boxes.get('b')?.y ?? 0)).toBe(20);
  });

  it('draws a graph that is very deep or says so, as the computer can, and places the next one', async () => {
    const answer = await place(deepZones(DEEP_ZONES), []).catch((error: unknown) => error);
    if (answer instanceof Error) expect(answer).toBeInstanceOf(PlacingError);
    else expect(answer).toMatchObject({ boxes: { size: DEEP_ZONES + 1 } });
    expect((await place([leaf('a')], [])).boxes.size).toBe(1);
  });

  it('says so when the module stops, and places the next one with a new module', async () => {
    vi.resetModules();
    const { Instance, instantiate } = WebAssembly;
    const stops = async (bytes: BufferSource) => {
      const { instance, module } = await instantiate(bytes);
      return { module, instance: { exports: { ...instance.exports, place: () => { throw new RangeError('no more room'); } } } };
    };
    vi.stubGlobal('WebAssembly', { Instance, instantiate: stops });
    const fresh = await import('./place-rust.js');
    const one = () => fresh.placed([leaf('a')], [], 'right', sizeOf, {});
    await expect(one()).rejects.toMatchObject({ isLoaded: true, message: expect.stringContaining('no more room') });
    expect((await one()).boxes.size).toBe(1);
  });

  it('says so where WebAssembly is not allowed', async () => {
    vi.resetModules();
    vi.stubGlobal('WebAssembly', { instantiate: () => Promise.reject(new Error('CSP')) });
    const fresh = await import('./place-rust.js');
    await expect(fresh.placed([leaf('a')], [], 'right', sizeOf, {})).rejects.toMatchObject({ isLoaded: false, message: expect.stringContaining('CSP') });
  });
});
