import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../model.js';
import type { ShowAction } from './data.js';
import { isPieceSequence, pieceIndex } from './targets.js';
import { actionKeys, walkActions, walkJsonActions } from './walk.js';

const flow: JsonObject = {
  type: 'flow',
  nodes: [{ id: 'a' }, { id: 'b' }],
  lanes: [{ id: 'carril', nodes: ['a'] }, { id: 'b', nodes: [] }],
  edges: [{ from: 'b', to: 'a', label: '1' }, { from: 'a', to: 'b', label: '2' }, { from: 'a', to: 'b', label: '3' }, { from: 'c', to: 'a' }],
  shapes: [{ id: 's', kind: 'rect' }, { id: 'f', kind: 'arrow', from: 'a', to: 's' }],
};

describe('the piece that an action names', () => {
  it('is a box before a group, and a group before a free shape', () => {
    const index = pieceIndex(flow);
    expect(index.ids).toEqual(['a', 'b', 'carril', 's', 'f']);
    expect(index.piece('b')).toMatchObject({ role: 'node', path: ['nodes', 1] });
    expect(index.piece('carril')).toMatchObject({ role: 'zone', path: ['lanes', 0] });
    expect(index.piece('f')?.role).toBe('arrow');
    expect(index.piece('x')).toBeUndefined();
  });

  it('is the first connection in that direction, else the first one the other way, and never a free arrow', () => {
    const index = pieceIndex(flow);
    expect(index.of({ from: 'a', to: 'b' })).toMatchObject({ role: 'edge', path: ['edges', 1] });
    expect(index.edge('a', 'c')).toMatchObject({ path: ['edges', 3], reversed: true });
    expect(index.edge('a', 's')).toBeUndefined();
  });

  it('is found at any depth', () => {
    const state = pieceIndex({ type: 'state', states: [{ id: 'p', states: [{ id: 'q' }] }], transitions: [] });
    expect(state.piece('p')?.role).toBe('node');
    expect(state.piece('q')?.path).toEqual(['states', 0, 'states', 0]);
    const arch = pieceIndex({ type: 'architecture', zones: [{ id: 'z', zones: [{ id: 'y', nodes: [{ id: 'n' }] }] }] });
    expect(arch.piece('y')).toMatchObject({ role: 'zone', path: ['zones', 0, 'zones', 0] });
    expect(arch.piece('n')?.role).toBe('node');
  });

  it('is only a free shape in a type without boxes', () => {
    expect(pieceIndex({ type: 'chart', nodes: [{ id: 'n' }], shapes: [{ id: 's', kind: 'rect' }] }).ids).toEqual(['s']);
  });
});

describe('the pieces of a sequence', () => {
  const sequence: JsonObject = {
    type: 'sequence',
    format: 3,
    participants: [{ id: 'a' }, { id: '__proto__' }],
    steps: [
      { note: 'x', over: ['a'] },
      { block: 'alt', steps: [{ from: 'a', to: '__proto__' }], else: [{ steps: [{ from: '__proto__', to: 'a' }] }] },
      { from: 'a', to: 'a' },
      { from: 'a', to: '__proto__' },
    ],
  };

  it('are its participants, and its messages with their number among all of them', () => {
    const index = pieceIndex(sequence);
    expect(index.ids).toEqual(['a', '__proto__']);
    expect(index.piece('__proto__')).toMatchObject({ role: 'node', path: ['participants', 1] });
    expect(index.edge('a', '__proto__')).toMatchObject({ role: 'edge', message: 0, path: ['steps', 1, 'steps', 0] });
    expect(index.edge('__proto__', 'a')).toMatchObject({ message: 1, path: ['steps', 1, 'else', 0, 'steps', 0] });
    expect(index.edge('a', 'a')).toMatchObject({ message: 2 });
    expect(index.edge('a', 'c')).toBeUndefined();
  });

  it('need format 3, which a page takes from its file', () => {
    const { format: _, ...page } = sequence;
    for (const other of [page, { ...sequence, format: 2 }, { ...sequence, format: '3' }]) {
      expect(isPieceSequence(other)).toBe(false);
      expect(pieceIndex(other).ids).toEqual([]);
      expect(pieceIndex(other).edge('a', 'a')).toBeUndefined();
    }
    expect(pieceIndex(page, 3).ids).toEqual(['a', '__proto__']);
    expect(isPieceSequence({ type: 'flow', format: 3 })).toBe(false);
  });
});

it('walks the actions with their place', () => {
  const last: ShowAction = { do: 'show', on: ['b'] };
  const actions = [{ do: 'hide' as const, on: ['a'], then: [] }, { do: 'hide' as const, on: ['b'], then: [last] }];
  expect(walkActions(actions).map(({ path }) => path)).toEqual([[0], [1], [1, 0]]);
  expect(walkJsonActions({ actions }).map(({ action, path }) => [action.do, actionKeys(path).join('.')])).toEqual([['hide', 'actions.0'], ['hide', 'actions.1'], ['show', 'actions.1.then.0']]);
  expect(walkJsonActions({ actions: 'x' })).toEqual([]);
});
