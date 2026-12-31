import { takeId } from './ids.js';
import { isObject, type Json, type JsonObject } from './model.js';
import { joinPath } from './path.js';

/* Multi-page documents: `{ type: 'pages', title?, pages: [{ id, name, diagram: <spec> | { file } }] }`. */

export interface PageInfo {
  id: string;
  name: string;
  index: number;
  /** Diagram type of an inline page; undefined for a file reference. */
  type: string | undefined;
  /** Path of a `{ file }` page, relative to the pages file. */
  file: string | undefined;
}

/** What the canvas edits: the whole file, or the diagram of one page (inline) or nothing (a page that references a file). */
export type DocView =
  | { kind: 'plain'; doc: JsonObject }
  | { kind: 'inline'; doc: JsonObject; page: PageInfo; path: string }
  | { kind: 'file'; page: PageInfo };

export const isPagesDoc = (doc: JsonObject | undefined): boolean => doc?.type === 'pages';

const rawPages = (doc: JsonObject): Json[] => (Array.isArray(doc.pages) ? doc.pages : []);

export function pagesOf(doc: JsonObject): PageInfo[] {
  return rawPages(doc).flatMap((p, index) => {
    if (!isObject(p) || typeof p.id !== 'string') return [];
    const d = p.diagram;
    const file = isObject(d) && typeof d.file === 'string' && !('type' in d) ? d.file : undefined;
    const type = isObject(d) && typeof d.type === 'string' ? d.type : undefined;
    return [{ id: p.id, name: typeof p.name === 'string' ? p.name : p.id, index, type, file }];
  });
}

/** The page shown for `active` (the first page when it is missing or gone). */
export function activePage(doc: JsonObject, active: string | undefined): PageInfo | undefined {
  const pages = pagesOf(doc);
  return pages.find((p) => p.id === active) ?? pages[0];
}

export function viewOf(doc: JsonObject, active: string | undefined): DocView | undefined {
  if (!isPagesDoc(doc)) return { kind: 'plain', doc };
  const page = activePage(doc, active);
  if (!page) return undefined;
  if (page.file !== undefined) return { kind: 'file', page };
  const raw = rawPages(doc)[page.index];
  const diagram = isObject(raw) ? raw.diagram : undefined;
  return isObject(diagram) ? { kind: 'inline', doc: diagram, page, path: joinPath('pages', page.index, 'diagram') } : undefined;
}

/** Runs a diagram edit on the view and puts the result back into the whole file. */
export function editView(doc: JsonObject, active: string | undefined, fn: (view: JsonObject) => JsonObject | undefined): JsonObject | undefined {
  const view = viewOf(doc, active);
  if (!view || view.kind === 'file') return undefined;
  const next = fn(view.doc);
  if (!next || view.kind === 'plain') return next;
  if (next === view.doc) return doc;
  const { index } = view.page;
  return withPages(doc, (pages) => {
    const page = pages[index];
    if (isObject(page)) pages[index] = { ...page, diagram: next };
  });
}

/** A new file with the pages that `fn` leaves. The pages that do not change are the same objects, so what is remembered of them stays. */
function withPages(doc: JsonObject, fn: (pages: Json[]) => void): JsonObject {
  const pages = [...rawPages(doc)];
  fn(pages);
  return { ...doc, pages };
}

export function addPage(doc: JsonObject, name: string, diagram: JsonObject): { doc: JsonObject; id: string } {
  const id = takeId(name || 'pagina', new Set(pagesOf(doc).map((p) => p.id)));
  return { doc: withPages(doc, (pages) => pages.push({ id, name: name || id, diagram })), id };
}

export function renamePage(doc: JsonObject, id: string, name: string): JsonObject {
  const page = pagesOf(doc).find((p) => p.id === id);
  const clean = name.trim();
  if (!page || clean === '' || clean === page.name) return doc;
  return withPages(doc, (pages) => {
    const p = pages[page.index];
    if (isObject(p)) pages[page.index] = { ...p, name: clean };
  });
}

/** A pages document needs at least one page: removing the last one is refused (doc unchanged). */
export function removePage(doc: JsonObject, id: string): JsonObject {
  const page = pagesOf(doc).find((p) => p.id === id);
  if (!page || pagesOf(doc).length < 2) return doc;
  return withPages(doc, (pages) => pages.splice(page.index, 1));
}

/** Moves page `id` to position `to` (index among the pages after removing it). */
export function movePage(doc: JsonObject, id: string, to: number): JsonObject {
  const page = pagesOf(doc).find((p) => p.id === id);
  if (!page) return doc;
  const count = rawPages(doc).length;
  const at = Math.max(0, Math.min(to, count - 1));
  if (at === page.index) return doc;
  return withPages(doc, (pages) => {
    const [item] = pages.splice(page.index, 1);
    if (item !== undefined) pages.splice(at, 0, item);
  });
}

/** Path of a referenced page file relative to the watched folder: `{ file }` is relative to the pages file. */
export function resolvePageFile(pagesFile: string, ref: string): string {
  const parts = pagesFile.split('/').slice(0, -1);
  for (const seg of ref.replace(/\\/g, '/').split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.' && seg !== '') parts.push(seg);
  }
  return parts.join('/');
}
