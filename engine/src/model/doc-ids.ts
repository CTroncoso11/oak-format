import { isObject } from './model.js';

/** What holds no id of a piece of the drawing: the shapes and comments have their own, and nothing draws a scenario or a trace by its id. */
export const NOT_PIECES = ['shapes', 'comments', 'positions', 'scenarios', 'traces'] as const;

/** Every `id` the document declares anywhere (diagram elements, shapes, comments), so new ids never collide. */
export function allDocIds(doc: unknown, skip: readonly string[] = ['positions']): Set<string> {
  const ids = new Set<string>();
  const visit = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (isObject(v)) {
      for (const [k, child] of Object.entries(v)) {
        if (skip.includes(k)) continue;
        if (k === 'id' && typeof child === 'string') ids.add(child);
        else visit(child);
      }
    }
  };
  visit(doc);
  return ids;
}
