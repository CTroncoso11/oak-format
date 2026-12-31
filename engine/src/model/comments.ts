import { takeId } from './ids.js';
import { isObject, type Json, type JsonObject, type Point } from './model.js';
import { produce } from './path.js';
import { allDocIds, shapesOf } from './shapes.js';
import { dropCutTies } from './ties.js';
import { objects, str } from './read-json.js';

export { retargetRefs } from './follow.js';

/* Review comments pinned on the drawing (`comments` of the spec); never part of exports. */

export interface CommentReply {
  by: string;
  at: string;
  text: string;
}

export interface CommentView {
  id: string;
  /** 1-based number shown on the pin (order in the file). */
  n: number;
  x: number;
  y: number;
  on: string | undefined;
  by: string;
  at: string;
  text: string;
  resolved: boolean;
  replies: CommentReply[];
}

function reply(o: JsonObject): CommentReply {
  return { by: str(o.by), at: str(o.at), text: str(o.text) };
}

export function commentsOf(doc: JsonObject): CommentView[] {
  return objects(doc.comments).map((c, i) => ({
    id: str(c.id),
    n: i + 1,
    x: typeof c.x === 'number' ? c.x : 0,
    y: typeof c.y === 'number' ? c.y : 0,
    on: typeof c.on === 'string' ? c.on : undefined,
    by: str(c.by),
    at: str(c.at),
    text: str(c.text),
    resolved: c.resolved === true,
    replies: objects(c.replies).map(reply),
  }));
}

/** Diagram element ids a comment may point at (`on`): every declared id except shapes and comments themselves, plus shape ids. */
export function anchorIds(doc: JsonObject): Set<string> {
  const { shapes: _shapes, comments: _comments, ...diagram } = doc;
  return new Set([...allDocIds(diagram), ...shapesOf(doc).flatMap((s) => (typeof s.id === 'string' ? [s.id] : []))]);
}

const withoutComments = ({ comments: _comments, ...rest }: JsonObject): JsonObject => rest;

/** Whether `next` differs from `doc` only in its top-level comments: the one change a comment-only session may make. */
export const onlyCommentsChanged = (doc: JsonObject, next: JsonObject): boolean => JSON.stringify(withoutComments(doc)) === JSON.stringify(withoutComments(next));

/** `base` with the comments of `doc` and nothing else of it. */
export function withCommentsOf(base: JsonObject, doc: JsonObject): JsonObject {
  const rest = withoutComments(base);
  return doc.comments === undefined ? rest : { ...rest, comments: doc.comments };
}

export interface NewComment {
  at: Point;
  on?: string;
  by: string;
  when: string;
  text: string;
}

export function addComment(doc: JsonObject, c: NewComment): { doc: JsonObject; id: string } {
  const id = takeId('c', allDocIds(doc));
  const item: JsonObject = { id, x: Math.round(c.at.x), y: Math.round(c.at.y) };
  if (c.on !== undefined && anchorIds(doc).has(c.on)) item.on = c.on;
  Object.assign(item, { by: c.by, at: c.when, text: c.text });
  const next = produce(doc, (d) => {
    d.comments = [...objects(d.comments), item];
  });
  return { doc: next, id };
}

function withComment(doc: JsonObject, id: string, fn: (c: JsonObject) => void): JsonObject {
  if (!objects(doc.comments).some((c) => c.id === id)) return doc;
  return produce(doc, (d) => {
    const c = objects(d.comments).find((x) => x.id === id);
    if (c) fn(c);
  });
}

export function replyComment(doc: JsonObject, id: string, r: CommentReply): JsonObject {
  return withComment(doc, id, (c) => {
    c.replies = [...objects(c.replies), { by: r.by, at: r.at, text: r.text }];
  });
}

export function setResolved(doc: JsonObject, id: string, resolved: boolean): JsonObject {
  return withComment(doc, id, (c) => {
    if (resolved) c.resolved = true;
    else delete c.resolved;
  });
}

export function editComment(doc: JsonObject, id: string, text: string): JsonObject {
  return withComment(doc, id, (c) => {
    c.text = text;
  });
}

export const removeComment = (doc: JsonObject, id: string): JsonObject => removeComments(doc, [id]);

export function removeComments(doc: JsonObject, ids: readonly string[]): JsonObject {
  const gone = new Set<Json | undefined>(ids);
  if (!objects(doc.comments).some((c) => gone.has(c.id))) return doc;
  return produce(doc, (d) => {
    const keep = objects(d.comments).filter((c) => !gone.has(c.id));
    if (keep.length > 0) d.comments = keep;
    else delete d.comments;
  });
}

/**
 * Comments pinned on an element that no longer exists stay where they were (their x, y) instead of breaking the spec.
 * With `before`, the document of before the edit, the free arrows tied to what the edit removed go with it.
 */
export function detachOrphans(changed: JsonObject, before?: JsonObject): JsonObject {
  const doc = before && shapesOf(changed).length > 0 ? dropCutTies(changed, anchorIds(before), anchorIds(changed)) : changed;
  const list = objects(doc.comments);
  if (!list.some((c) => typeof c.on === 'string')) return doc;
  const ids = anchorIds(doc);
  if (list.every((c) => typeof c.on !== 'string' || ids.has(c.on))) return doc;
  return produce(doc, (d) => {
    for (const c of objects(d.comments)) if (typeof c.on === 'string' && !ids.has(c.on)) delete c.on;
  });
}
