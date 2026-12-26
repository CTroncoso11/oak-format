import { describe, expect, it } from 'vitest';
import { addComment, commentsOf, detachOrphans, editComment, onlyCommentsChanged, removeComment, replyComment, retargetRefs, setResolved, withCommentsOf } from './comments.js';
import type { JsonObject } from './model.js';

const DOC: JsonObject = { type: 'flow', nodes: [{ id: 'a' }, { id: 'b' }], edges: [], shapes: [{ id: 'nota', kind: 'rect', x: 0, y: 0 }] };
const WHEN = '2026-12-14T10:00:00.000Z';

describe('comments', () => {
  it('pins a comment on an element, a shape or a point', () => {
    const one = addComment(DOC, { at: { x: 10.4, y: 20.6 }, on: 'a', by: 'Ana', when: WHEN, text: 'Hola' });
    expect(one.id).toBe('c');
    expect(one.doc.comments).toEqual([{ id: 'c', x: 10, y: 21, on: 'a', by: 'Ana', at: WHEN, text: 'Hola' }]);
    const two = addComment(one.doc, { at: { x: 0, y: 0 }, on: 'nota', by: 'Ana', when: WHEN, text: 'Forma' });
    expect(commentsOf(two.doc)[1]).toMatchObject({ id: 'c-2', n: 2, on: 'nota' });
    const loose = addComment(DOC, { at: { x: 1, y: 2 }, on: 'fantasma', by: 'Ana', when: WHEN, text: 'x' });
    expect(commentsOf(loose.doc)[0]?.on).toBeUndefined();
  });

  it('replies, resolves, reopens, edits and deletes', () => {
    const { doc, id } = addComment(DOC, { at: { x: 0, y: 0 }, by: 'Ana', when: WHEN, text: 'Hola' });
    const replied = replyComment(doc, id, { by: 'agente', at: WHEN, text: 'Listo' });
    expect(commentsOf(replied)[0]?.replies).toEqual([{ by: 'agente', at: WHEN, text: 'Listo' }]);
    const done = setResolved(replied, id, true);
    expect(commentsOf(done)[0]?.resolved).toBe(true);
    expect(commentsOf(setResolved(done, id, false))[0]?.resolved).toBe(false);
    expect(commentsOf(editComment(doc, id, 'Otro'))[0]?.text).toBe('Otro');
    expect(removeComment(doc, id).comments).toBeUndefined();
    expect(replyComment(doc, 'nada', { by: '', at: '', text: '' })).toBe(doc);
  });

  it('detaches comments whose element is gone and follows renames', () => {
    const doc: JsonObject = { ...DOC, comments: [{ id: 'c', x: 5, y: 6, on: 'a', text: 't' }] };
    expect(detachOrphans(doc)).toBe(doc);
    const gone = detachOrphans({ ...doc, nodes: [{ id: 'b' }] });
    expect(commentsOf(gone)[0]).toMatchObject({ x: 5, y: 6, on: undefined });
    expect(commentsOf(retargetRefs(doc, 'a', 'alfa'))[0]?.on).toBe('alfa');
  });

  it('tells a comment-only change apart and keeps only the comments of a doc', () => {
    const { doc } = addComment(DOC, { at: { x: 1, y: 2 }, by: 'Ana', when: WHEN, text: 'Hola' });
    expect(onlyCommentsChanged(DOC, doc)).toBe(true);
    expect(onlyCommentsChanged(doc, DOC)).toBe(true);
    expect(onlyCommentsChanged(DOC, { ...doc, nodes: [{ id: 'a' }] })).toBe(false);
    expect(withCommentsOf(DOC, { ...doc, title: 'otro' })).toEqual({ ...DOC, comments: doc.comments });
    expect(withCommentsOf(doc, DOC)).toEqual(DOC);
  });
});
