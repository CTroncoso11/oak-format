import { describe, expect, it } from 'vitest';
import type { JsonObject } from './model.js';
import { activePage, addPage, editView, movePage, pagesOf, removePage, renamePage, resolvePageFile, viewOf } from './pages.js';

const FLOW: JsonObject = { type: 'flow', nodes: [{ id: 'a' }], edges: [] };
const DOC: JsonObject = {
  type: 'pages',
  title: 'Plataforma',
  pages: [
    { id: 'uno', name: 'Uno', diagram: FLOW },
    { id: 'dos', name: 'Dos', diagram: { file: '../otros/dos.oak' } },
  ],
};

const ids = (doc: JsonObject): string[] => pagesOf(doc).map((p) => p.id);

describe('pages', () => {
  it('lists the pages and views the active one', () => {
    expect(pagesOf(DOC)).toEqual([
      { id: 'uno', name: 'Uno', index: 0, type: 'flow', file: undefined },
      { id: 'dos', name: 'Dos', index: 1, type: undefined, file: '../otros/dos.oak' },
    ]);
    expect(activePage(DOC, 'nada')?.id).toBe('uno');
    expect(viewOf(DOC, undefined)).toMatchObject({ kind: 'inline', doc: FLOW, path: 'pages.0.diagram' });
    expect(viewOf(DOC, 'dos')).toMatchObject({ kind: 'file', page: { id: 'dos' } });
    expect(viewOf(FLOW, 'uno')).toEqual({ kind: 'plain', doc: FLOW });
  });

  it('edits the active inline page inside the whole file', () => {
    const next = editView(DOC, 'uno', (d) => ({ ...d, title: 'Flujo' }));
    expect(next?.pages).toEqual([{ id: 'uno', name: 'Uno', diagram: { ...FLOW, title: 'Flujo' } }, { id: 'dos', name: 'Dos', diagram: { file: '../otros/dos.oak' } }]);
    expect(editView(DOC, 'dos', (d) => d)).toBeUndefined();
    expect(editView(FLOW, undefined, (d) => ({ ...d, title: 'x' }))?.title).toBe('x');
  });

  it('adds, renames, reorders and deletes pages', () => {
    const added = addPage(DOC, 'Página 3', FLOW);
    expect(added.id).toBe('pagina');
    expect(ids(added.doc)).toEqual(['uno', 'dos', 'pagina']);
    expect(pagesOf(renamePage(DOC, 'dos', '  Segunda ')).map((p) => p.name)).toEqual(['Uno', 'Segunda']);
    expect(renamePage(DOC, 'dos', '  ')).toBe(DOC);
    expect(ids(movePage(added.doc, 'pagina', 0))).toEqual(['pagina', 'uno', 'dos']);
    expect(movePage(DOC, 'uno', 0)).toBe(DOC);
    expect(ids(removePage(DOC, 'uno'))).toEqual(['dos']);
    const single = removePage(DOC, 'uno');
    expect(removePage(single, 'dos')).toBe(single);
  });

  it('resolves a page file relative to the pages file', () => {
    expect(resolvePageFile('docs/plataforma.json', '../otros/dos.oak')).toBe('otros/dos.oak');
    expect(resolvePageFile('plataforma.oak', './flujo.oak')).toBe('flujo.oak');
  });
});

describe('what an edit of a page shares with the file', () => {
  const third = { id: 'three', name: 'Three', diagram: { type: 'flow', nodes: [], edges: [] } };
  const file: JsonObject = { ...DOC, pages: [...(DOC.pages as JsonObject[]), third] };

  it('keeps the same objects for the pages that do not change', () => {
    const before = structuredClone(file);
    const next = editView(file, 'uno', (d) => ({ ...d, title: 'New' }));
    expect((next?.pages as JsonObject[])[2]).toBe(third);
    expect((movePage(file, 'three', 0).pages as JsonObject[])[0]).toBe(third);
    expect(file).toEqual(before);
  });

  it('gives back the same file when the edit changes nothing', () => {
    expect(editView(file, 'uno', (d) => d)).toBe(file);
  });
});
