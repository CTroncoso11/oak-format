import { unquote } from './json.js';
import { BodyError, MAX_DEPTH, branch, leaf, scalar, under, type Place } from './node.js';
import type { BodyNode, Parsed, Span } from './types.js';

/** `indent` is the column where what is left of the line starts. */
type Line = { raw: string; start: number; number: number; indent: number };

const KEY = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s"'#[\]{}&*!|>%@`](?:[^:#]|:(?=\S)|(?<=\S)#)*?)\s*:(?=\s|$)/;
const ITEM = /^-(?=\s|$)/;
const DOCUMENT = /^(?:---|\.\.\.)(?=\s|$)/;
const BLOCK = /^([|>])([+-]?)\s*(?:#.*)?$/;
const QUOTED = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')\s*(?:#.*)?$/;

const isBlank = (line: Line): boolean => /^\s*(?:#.*)?$/.test(line.raw);
const textOf = (line: Line): string => line.raw.slice(line.indent).trimEnd();
const endOf = (line: Line): number => line.start + line.raw.length;

function toLines(text: string): Line[] {
  let start = 0;
  return text.split('\n').map((whole, index) => {
    const raw = whole.replace(/\r$/, '');
    const line = { raw, start, number: index + 1, indent: raw.length - raw.replace(/^ +/, '').length };
    start += whole.length + 1;
    return line;
  });
}

export function parseYaml(text: string): Parsed {
  const lines = toLines(text);
  const hidden: Span[] = [];
  let next = 0;
  let last = 0;

  const fail = (code: 'yaml-syntax' | 'yaml-indent' | 'yaml-unsupported', line: Line): never => {
    throw new BodyError(code, line.start);
  };
  const peek = (): Line | undefined => {
    while (next < lines.length && isBlank(lines[next] as Line)) next++;
    const line = lines[next];
    if (line && /^ *\t/.test(line.raw)) fail('yaml-indent', line);
    return line;
  };
  const eat = (line: Line): void => {
    next++;
    last = endOf(line);
  };

  const quotedValue = (quoted: string, line: Line): string => {
    if (quoted[0] === "'") return quoted.slice(1, -1).replaceAll("''", "'");
    try {
      return unquote(quoted);
    } catch {
      return fail('yaml-unsupported', line);
    }
  };

  const inline = (place: Place, rest: string, line: Line): BodyNode => {
    const quoted = QUOTED.exec(rest)?.[1];
    if (quoted !== undefined) return leaf(place, 'text', quotedValue(quoted, line));
    const plain = rest.replace(/\s+#.*$/, '');
    if (plain === '[]') return branch(place, 'list', []);
    if (plain === '{}') return branch(place, 'object', []);
    if (/^["']/.test(plain)) fail('yaml-syntax', line);
    if (/^[[{&*!%@`|>]/.test(plain) || /^\?(\s|$)/.test(plain)) fail('yaml-unsupported', line);
    if (/:(\s|$)/.test(plain)) fail('yaml-syntax', line);
    if (/^(?:null|Null|NULL|~)$/.test(plain)) return leaf(place, 'null');
    return scalar(place, plain);
  };

  /** `|` keeps the line breaks and `>` folds them; `-` takes the last one away and `+` keeps them all. */
  const block = (place: Place, style: string, chomp: string, parent: number): BodyNode => {
    const rows: string[] = [];
    let indent: number | undefined;
    for (let line = lines[next]; line; line = lines[next]) {
      const empty = line.raw.trim() === '';
      if (!empty && line.indent <= parent) break;
      if (!empty) indent ??= line.indent;
      if (!empty && line.indent < (indent as number)) fail('yaml-indent', line);
      rows.push(empty ? '' : line.raw.slice(indent));
      next++;
      if (!empty) last = endOf(line);
    }
    let end = rows.length;
    while (end > 0 && rows[end - 1] === '') end--;
    const body = rows.slice(0, end);
    const joined = style === '|' ? body.join('\n') : body.join('\n').replace(/(?<=^[^ \n].*)\n(?=[^ \n])/gm, ' ').replace(/(?<=[^\n])\n(\n+)(?=[^ \n])/g, '$1');
    const tail = chomp === '-' || !body.length ? '' : chomp === '+' ? '\n'.repeat(rows.length - end + 1) : '\n';
    return leaf(place, 'text', joined + tail);
  };

  /** What follows `key:` or `-` on its own line, or else the block under it. */
  const valueAfter = (place: Place, rest: string, line: Line, parent: number, depth: number, inMap: boolean): BodyNode => {
    const header = BLOCK.exec(rest);
    if (header) return block(place, header[1] as string, header[2] as string, parent);
    if (rest && !rest.startsWith('#')) {
      const node = inline(place, rest, line);
      const after = peek();
      if (after && after.indent > parent) fail(node.children ? 'yaml-indent' : 'yaml-unsupported', after);
      return node;
    }
    const child = peek();
    const sameLevelList = inMap && child?.indent === parent && ITEM.test(textOf(child));
    if (child && (child.indent > parent || sameLevelList)) return value(place, child.indent, depth + 1);
    return leaf(place, 'null');
  };

  const value = (place: Omit<Place, 'line'>, indent: number, depth: number): BodyNode => {
    const first = peek() as Line;
    if (depth > MAX_DEPTH) throw new BodyError('too-deep', first.start);
    const here = { ...place, line: first.number };
    const head = textOf(first);
    if (ITEM.test(head)) return branch(here, 'list', entries(indent, (line) => item(here, line, indent, depth), true));
    if (KEY.test(head)) return branch(here, 'object', entries(indent, (line) => pair(here, line, indent, depth), false));
    eat(first);
    return inline(here, head, first);
  };

  const entries = (indent: number, read: (line: Line) => BodyNode, isList: boolean): BodyNode[] => {
    const all: BodyNode[] = [];
    for (let line = peek(); line && line.indent >= indent; line = peek()) {
      if (line.indent > indent) fail('yaml-indent', line);
      if (ITEM.test(textOf(line)) !== isList) {
        if (isList) break;
        fail('yaml-syntax', line);
      }
      all.push(read(line));
    }
    return all;
  };

  const item = (parent: Place, line: Line, indent: number, depth: number): BodyNode => {
    const after = textOf(line).slice(1);
    const rest = after.trimStart();
    const place = { private: parent.private, line: line.number };
    const column = indent + 1 + after.length - rest.length;
    if (ITEM.test(rest) || KEY.test(rest)) {
      lines[next] = { ...line, indent: column };
      return value(place, column, depth + 1);
    }
    eat(line);
    return valueAfter(place, rest, line, indent, depth, false);
  };

  const pair = (parent: Place, line: Line, indent: number, depth: number): BodyNode => {
    const head = textOf(line);
    if (DOCUMENT.test(head)) fail('yaml-unsupported', line);
    const found = KEY.exec(head) ?? fail('yaml-syntax', line);
    const written = found[1] as string;
    const key = /^["']/.test(written) ? quotedValue(written, line) : written;
    if (key === '<<') fail('yaml-unsupported', line);
    const rest = head.slice(found[0].length).trimStart();
    const place = under(parent, key, line.number);
    eat(line);
    const start = rest ? line.start + line.indent + head.length - rest.length : (lines[next]?.start ?? endOf(line));
    const node = valueAfter(place, rest, line, indent, depth, true);
    if (place.private && !parent.private && last > start) hidden.push([start, withTrailing(indent)]);
    return node;
  };

  /** The end of a hidden value, with the deeper comments that follow it. */
  const withTrailing = (indent: number): number => {
    let end = last;
    /* From the line after the value: `peek` has already passed over the comments. */
    for (const line of lines.filter((other) => other.start > last)) {
      if (!isBlank(line) || (line.raw.trim() !== '' && line.indent <= indent)) break;
      end = endOf(line);
    }
    return end;
  };

  let first = peek();
  if (first && /^---\s*(?:#.*)?$/.test(first.raw)) {
    next++;
    first = peek();
  }
  const tree = first ? value({ private: false }, first.indent, 0) : leaf({ private: false, line: 1 }, 'null');
  const left = peek();
  if (left) fail(DOCUMENT.test(left.raw) ? 'yaml-unsupported' : 'yaml-syntax', left);
  return { tree, hidden };
}
