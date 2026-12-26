import { describe, expect, it } from 'vitest';
import type { Action } from '../model/scene/data.js';
import { readMarkup } from '../motion/markup.js';
import { renderSequence } from '../render/sequence.js';
import { SequenceSpecSchema, type SequenceSpec } from '../specs/sequence.js';
import { legsOf, pieceFinder } from './find.js';
import { Parts, isCaption } from './parts.js';
import type { TimedAction } from './schedule.js';
import { sceneSourceOf } from './source.js';
import type { ScenePiece } from './types.js';

/* The messages of a sequence as pieces: which one each `send` takes, and where it is in the drawing. */

const line = (index: number, from: string, to: string, path: ScenePiece['path'] = ['steps', index]): ScenePiece => ({ index, ref: { in: 'edge', index }, role: 'edge', from, to, look: {}, path, box: { x: 0, y: 0, width: 0, height: 0 }, rest: {} });
const timed = (action: Action, beginMs = 0): TimedAction => ({ action, step: 0, path: [0], startMs: beginMs, beginMs, endMs: beginMs + 1, overMs: 1, everyMs: 1 });
const send = (path: string[], beginMs?: number): TimedAction => timed({ do: 'send', packet: 'p', path }, beginMs);
/** The number of the message of each leg, in the order in which the actions are given; one that goes backwards has a minus. */
function takenBy(pieces: readonly ScenePiece[], actions: readonly TimedAction[]): (string | undefined)[][] {
  const legs = legsOf(actions, pieceFinder(pieces));
  return actions.map((action) => (legs.get(action) ?? []).map((leg) => leg && `${leg.reversed ? '-' : ''}${leg.piece.index}`));
}

describe('the message that a send takes', () => {
  const pieces = [line(0, 'a', 'b'), line(1, 'b', 'a'), line(2, 'a', 'b', ['steps', 2, 'steps', 0]), line(3, 'a', 'a'), line(4, 'a', 'b', ['steps', 2, 'else', 0, 'steps', 0])];

  it('is the next one between the same two, and the first again when there is no more', () => {
    expect(takenBy(pieces, Array.from({ length: 5 }, (_, i) => send(['a', 'b'], i)))).toEqual([['0'], ['2'], ['4'], ['0'], ['2']]);
  });

  it('counts by the time and not by the place in the file, which only decides between two of the same time', () => {
    expect(takenBy(pieces, [send(['a', 'b'], 900), send(['a', 'b'], 100), send(['a', 'b'], 100)])).toEqual([['4'], ['0'], ['2']]);
  });

  it('counts each direction alone, and a message to itself too', () => {
    expect(takenBy(pieces, [send(['a', 'b']), send(['b', 'a']), send(['a', 'a']), send(['b', 'a']), send(['a', 'a']), send(['a', 'b'])])).toEqual([['0'], ['1'], ['3'], ['1'], ['3'], ['2']]);
  });

  it('counts each leg of a path', () => {
    expect(takenBy(pieces, [send(['a', 'b', 'a', 'a', 'b']), send(['a', 'b'])])).toEqual([['0', '1', '3', '2'], ['4']]);
  });

  it('goes backwards only when there is none in its direction', () => {
    const answers = [line(0, 'a', 'b'), line(1, 'a', 'b')];
    expect(takenBy(answers, [send(['b', 'a']), send(['b', 'a']), send(['a', 'b'])])).toEqual([['-0'], ['-1'], ['0']]);
  });

  it('is none when nothing joins them, and the other legs keep theirs', () => {
    expect(takenBy(pieces, [send(['a', 'x', 'b']), send(['x', 'a', 'b'])])).toEqual([[undefined, undefined], [undefined, '0']]);
    expect(takenBy([], [send(['a', 'b'])])).toEqual([[undefined]]);
  });

  it('takes any name', () => {
    const odd = [line(0, '__proto__', 'constructor'), line(1, '__proto__', 'constructor'), line(2, 'a","b', 'c'), line(3, 'a', 'b","c')];
    expect(takenBy(odd, [send(['__proto__', 'constructor']), send(['__proto__', 'constructor']), send(['a","b', 'c']), send(['a', 'b","c'])])).toEqual([['0'], ['1'], ['2'], ['3']]);
  });

  it('is always the first one of the connections of another diagram', () => {
    expect(takenBy([line(0, 'a', 'b', ['edges', 0]), line(1, 'a', 'b', ['edges', 1])], [send(['a', 'b']), send(['a', 'b'])])).toEqual([['0'], ['0']]);
  });

  it('is not counted by other actions', () => {
    const actions = [timed({ do: 'show', on: [{ from: 'a', to: 'b' }] }), send(['a', 'b'])];
    expect(takenBy(pieces, actions)).toEqual([[], ['0']]);
    expect(pieceFinder(pieces).of({ from: 'a', to: 'b' })?.index).toBe(0);
  });
});

const spec = (more: object = {}): SequenceSpec =>
  SequenceSpecSchema.parse({
    type: 'sequence',
    format: 3,
    participants: [{ id: 'constructor', kind: 'actor' }, { id: '__proto__', kind: 'service' }],
    steps: [
      { from: 'constructor', to: '__proto__', label: 'uno', body: 'b' },
      { block: 'loop', steps: [{ from: '__proto__', to: '__proto__' }] },
      { from: '__proto__', to: 'constructor', kind: 'reply' },
    ],
    bodies: { b: { format: 'json', text: '{}' } },
    animate: { preset: 'scene', steps: [{ actions: [{ do: 'send', packet: 'p', path: ['constructor', '__proto__'] }] }] },
    ...more,
  });

describe('the pieces of a sequence', () => {
  it('are its participants and all its messages', () => {
    expect(sceneSourceOf(spec())?.pieces.map(({ ref, role, from, to, path }) => ({ ref, role, from, to, path: path?.join('.') }))).toEqual([
      { ref: { in: 'node', id: 'constructor' }, role: 'node', path: 'participants.0' },
      { ref: { in: 'node', id: '__proto__' }, role: 'node', path: 'participants.1' },
      { ref: { in: 'edge', index: 0 }, role: 'edge', from: 'constructor', to: '__proto__', path: 'steps.0' },
      { ref: { in: 'edge', index: 1 }, role: 'edge', from: '__proto__', to: '__proto__', path: 'steps.1.steps.0' },
      { ref: { in: 'edge', index: 2 }, role: 'edge', from: '__proto__', to: 'constructor', path: 'steps.2' },
    ]);
  });

  it('are none before format 3', () => {
    expect(sceneSourceOf(spec({ format: 2 }))?.pieces ?? []).toEqual([]);
  });

  it('have each one its group in the drawing', async () => {
    const { svg } = await renderSequence(spec());
    const root = readMarkup(svg).children.find((child) => typeof child !== 'string');
    if (!root || typeof root === 'string') throw new Error('no drawing');
    const parts = new Parts(root);
    for (const { ref, path } of sceneSourceOf(spec())?.pieces ?? []) {
      if (ref.in === 'edge') expect(parts.line(ref.index)?.group).toBeDefined();
      else {
        expect(parts.box(ref.in, ref.id)).toBeDefined();
        expect(parts.life(path?.join('.') ?? '')).toBeDefined();
      }
    }
    expect(parts.line(0)?.labels).toHaveLength(1);
    expect(parts.line(1)?.labels).toHaveLength(0);
    expect(parts.line(3)).toBeUndefined();
    const actor = parts.box('node', 'constructor');
    expect(actor && isCaption(actor)).toBe(true);
    const { parent, line: last } = parts.lastLine ?? {};
    expect(last && parent?.children.includes(last)).toBe(true);
    expect(last?.open).toContain('data-path="steps.2"');
  });
});
