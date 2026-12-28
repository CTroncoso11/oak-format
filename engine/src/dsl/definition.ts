import { dslTexts } from '../i18n/dsl.js';
import type { DefinitionKey } from '../model/look/definitions.js';
import type { LookProblem } from '../model/look/rules.js';
import type { AttrItem, Path } from './context.js';
import type { DocParser } from './document.js';
import type { SourceLine, Token } from './lexer.js';
import { isObject, type FieldTable, type JsonObject } from './values.js';

/* What the lines of the colours, the styles, the animations, the packets, the icons and the actions share. */

export function isFree(doc: DocParser, line: SourceLine, key: DefinitionKey | 'palette', name: string, tok: Token | undefined): boolean {
  const found = doc.data[key];
  if (!isObject(found) || !Object.hasOwn(found, name)) return true;
  doc.error(line, dslTexts().look.repeated(name), tok);
  return false;
}

export function report(doc: DocParser, line: SourceLine, at: Path, problems: readonly LookProblem[]): void {
  for (const { path, message } of problems) {
    const full = doc.fullPath([...at, ...path]);
    doc.errors.push({ ...(doc.locate(full) ?? doc.span(line)), message, path: full.join('.') });
  }
}

/** Applies the attributes that `table` has; each of the others is an error with the text of `unknown`, and is left out. */
export function applyKnown(doc: DocParser, line: SourceLine, attrs: readonly AttrItem[], table: FieldTable, target: JsonObject, path: Path, what: string, unknown: (key: string) => string): void {
  const known = attrs.filter(({ key, first }) => {
    if (key === undefined || Object.hasOwn(table, key)) return true;
    doc.error(line, unknown(key), first, undefined, [...path, key]);
    return false;
  });
  doc.applyAttrs(line, known, table, target, path, what);
}
