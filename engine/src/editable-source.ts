import { ZodError } from 'zod';
import { parseOak } from './dsl/index.js';
import { dslTexts } from './i18n/dsl.js';
import { NESTING_MAX } from './model/limits.js';
import { jsonPath, pathText } from './path-text.js';
import { diagnose, parseSource, type Diagnostic } from './source-map.js';
import type { TextFormat } from './text-format.js';
export interface LoadedSource {
  data: unknown;
  errors: Diagnostic[];
  losses: string[];
  /** Turns a validation or render error into diagnostics placed on the right line of this text. */
  diagnose: (err: unknown) => Diagnostic[];
}

export const FIRST_LINE = { line: 1, col: 1, endCol: 2 } as const;
export const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** Puts a message on the first line that mentions the last "quoted" name in it (e.g. `no existe el nodo "db"`). */
export function textDiagnostic(text: string, message: string): Diagnostic {
  const quoted = [...message.matchAll(/"([^"\n]+)"/g)];
  const target = quoted[quoted.length - 1]?.[1];
  if (target) {
    const lines = text.split('\n');
    const word = new RegExp(`(^|[^\\w.-])${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w.-])`);
    for (let i = 0; i < lines.length; i++) {
      const m = word.exec(lines[i] ?? '');
      if (m) {
        const col = m.index + (m[1]?.length ?? 0) + 1;
        return { line: i + 1, col, endCol: col + target.length, message, path: '' };
      }
    }
  }
  return { ...FIRST_LINE, message, path: '' };
}

/** Deepest nesting of blocks that the importers of other formats take. */
export const MAX_NESTING = 200;

/** Where a JSON text first nests deeper than NESTING_MAX, or undefined. Strings are skipped. */
export function tooDeep(text: string): Diagnostic | undefined {
  let depth = 0;
  let inString = false;
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') {
      line++;
      lineStart = i + 1;
    } else if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{' || c === '[') {
      if (++depth > NESTING_MAX) {
        const col = i - lineStart + 1;
        return { line, col, endCol: col + 1, message: dslTexts().source.tooDeep(NESTING_MAX), path: '' };
      }
    } else if (c === '}' || c === ']') depth--;
  }
  return undefined;
}

export const tooDeepSource = (deep: Diagnostic): LoadedSource => ({ data: undefined, errors: [deep], losses: [], diagnose: () => [deep] });

function loadJson(text: string): LoadedSource {
  const deep = tooDeep(text);
  if (deep) return tooDeepSource(deep);
  const p = parseSource(text);
  const tree = p.tree;
  return {
    data: p.data,
    errors: p.errors,
    losses: [],
    diagnose: (err) => (tree ? diagnose(text, tree, err) : [{ ...FIRST_LINE, message: messageOf(err), path: '' }]),
  };
}

function loadOak(text: string): LoadedSource {
  const r = parseOak(text);
  return {
    data: r.data,
    errors: r.errors,
    losses: [],
    diagnose: (err) =>
      err instanceof ZodError
        ? err.issues.map((i) => {
            const path = jsonPath(i.path);
            return { ...(r.locate(path) ?? FIRST_LINE), message: i.message, path: pathText(path) };
          })
        : [textDiagnostic(text, messageOf(err))],
  };
}

export const withoutBom = (text: string): string => text.replace(/^\uFEFF/, '');

/** Reads the text of one of the two formats the editor writes. */
export const loadEditable = (text: string, format: TextFormat): LoadedSource => (format === 'json' ? loadJson(withoutBom(text)) : loadOak(withoutBom(text)));
