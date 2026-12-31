import { dslTexts } from '../i18n/dsl.js';
import type { Diagnostic } from '../source-map.js';
import { NestingError, buildTree } from './lexer.js';
import type { ReadError } from './hints.js';
import { UnsupportedConversionError, parseDocument, writeDocument, type Family } from './document.js';
import { isPagesData, isPagesHead, parsePagesDocument, writePagesDocument } from './pages.js';
import { architecture, flow, state } from './families/graph.js';
import { gantt } from './families/gantt.js';
import { sequence } from './families/sequence.js';
import { classDiagram, er } from './families/structured.js';
import { chart } from './families/chart.js';
import { sankey } from './families/sankey.js';
import { gitgraph } from './families/simple.js';
import { topic } from './families/topic.js';
import { mindmap, wireframe } from './families/trees.js';
import { NESTING_MAX } from '../model/limits.js';
import { isTooDeep } from '../model/read-json.js';

export { UnsupportedConversionError };

/**
 * The ".oak" text language: a short, line-based way to write every diagram type (grammar: docs/DSL.md).
 * `parseOak` returns the same plain JSON input object a ".json" spec file holds (validated later by DiagramSpecSchema);
 * `toOak` writes such an object back as canonical text (used when the visual editor changes a ".oak" file).
 */
export interface OakResult {
  data: unknown;
  errors: ReadError[];
  /** Where in the text a JSON path of `data` came from, so schema errors point at the right line. */
  locate: (path: (string | number)[]) => Pick<Diagnostic, 'line' | 'col' | 'endCol'> | undefined;
}

const FAMILIES: Record<string, Family> = {
  flow,
  architecture,
  gantt,
  sequence,
  er,
  class: classDiagram,
  state,
  mindmap,
  gitgraph,
  chart,
  wireframe,
  sankey,
  topic,
};

export function parseOak(text: string): OakResult {
  try {
    const roots = buildTree(text);
    return isPagesHead(roots) ? parsePagesDocument(roots, FAMILIES) : parseDocument(roots, FAMILIES);
  } catch (err) {
    const place = err instanceof NestingError ? err.span : { line: 1, col: 1, endCol: 2 };
    const message = err instanceof Error ? err.message : String(err);
    return { data: undefined, errors: [{ ...place, message: err instanceof NestingError ? message : dslTexts().index.internalError(message), path: '' }], locate: () => undefined };
  }
}

/** Canonical text for a diagram or a multi-page document. Throws for anything else. */
export function toOak(data: unknown): string {
  if (isTooDeep(data)) throw new UnsupportedConversionError(dslTexts().source.tooDeep(NESTING_MAX));
  return isPagesData(data) ? writePagesDocument(data, FAMILIES) : writeDocument(data, FAMILIES);
}
