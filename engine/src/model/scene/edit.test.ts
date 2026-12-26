import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../model.js';
import { actionAt, dropActions, dropFromSteps, indentAction, insertAction, removeAction, replaceAction } from './edit.js';

const act = (name: string, ...then: JsonObject[]): JsonObject => ({ do: 'play', motion: name, on: 'x', ...(then.length > 0 ? { then } : {}) });
/** a, b (b1, b2 (b21)), c */
const LIST = [act('a'), act('b', act('b1'), act('b2', act('b21'))), act('c')];

describe('edits of a list of actions', () => {
  it('finds an action by its path', () => {
    expect(actionAt(LIST, [1, 1, 0])).toEqual(act('b21'));
    for (const none of [[], [3], [0, 0], [1, 2]]) expect(actionAt(LIST, none)).toBeUndefined();
  });

  it('puts one in any place, also after the last one and under one that had none', () => {
    expect(insertAction(LIST, [0], act('n'))?.map(({ motion }) => motion)).toEqual(['n', 'a', 'b', 'c']);
    expect(insertAction(LIST, [3], act('n'))?.at(-1)).toEqual(act('n'));
    expect(insertAction(LIST, [0, 0], act('n'))?.[0]).toEqual(act('a', act('n')));
    for (const none of [[], [4], [0, 1], [9, 0]]) expect(insertAction(LIST, none, act('n'))).toBeUndefined();
    expect(LIST[0]).toEqual(act('a'));
  });

  it('replaces and takes out, with what is under it or leaving it', () => {
    expect(replaceAction(LIST, [1, 0], act('n'))?.[1]).toEqual(act('b', act('n'), act('b2', act('b21'))));
    expect(removeAction(LIST, [1])).toEqual([act('a'), act('c')]);
    expect(removeAction(LIST, [1], true)).toEqual([act('a'), act('b1'), act('b2', act('b21')), act('c')]);
    expect(removeAction(LIST, [1, 1, 0])?.[1]).toEqual(act('b', act('b1'), act('b2')));
    expect(removeAction(LIST, [7])).toBeUndefined();
  });

  it('indents under the one above, and out right after the one that had it', () => {
    expect(indentAction(LIST, [2], 1)).toEqual({ path: [1, 2], actions: [act('a'), act('b', act('b1'), act('b2', act('b21')), act('c'))] });
    expect(indentAction(LIST, [1, 1], 1)).toEqual({ path: [1, 0, 0], actions: [act('a'), act('b', act('b1', act('b2', act('b21')))), act('c')] });
    expect(indentAction(LIST, [1, 0], -1)).toEqual({ path: [2], actions: [act('a'), act('b', act('b2', act('b21'))), act('b1'), act('c')] });
    expect(indentAction(LIST, [1, 1, 0], -1)?.path).toEqual([1, 2]);
    for (const [path, by] of [[[0], 1], [[1, 0], 1], [[2], -1], [[5], 1]] as const) expect(indentAction(LIST, path, by)).toBeUndefined();
  });

  it('drops some at any depth, lifts what they had, and takes away the steps left empty', () => {
    const gone = ({ motion }: JsonObject): boolean => motion === 'b' || motion === 'b2';
    expect(dropActions(LIST, gone)).toEqual([act('a'), act('b1'), act('b21'), act('c')]);
    const steps: JsonObject[] = [{ actions: [act('b')] }, { label: 'Queda', actions: [act('b')] }, { ids: ['x'], actions: [act('b')] }, { ids: ['y'] }, { actions: LIST }];
    expect(dropFromSteps(steps, gone)).toEqual([{ label: 'Queda' }, { ids: ['x'] }, { ids: ['y'] }, { actions: [act('a'), act('b1'), act('b21'), act('c')] }]);
  });
});
