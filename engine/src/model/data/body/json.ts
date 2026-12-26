import { codeSecrets, isGraphqlOperation } from './code.js';
import { BodyError, MAX_DEPTH, branch, leaf, lineIndex, under, type Place } from './node.js';
import type { BodyNode, Parsed, Span } from './types.js';

const SPACE = /[ \t\r\n]*/y;
const STRING = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const WORD = /true|false|null/y;

export function unquote(quoted: string): string {
  const value: unknown = JSON.parse(quoted);
  return String(value);
}

/** Where each character of the value of a quoted text starts in what is written. */
function writtenPlaces(quoted: string): number[] {
  const places: number[] = [];
  for (const { index } of quoted.slice(1, -1).matchAll(/\\u[0-9a-fA-F]{4}|\\.|[^]/g)) places.push(index + 1);
  return [...places, quoted.length - 1];
}

export function parseJson(text: string): Parsed {
  const lineAt = lineIndex(text);
  const hidden: Span[] = [];
  let at = 0;

  const fail = (): never => {
    throw new BodyError('json-syntax', at);
  };
  const match = (pattern: RegExp): string | undefined => {
    pattern.lastIndex = at;
    const found = pattern.exec(text)?.[0];
    if (found !== undefined) at = pattern.lastIndex;
    return found;
  };
  const take = (char: string): boolean => {
    match(SPACE);
    if (text[at] !== char) return false;
    at++;
    return true;
  };

  const value = (place: Omit<Place, 'line'>, depth: number): BodyNode => {
    if (depth > MAX_DEPTH) throw new BodyError('too-deep', at);
    match(SPACE);
    const here = { ...place, line: lineAt(at) };
    if (take('{')) return branch(here, 'object', members('}', (line) => member(here, line, depth)));
    if (take('[')) return branch(here, 'list', members(']', () => value({ private: here.private }, depth + 1)));
    const string = match(STRING);
    if (string !== undefined) return leaf(here, 'text', unquote(string));
    const number = match(NUMBER);
    if (number !== undefined) return leaf(here, 'number', number);
    const word = match(WORD) ?? fail();
    return word === 'null' ? leaf(here, 'null') : leaf(here, 'bool', word);
  };

  const members = (close: string, next: (line: number) => BodyNode): BodyNode[] => {
    const all: BodyNode[] = [];
    if (take(close)) return all;
    do {
      match(SPACE);
      all.push(next(lineAt(at)));
    } while (take(','));
    if (!take(close)) fail();
    return all;
  };

  const member = (parent: Place, line: number, depth: number): BodyNode => {
    const key = unquote(match(STRING) ?? fail());
    if (!take(':')) fail();
    match(SPACE);
    const start = at;
    const place = under(parent, key, line);
    const node = { ...value(place, depth + 1), line };
    if (place.private && !parent.private) hidden.push([start, at]);
    if (node.private || key !== 'query' || node.kind !== 'text' || !isGraphqlOperation(node.value ?? '')) return node;
    const secrets = codeSecrets(node.value ?? '');
    if (secrets.length === 0) return node;
    const places = writtenPlaces(text.slice(start, at));
    hidden.push(...secrets.map(([from, to]): Span => [start + (places[from] ?? 0), start + (places[to] ?? 0)]));
    return { ...node, private: true };
  };

  const tree = value({ private: false }, 0);
  match(SPACE);
  if (at < text.length) fail();
  return { tree, hidden };
}
