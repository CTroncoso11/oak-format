import { describe, expect, it } from 'vitest';
import type { Box, JsonObject } from './model.js';
import { align, distribute, dropPositions, duplicateNodes, isLocked, moveNodes, moveZone, nudge } from './ops.js';

const row: JsonObject = {
  type: 'flow',
  nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
  positions: { a: { x: 0, y: 0 }, b: { x: 130, y: 10 }, c: { x: 190, y: 0 }, d: { x: 600, y: 0 } },
};
const boxes: Record<string, Box> = {
  a: { x: 0, y: 0, w: 100, h: 50 },
  b: { x: 130, y: 10, w: 100, h: 50 },
  c: { x: 190, y: 0, w: 60, h: 50 },
  d: { x: 600, y: 0, w: 100, h: 50 },
};
const pos = (doc: JsonObject): JsonObject => (doc.positions ?? {}) as JsonObject;

describe('distribute', () => {
  it('spreads the boxes between the first and last with equal gaps, snapped to the grid', () => {
    const doc = distribute(row, ['d', 'b', 'a', 'c'], 'h', boxes);
    expect(pos(doc)).toEqual({ a: { x: 0, y: 0 }, b: { x: 216, y: 10 }, c: { x: 424, y: 0 }, d: { x: 600, y: 0 } });
  });

  it('works vertically and needs three boxes', () => {
    const col: Record<string, Box> = { a: { x: 0, y: 0, w: 50, h: 40 }, b: { x: 0, y: 50, w: 50, h: 40 }, c: { x: 0, y: 300, w: 50, h: 40 } };
    expect(pos(distribute(row, ['a', 'b', 'c'], 'v', col)).b).toEqual({ x: 0, y: 152 });
    expect(distribute(row, ['a', 'b'], 'h', boxes)).toBe(row);
    expect(distribute(row, ['a', 'b', 'ghost'], 'h', boxes)).toBe(row);
  });
});

describe('locked nodes', () => {
  const locked: JsonObject = {
    type: 'architecture',
    nodes: [{ id: 'free' }, { id: 'pinned' }, { id: 'flag', locked: true }],
    zones: [{ id: 'z', nodes: [{ id: 'in' }, { id: 'in2' }] }],
    positions: { free: { x: 0, y: 0 }, pinned: { x: 300, y: 0, locked: true }, in: { x: 0, y: 200 }, in2: { x: 200, y: 200, locked: true } },
  };
  const lb: Record<string, Box> = {
    free: { x: 0, y: 0, w: 100, h: 50 },
    pinned: { x: 300, y: 0, w: 100, h: 50 },
    flag: { x: 600, y: 0, w: 100, h: 50 },
    in: { x: 0, y: 200, w: 100, h: 50 },
    in2: { x: 200, y: 200, w: 100, h: 50 },
  };

  it('reads the flag from the layout box or the node, defensively', () => {
    expect(isLocked(locked, 'pinned')).toBe(true);
    expect(isLocked(locked, 'flag')).toBe(true);
    expect(isLocked(locked, 'free')).toBe(false);
    expect(isLocked({ type: 'architecture', positions: { x: { locked: 'yes' } } }, 'x')).toBe(false);
  });

  it('keeps locked boxes out of nudge, align, distribute and zone moves', () => {
    expect(pos(nudge(locked, ['pinned', 'free'], { x: 8, y: 0 }, lb)).pinned).toEqual({ x: 300, y: 0, locked: true });
    expect(nudge(locked, ['pinned'], { x: 8, y: 0 }, lb)).toBe(locked);
    expect(align(locked, ['free', 'pinned'], 'top', lb)).toBe(locked);
    expect(distribute(locked, ['free', 'pinned', 'flag', 'in'], 'h', lb)).toBe(locked);
    const moved = pos(moveZone(locked, 'z', { x: 40, y: 0 }, lb));
    expect(moved.in).toEqual({ x: 40, y: 200 });
    expect(moved.in2).toEqual({ x: 200, y: 200, locked: true });
  });

  it('moveNodes skips locked nodes and keeps the flag of the ones it moves', () => {
    const doc: JsonObject = { ...locked, positions: { ...(locked.positions as JsonObject), free: { x: 0, y: 0, locked: false } } };
    const moved = pos(moveNodes(doc, { free: { x: 10.4, y: 20 }, pinned: { x: 999, y: 999 } }));
    expect(moved.free).toEqual({ x: 10, y: 20, locked: false });
    expect(moved.pinned).toEqual({ x: 300, y: 0, locked: true });
    expect(moveNodes(locked, { pinned: { x: 1, y: 1 } })).toBe(locked);
    expect(pos(nudge(doc, ['free'], { x: 8, y: 0 }, lb)).free).toEqual({ x: 8, y: 0, locked: false });
  });

  it('auto-layout drops only unlocked positions', () => {
    expect(dropPositions(locked).positions).toEqual({ pinned: { x: 300, y: 0, locked: true }, in2: { x: 200, y: 200, locked: true } });
    const onlyLocked = dropPositions(locked);
    expect(dropPositions(onlyLocked)).toBe(onlyLocked);
  });
});

describe('duplicate next to the original', () => {
  it('lands in the first free spot beside the node, never over another one', () => {
    const doc: JsonObject = { type: 'flow', nodes: [{ id: 'a' }, { id: 'b' }] };
    const b: Record<string, Box> = { a: { x: 0, y: 0, w: 100, h: 50 }, b: { x: 160, y: 0, w: 100, h: 50 } };
    const r = duplicateNodes(doc, ['a'], b);
    expect(r.ids).toEqual(['a-2']);
    expect(pos(r.doc)['a-2']).toEqual({ x: 0, y: 104 });
    const down = duplicateNodes({ ...doc, direction: 'down' }, ['b'], b);
    expect(pos(down.doc)['b-2']).toEqual({ x: 160, y: 104 });
  });
});
