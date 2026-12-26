import { deepGraphText } from '@engine/test-utils/deep-graph';
import type { ElkNode } from '@openedges/elk-layout';
import { readFileSync } from 'node:fs';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { ELK_WASM } from '../build/engine.ts';
import { layout } from '../src/elk.ts';
import { NOT_LOADED } from '../src/protocol.ts';

const WASM = 'https://cdn.test/elk.wasm';

const pair = (): ElkNode => ({
  id: 'root',
  layoutOptions: { 'elk.algorithm': 'layered', 'elk.direction': 'RIGHT' },
  children: [{ id: 'a', width: 80, height: 40 }, { id: 'b', width: 80, height: 40 }],
  edges: [{ id: 'e', sources: ['a'], targets: ['b'] }],
});

describe('the layout engine', () => {
  test('in a browser, a file that is not there, or another thing in its place, does not load, and the next try works', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch');
    onTestFinished(() => void vi.restoreAllMocks());
    vi.spyOn(process, 'getBuiltinModule').mockReturnValue(undefined);
    const page = new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } });
    for (const answer of [page, new Response('', { status: 404 })]) {
      fetched.mockResolvedValueOnce(answer);
      await expect(layout(pair(), WASM)).rejects.toThrow(NOT_LOADED);
    }
    fetched.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(layout(pair(), WASM)).rejects.toThrow(NOT_LOADED);
    fetched.mockResolvedValueOnce(new Response(readFileSync(ELK_WASM), { headers: { 'Content-Type': 'application/wasm' } }));
    expect((await layout(pair(), WASM)).children?.map(({ x = -1 }) => x >= 0)).toEqual([true, true]);
  });

  test('a graph that breaks the engine does not break the next ones', async () => {
    onTestFinished(() => void vi.restoreAllMocks());
    const written = vi.spyOn(JSON, 'stringify');
    const good = await layout(pair(), WASM);
    for (let time = 0; time < 3; time++) {
      written.mockReturnValueOnce(deepGraphText());
      const [broken, next] = await Promise.allSettled([layout(pair(), WASM), layout(pair(), WASM)]);
      expect(broken).toMatchObject({ status: 'rejected', reason: expect.any(RangeError) });
      expect(next).toEqual({ status: 'fulfilled', value: good });
    }
  });
});
