import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { nearHint, type Hint } from './hints.js';
import { formatOfHead, formatWord, type SourceLine } from './lexer.js';
import { Out, type Path } from './context.js';
import { FORMAT_DATA, FORMAT_FOUR, FORMAT_MAX, FORMAT_STYLES } from '../model/look/rules.js';
import { isNameRef } from '../model/look/table.js';
import { DocParser, parseDocument, writeLines, type DocResult, type Family, type Inherited } from './document.js';
import { FORMAT_KEYWORD, explainDefinitions, formatIssue, isSharedLine, isTooNew, isWritableFormat, readDefinition, writableDefinitions, writeDefinitions } from './look.js';
import { isObject, list, type FieldTable, type JsonObject } from './values.js';
import { DIAGRAM_TYPES, includes } from './vocab.js';
import { declLine, idOf, readDeclTail } from './families/shared.js';

/**
 * A multi-page document:
 *   pages "Plataforma" [format: 2]
 *   color marca "#c33c00"
 *   page contexto "Contexto"
 *     architecture right
 *     api "Core API"
 *   page flujo "Flujo" [file: "flow.oak"]
 * The definitions before the first page are for every page written in the file. Each page's diagram is indented under its `page` line, or comes from `[file: …]` (relative to the pages file).
 */
const DOC: FieldTable = { title: 'str', format: 'num', colors: 'any', styles: 'any', motions: 'any', packets: 'any', icons: 'any', pages: 'any' };
const DOC_3: FieldTable = { ...DOC, datasets: 'any', bodies: 'any' };
const DOC_4: FieldTable = { ...DOC_3, values: 'any', templates: 'any', transitions: 'any', effects: 'any', packages: 'any' };
const PAGE: FieldTable = { name: 'str', file: 'str', diagram: 'any' };

export const isPagesHead = (roots: SourceLine[]): boolean => {
  const first = roots[0]?.tokens[0];
  return first?.kind === 'word' && first.value === 'pages';
};

export const isPagesData = (data: unknown): data is Record<string, unknown> => isObject(data) && data.type === 'pages';

const isPageTransitionLine = (line: SourceLine): boolean => {
  const [word, pages, name] = line.tokens;
  if (word?.kind !== 'word' || word.value !== 'transition' || pages?.kind !== 'word' || pages.value !== 'pages') return false;
  return !(name !== undefined && /^\d+(?:\.\d+)?(?:ms|s)$/.test(name.value));
};

function readPageTransition(doc: DocParser, line: SourceLine, format: number): void {
  doc.consume(line);
  const t = line.tokens;
  const name = idOf(t[2]);
  if (name === undefined || !isNameRef(name) || t.length > 3) {
    doc.error(line, lookTexts().badName(name ?? ''), t[3] ?? t[2] ?? t[0]);
    return;
  }
  if (format < FORMAT_FOUR) {
    doc.error(line, lookTexts().needsFormat(FORMAT_FOUR), t[0]);
    return;
  }
  doc.data.pageTransition = name;
  doc.mark(['pageTransition'], line, t[2]);
  if (line.children[0]) doc.error(line.children[0], dslTexts().look.withChildren);
}

function readPage(doc: DocParser, line: SourceLine, families: Record<string, Family>, subs: Map<number, DocResult>, inherited: Inherited): void {
  doc.consume(line);
  const t = line.tokens;
  const pages = list(doc.data, 'pages');
  const index = pages.length;
  const path: Path = ['pages', index];
  if (!(t[0]?.kind === 'word' && t[0].value === 'page')) {
    doc.error(line, dslTexts().pages.expectedPage, t[0], undefined, [], [nearHint(t[0], ['page'])]);
    return;
  }
  const id = idOf(t[1]);
  if (id === undefined) {
    doc.error(line, dslTexts().pages.missingId, t[0]);
    return;
  }
  const page: JsonObject = { id };
  doc.mark(path, line);
  doc.mark([...path, 'id'], line, t[1]);
  readDeclTail(doc, line, 2, page, path, 'name', PAGE, dslTexts().what.page);
  const file = page.file;
  delete page.file;
  if (file !== undefined) {
    page.diagram = { file };
    doc.markAs([...path, 'diagram', 'file'], [...path, 'file']);
  }
  if (line.children.length > 0) {
    if (page.diagram !== undefined) doc.error(line, dslTexts().pages.fileAndDiagram, t[0]);
    const sub = parseDocument(line.children, families, inherited);
    subs.set(index, sub);
    page.diagram = isObject(sub.data) ? (sub.data as JsonObject) : null;
    for (const e of sub.errors) doc.errors.push({ ...e, path: e.path ? ['pages', index, 'diagram', e.path].join('.') : e.path });
  } else if (page.diagram === undefined) {
    doc.error(line, dslTexts().pages.missingDiagram, t[1]);
  }
  pages.push(page);
}

export function parsePagesDocument(roots: SourceLine[], families: Record<string, Family>): DocResult {
  const head = roots[0];
  const doc = new DocParser({ type: 'pages' }, formatOfHead(head?.tokens ?? []));
  const subs = new Map<number, DocResult>();
  if (head) {
    doc.consume(head);
    doc.mark([], head);
    doc.mark(['type'], head, head.tokens[0]);
    readDeclTail(doc, head, 1, doc.data, [], 'title', doc.hasFour ? DOC_4 : doc.hasData ? DOC_3 : DOC, dslTexts().what.document);
    const { format } = doc.data;
    const issue = format === undefined ? undefined : formatIssue(format);
    if (issue !== undefined) {
      if (isTooNew(format)) doc.errors.length = 0;
      const place = doc.locate([FORMAT_KEYWORD]) ?? doc.span(head);
      const hint: Hint = { kind: 'use', text: String(FORMAT_MAX), edits: [{ from: place.col - 1, to: place.endCol - 1, insert: String(FORMAT_MAX) }] };
      doc.errors.push({ ...place, message: issue, path: FORMAT_KEYWORD, hints: isTooNew(format) ? [] : [hint] });
      if (isTooNew(format)) return { data: undefined, errors: doc.errors, locate: () => undefined };
    }
    list(doc.data, 'pages');
    const known = format === undefined ? 1 : Math.max(FORMAT_STYLES, doc.format);
    const inherited: Inherited = format === undefined ? {} : { format: known };
    let inPages = false;
    for (const line of [...head.children, ...roots.slice(1)]) {
      if (isPageTransitionLine(line)) {
        if (inPages) {
          doc.consume(line);
          doc.error(line, dslTexts().look.afterPage, line.tokens[0]);
        } else readPageTransition(doc, line, typeof format === 'number' ? format : 1);
      } else if (format === undefined || !isSharedLine(line, known)) {
        inPages = true;
        readPage(doc, line, families, subs, inherited);
      } else if (inPages) {
        doc.consume(line);
        doc.error(line, dslTexts().look.afterPage, line.tokens[0]);
      } else readDefinition(doc, line);
    }
    explainDefinitions(doc.errors, roots.slice(1), known);
  }
  return {
    data: doc.data,
    errors: doc.errors,
    locate: (path) => {
      const [key, index, field, ...rest] = path;
      const sub = key === 'pages' && typeof index === 'number' && field === 'diagram' ? subs.get(index) : undefined;
      return (sub && rest.length > 0 ? sub.locate(rest) : undefined) ?? doc.locate(path);
    },
  };
}

const isDiagram = (v: unknown): v is Record<string, unknown> => isObject(v) && includes(DIAGRAM_TYPES, v.type);
const isFileRef = (v: unknown): v is { file: string } => isObject(v) && Object.keys(v).length === 1 && typeof v.file === 'string';
const writablePages = (v: unknown): v is Record<string, unknown>[] => Array.isArray(v) && v.every((p) => isObject(p) && typeof p.id === 'string');

export function writePagesDocument(data: Record<string, unknown>, families: Record<string, Family>): string {
  const out = new Out();
  const pages = writablePages(data.pages) ? data.pages : undefined;
  const inherited: Inherited = isWritableFormat(data.format) ? { format: data.format } : {};
  const level = inherited.format ?? 1;
  const definitions = writableDefinitions(data, level);
  out.line(0, declLine(['pages'], data.title, data, level >= FORMAT_FOUR ? DOC_4 : level >= FORMAT_DATA ? DOC_3 : DOC, { labelKey: 'title', skip: ['type', 'pageTransition', ...Object.keys(definitions), ...(pages ? ['pages'] : [])] }));
  if (typeof data.pageTransition === 'string' && isNameRef(data.pageTransition)) out.line(0, 'transition', 'pages', formatWord(data.pageTransition));
  writeDefinitions(out, definitions);
  for (const page of pages ?? []) {
    const { diagram, ...rest } = page;
    const view = isFileRef(diagram) ? { ...rest, file: diagram.file } : isDiagram(diagram) ? rest : page;
    out.blank();
    out.line(0, declLine(['page', formatWord(String(page.id))], page.name, view, PAGE, { labelKey: 'name', skip: ['id'] }));
    if (!isDiagram(diagram)) continue;
    out.nest(writeLines(diagram, families, inherited));
  }
  return out.toString();
}
