import { BodyError, MAX_DEPTH, branch, grouped, lineIndex, scalar, under, type Place } from './node.js';
import type { BodyNode, Parsed, Span } from './types.js';

/** The key of the text of an element that also has attributes or children. */
export const XML_TEXT = '#texto';

const SKIP = /\s+|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^<>[]|\[[\s\S]*?\])*>/y;
const OPEN = /<([\p{L}_:][\p{L}\p{N}_.:-]*)/uy;
const ATTRIBUTE = /\s+([\p{L}_:][\p{L}\p{N}_.:-]*)\s*=\s*("[^"<]*"|'[^'<]*')/uy;
const OPEN_END = /\s*(\/?)>/y;
const CLOSE = /<\/([^\s<>]+)\s*>/y;
const CDATA = /<!\[CDATA\[([\s\S]*?)\]\]>/y;
const CHARS = /[^<]+/y;
const COMMENT = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>/y;
const ENTITIES = new Map([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"]]);

const decode = (text: string): string =>
  text.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (all, name: string) => {
    if (name[0] !== '#') return ENTITIES.get(name) ?? all;
    const code = name[1] === 'x' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });

/** A wrapper and its items: `<productos>` of `<producto>`, or anything of `<item>`. */
const isListOf = (name: string, items: BodyNode[]): boolean => {
  const first = items[0]?.key;
  if (first === undefined || items.some((item) => item.key !== first) || first.startsWith('@')) return false;
  return items.length > 1 || first === 'item' || name === `${first}s` || name === `${first}es`;
};

export function parseXml(text: string): Parsed {
  const lineAt = lineIndex(text);
  const hidden: Span[] = [];
  let at = 0;

  const match = (pattern: RegExp): RegExpExecArray | undefined => {
    pattern.lastIndex = at;
    const found = pattern.exec(text);
    if (!found) return undefined;
    at = pattern.lastIndex;
    return found;
  };

  const element = (parent: { private: boolean }, depth: number): BodyNode => {
    if (depth > MAX_DEPTH) throw new BodyError('too-deep', at);
    const line = lineAt(at);
    const name = match(OPEN)?.[1];
    if (name === undefined) throw new BodyError('xml-syntax', at);
    const place = under(parent, name, line);
    const attributes: BodyNode[] = [];
    for (let found = match(ATTRIBUTE); found; found = match(ATTRIBUTE)) {
      const [, key = '', quoted = ''] = found;
      const inner = under(place, key, lineAt(at - 1));
      if (inner.private) hidden.push([at - quoted.length + 1, at - 1]);
      attributes.push(scalar({ ...inner, key: `@${key}` }, decode(quoted.slice(1, -1))));
    }
    const end = match(OPEN_END);
    if (!end) throw new BodyError('xml-syntax', at);
    return end[1] ? build(place, attributes, [], '') : content(place, name, attributes, depth);
  };

  const content = (place: Place, name: string, attributes: BodyNode[], depth: number): BodyNode => {
    const start = at;
    const children: BodyNode[] = [];
    let chars = '';
    for (;;) {
      const closeAt = at;
      const close = match(CLOSE);
      if (close) {
        if (close[1] !== name) throw new BodyError('xml-tag', closeAt);
        if (place.private) hidden.push([start, closeAt]);
        return build(place, attributes, children, chars.trim());
      }
      const cdata = match(CDATA);
      if (cdata) chars += cdata[1] ?? '';
      else if (!match(COMMENT)) {
        const run = match(CHARS);
        if (run) chars += decode(run[0]);
        else if (at >= text.length) throw new BodyError('xml-tag', at);
        else children.push(element(place, depth + 1));
      }
    }
  };

  const build = (place: Place, attributes: BodyNode[], children: BodyNode[], chars: string): BodyNode => {
    if (!attributes.length && !children.length) return scalar(place, chars);
    if (!attributes.length && !chars && isListOf(place.key ?? '', children)) {
      return branch(place, 'list', children.map(({ key: _key, ...item }) => item));
    }
    const rest = chars ? [scalar({ key: XML_TEXT, private: place.private, line: place.line }, chars)] : [];
    return branch(place, 'object', [...attributes, ...grouped(children), ...rest]);
  };

  const skip = (): void => {
    while (match(SKIP));
  };
  skip();
  const tree = element({ private: false }, 0);
  skip();
  if (at < text.length) throw new BodyError('xml-syntax', at);
  return { tree, hidden };
}
