import type { ElkNode } from '@openedges/elk-layout';
import { afterEach, describe, expect, it } from 'vitest';
import { failureOf, isTooDeep } from '../failure.js';
import { serverTexts } from '../i18n/server.js';
import { nodeElk, useLayoutWorker } from './node-elk.js';

let release: (() => void) | undefined;
afterEach(() => release?.());

describe('ELK in a worker thread', () => {
  it('lays out a graph', async () => {
    release = useLayoutWorker();
    const out = await nodeElk({ id: 'root', children: [{ id: 'a', width: 10, height: 10 }] });
    expect(out.children?.[0]).toMatchObject({ id: 'a', width: 10, height: 10 });
  });

  it('gives the layout of the main thread', async () => {
    const graph = { id: 'root', children: ['a', 'b', 'c'].map((id) => ({ id, width: 80, height: 40 })), edges: [{ id: 'e', sources: ['a'], targets: ['b'] }, { id: 'f', sources: ['a'], targets: ['c'] }] };
    const here = await nodeElk(graph);
    release = useLayoutWorker();
    expect(await nodeElk(graph)).toEqual(here);
  });

  it('rejects with the error of ELK instead of leaving the drawing waiting', async () => {
    release = useLayoutWorker();
    const broken = nodeElk({ id: 'root', children: [{ id: 'a' }], edges: [{ id: 'e', sources: ['a'], targets: ['missing'] }] });
    await expect(broken).rejects.toBeInstanceOf(Error);
  });

  it('says in the language of the person that a graph broke ELK, on both threads', async () => {
    const breaks = async (): Promise<void> => {
      await expect(nodeElk({ id: 'root', layoutOptions: { 'elk.algorithm': 'nope' }, children: [{ id: 'a', width: 10, height: 10 }] })).rejects.toThrow(serverTexts().render.layoutStopped);
    };
    await breaks();
    release = useLayoutWorker();
    await breaks();
  });

  it('says that the diagram nests too deep, on both threads, and draws the next one', async () => {
    const deep = (levels: number): ElkNode => {
      let node: ElkNode = { id: 'leaf', width: 10, height: 10 };
      for (let i = 0; i < levels; i++) node = { id: `g${i}`, children: [node] };
      return { id: 'root', layoutOptions: { 'elk.hierarchyHandling': 'INCLUDE_CHILDREN' }, children: [node] };
    };
    const draws = async (): Promise<void> => {
      // Here the stack of JavaScript ends, when it writes or copies the graph: rust-elk.test.ts ends that of Rust.
      for (const levels of [2_000, 20_000]) {
        const failed: unknown = await nodeElk(deep(levels)).catch((err: unknown) => err);
        expect(failureOf(failed)).toEqual({ status: 422, error: serverTexts().live.tooDeep });
        expect((await nodeElk({ id: 'root', children: [{ id: 'a', width: 10, height: 10 }] })).children).toHaveLength(1);
      }
    };
    await draws();
    release = useLayoutWorker();
    await draws();
  });

  it('keeps a stack overflow recognizable after it crosses the worker boundary', () => {
    const crossed: unknown = structuredClone(new RangeError('Maximum call stack size exceeded'));
    expect(isTooDeep(crossed)).toBe(true);
    expect(failureOf(crossed)).toEqual({ status: 422, error: serverTexts().live.tooDeep });
  });
});
