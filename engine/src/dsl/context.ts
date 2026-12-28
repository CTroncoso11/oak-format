import { dslTexts } from '../i18n/dsl.js';
import type { Diagnostic } from '../source-map.js';
import { addsAfter, addsBefore, fixesTime, removes, usesInstead, type Hint, type ReadError } from './hints.js';
import { suggest } from '../suggest.js';
import { ARROWS, formatWord, isNumberText, type SourceLine, type Token } from './lexer.js';
import { coerce, formatAny, formatValue, plain, put, timeOf, ValueReader, type FieldTable, type JsonObject, type JsonValue } from './values.js';

export { suggest };

export type Path = (string | number)[];
export type Span = Pick<Diagnostic, 'line' | 'col' | 'endCol'>;

export interface AttrItem {
  key?: string;
  flag?: string;
  value?: ReturnType<ValueReader['value']>;
  /** The name of an attribute, or the flag. */
  first: Token;
  /** The first word of the value of an attribute. */
  start?: Token;
  last: Token;
}

/** What is wrong when the value of an attribute is. */
export const valueStart = ({ first, start }: AttrItem): Token => start ?? first;

export interface Tail {
  /** Index after the last token of the statement head/label. */
  end: number;
  attrs: AttrItem[];
  /** `@ x,y`, or `@ x,y locked` for a box the editor must not move. */
  pos?: { x: number; y: number; locked: boolean; first: Token; last: Token };
}

export const LOCKED_WORD = 'locked';

/** The actions that say what they do in their brackets. */
const NEED_VALUES = new Set(['set', 'update', 'select']);

const pathKey = (path: Path): string => path.map(String).join('\u0000');

export class ParseContext {
  readonly errors: ReadError[];
  private readonly spans: Map<string, Span>;

  /** A child context shares the errors and places of its parent, with paths starting at its own. */
  constructor(parent?: ParseContext) {
    this.errors = parent ? parent.errors : [];
    this.spans = parent ? parent.spans : new Map();
  }

  fullPath(path: Path): Path {
    return path;
  }

  span(line: SourceLine, first?: Token, last?: Token): Span {
    const a = first ?? line.tokens[0];
    const b = last ?? first ?? line.tokens[line.tokens.length - 1];
    const col = (a?.start ?? line.indent) + 1;
    return { line: line.no, col, endCol: Math.max(col + 1, (b?.end ?? line.raw.length) + 1) };
  }

  error(line: SourceLine, message: string, first?: Token, last?: Token, path: Path = [], hints: readonly (Hint | undefined)[] = []): void {
    const known = hints.filter((hint) => hint !== undefined);
    this.errors.push({ ...this.span(line, first, last), message, path: path.join('.'), ...(known.length > 0 ? { hints: known } : {}) });
  }

  /** Reports lexer problems of a line the parser actually consumed; only a line that defines a body takes a block. */
  consume(line: SourceLine, takesBlock = false): void {
    if (line.block !== undefined && !takesBlock) this.error(line, dslTexts().data.blockPlace, line.tokens[0], line.tokens.at(-1));
    for (const e of line.lexErrors) this.errors.push({ line: line.no, ...e, path: '' });
  }

  mark(path: Path, line: SourceLine, first?: Token, last?: Token): void {
    this.spans.set(pathKey(path), this.span(line, first, last));
  }

  /** The place of a field that the data calls by another name. */
  markAs(path: Path, written: Path): void {
    const span = this.spans.get(pathKey(written));
    if (span) this.spans.set(pathKey(path), span);
    for (const found of this.errors) if (found.path === written.join('.')) found.path = path.join('.');
  }

  locate(path: Path): Span | undefined {
    for (let n = path.length; n >= 0; n--) {
      const hit = this.spans.get(pathKey(path.slice(0, n)));
      // What an element lacks has no place of its own: it goes on its name, which says more than its whole line.
      if (hit) return (n > 0 && this.spans.get(pathKey([...path.slice(0, n), 'id']))) || hit;
    }
    return undefined;
  }

  /* ---------- statement pieces ---------- */

  /** Strips the trailing `[attrs]` and `@ x,y` of a statement whose head starts at `from`. */
  tail(line: SourceLine, from: number, positions: boolean): Tail {
    const t = line.tokens;
    let end = t.length;
    const result: Tail = { end, attrs: [] };
    for (let round = 0; round < 2; round++) {
      const lockTok = t[end - 1];
      const lock = lockTok?.kind === 'word' && lockTok.value === LOCKED_WORD && t[end - 5]?.value === '@' ? 1 : 0;
      const at = t[end - 4 - lock];
      const x = t[end - 3 - lock];
      const comma = t[end - 2 - lock];
      const y = t[end - 1 - lock];
      if (positions && end - 4 - lock >= from && at?.kind === 'punct' && at.value === '@' && x && y && comma?.value === ',' && comma.kind === 'punct') {
        const last = lock ? (lockTok ?? y) : y;
        if (!isNumberText(x.value) || !isNumberText(y.value)) this.error(line, dslTexts().context.badPosition, at, y);
        else result.pos = { x: Number(x.value), y: Number(y.value), locked: lock === 1, first: at, last };
        end -= 4 + lock;
        continue;
      }
      const close = t[end - 1];
      if (close?.kind === 'punct' && close.value === ']') {
        let depth = 0;
        let open = -1;
        for (let k = end - 1; k >= from; k--) {
          const tok = t[k];
          if (tok?.kind !== 'punct') continue;
          if (tok.value === ']') depth++;
          else if (tok.value === '[' && --depth === 0) {
            open = k;
            break;
          }
        }
        if (open < 0) {
          const key = t.slice(from, end).find((tok, k) => tok.kind === 'word' && isPunct(t[from + k + 1], ':') && !isArrowTok(t[from + k - 1]));
          this.error(line, dslTexts().context.missingBracket, close, undefined, [], [key && addsBefore(key, '['), removes(line, close)]);
          end -= 1;
          continue;
        }
        result.attrs = this.attrList(line, open + 1, end - 1);
        end = open;
        continue;
      }
      break;
    }
    const stray = t.slice(from, end).find((tok) => tok.kind === 'punct' && tok.value === '@');
    if (positions && stray) this.error(line, dslTexts().context.misplacedPosition, stray);
    result.end = end;
    return result;
  }

  unknownField(key: string, what: string, hint: string): string {
    return dslTexts().context.unknownField(key, what, hint);
  }

  /** Takes away an attribute without its value, unless its line says nothing without it. */
  private withoutItem(line: SourceLine, start: number, end: number, first: Token, last: Token): Hint | undefined {
    if (!isPunct(line.tokens[start - 1], '[')) return undefined;
    const isAlone = first === line.tokens[start] && last === line.tokens[end - 1];
    return isAlone && NEED_VALUES.has(line.tokens[0]?.value ?? '') ? undefined : removes(line, first, last);
  }

  /** The `key: value` and the flags between two places of a line. */
  attrList(line: SourceLine, start: number, end: number): AttrItem[] {
    const items: AttrItem[] = [];
    const t = line.tokens;
    let i = start;
    const stops = new Set([',']);
    while (i < end) {
      const first = t[i];
      if (!first) break;
      if (first.kind === 'punct' && first.value === ',') {
        i++;
        continue;
      }
      const second = i + 1 < end ? t[i + 1] : undefined;
      const fail = (tok: Token | undefined, message: string, hint?: Hint): void => this.error(line, message, tok ?? first, undefined, [], [hint]);
      if (first.kind !== 'punct' && second?.kind === 'punct' && second.value === ':') {
        const reader = new ValueReader(line.raw, t, i + 2, end, fail);
        const value = reader.value(stops);
        let j = reader.index;
        if (j < end && !isPunct(t[j], ',')) {
          this.error(line, dslTexts().context.extraInAttribute, t[j], undefined, [], [value && isPunct(t[j + 1], ':') ? addsAfter(t[j - 1] ?? first, ',') : undefined]);
          while (j < end && !isPunct(t[j], ',')) j++;
        }
        if (!value) this.error(line, dslTexts().context.missingValue(first.value), first, undefined, [], [this.withoutItem(line, start, end, first, second)]);
        items.push({ key: first.value, value, first, start: t[i + 2], last: t[j - 1] ?? second });
        i = j;
        continue;
      }
      if (first.kind === 'word' && (!second || (second.kind === 'punct' && second.value === ','))) {
        const colon = first.value.indexOf(':');
        if (colon > 0) {
          const text = first.value.slice(colon + 1);
          const at = first.start + colon;
          items.push({ key: first.value.slice(0, colon), value: { t: 'scalar', value: isNumberText(text) ? Number(text) : text, bare: true, text }, first: { ...first, value: first.value.slice(0, colon), end: at }, start: { ...first, value: text, start: at + 1 }, last: first });
        } else items.push({ flag: first.value, first, last: first });
        i++;
        continue;
      }
      if (first.kind === 'str' && (!second || (second.kind === 'punct' && second.value === ','))) {
        items.push({ flag: first.value, first, last: first });
        i++;
        continue;
      }
      let j = i;
      while (j < end && !(t[j]?.kind === 'punct' && t[j]?.value === ',')) j++;
      const isPair = j - i === 2 && first.kind === 'word' && t[i + 1]?.kind !== 'punct';
      this.error(line, dslTexts().context.badAttribute, first, t[j - 1], [], [isPair ? addsAfter(first, ':') : undefined]);
      i = j;
    }
    return items;
  }

  /** Text of tokens [from, to): one quoted string, or the raw source span. */
  text(line: SourceLine, from: number, to: number): string | undefined {
    const first = line.tokens[from];
    const last = line.tokens[to - 1];
    if (!first || !last || to <= from) return undefined;
    if (first.kind === 'str') {
      if (to - from > 1) this.error(line, dslTexts().context.extraAfterQuotes, line.tokens[from + 1], last);
      return first.value;
    }
    return line.raw.slice(first.start, last.end);
  }

  /**
   * Applies attributes to `target`. Known keys are typed by `table`; flags set booleans or resolve to the one enum that
   * contains them; unknown keys are kept (so nothing is lost) and reported.
   */
  applyAttrs(line: SourceLine, items: AttrItem[], table: FieldTable, target: JsonObject, path: Path, what: string): void {
    for (const item of items) {
      if (item.flag !== undefined) {
        const key = this.resolveFlag(line, item, table, what);
        if (!key) continue;
        const kind = table[key];
        target[key] = kind === 'bool' ? true : item.flag;
        this.mark([...path, key], line, item.first, item.last);
        continue;
      }
      if (item.key === undefined || !item.value) continue;
      const kind = Object.hasOwn(table, item.key) ? table[item.key] : undefined;
      if (kind === undefined) {
        this.error(line, this.unknownField(item.key, what, suggest(item.key, Object.keys(table))), item.first, undefined, [...path, item.key]);
      }
      if (kind === 'ms' && timeOf(item.value) === undefined) this.error(line, dslTexts().context.badTime(item.key, item.value.t === 'scalar' ? item.value.text : '[]'), valueStart(item), item.last, [...path, item.key], [item.start && fixesTime(item.start, item.last)]);
      put(target, item.key, kind === undefined ? plain(item.value) : coerce(item.value, kind));
      this.mark([...path, item.key], line, valueStart(item), item.last);
      if (item.value.t === 'list') this.markItems([...path, item.key], line, item);
    }
  }

  /** The place of each value of a list. */
  private markItems(path: Path, line: SourceLine, { start, last }: AttrItem): void {
    const from = line.tokens.findIndex((tok) => tok === start) + 1;
    let depth = 0;
    let index = 0;
    let first: Token | undefined;
    for (let k = from; k < line.tokens.length; k++) {
      const tok = line.tokens[k];
      if (!tok || tok.start > last.start) return;
      const isEnd = depth === 0 && (isPunct(tok, ',') || tok === last);
      if (isEnd && first) this.mark([...path, index++], line, first, line.tokens[k - 1]);
      if (isEnd) first = undefined;
      else first ??= tok;
      if (isPunct(tok, '[') || isPunct(tok, '{')) depth++;
      if (isPunct(tok, ']') || isPunct(tok, '}')) depth--;
    }
  }

  private resolveFlag(line: SourceLine, item: AttrItem, table: FieldTable, what: string): string | undefined {
    const flag = item.flag ?? '';
    if (table[flag] === 'bool') return flag;
    const takers = Object.entries(table).flatMap(([key, k]) => (typeof k === 'object' && k.enum.includes(flag) ? [{ key, yields: k.yields === true }] : []));
    const first = takers.filter((k) => !k.yields);
    const owners = (first.length > 0 ? first : takers).map((k) => k.key);
    if (owners.length === 1) return owners[0];
    if (owners.length > 1) {
      this.error(line, dslTexts().context.ambiguousFlag(flag, what, owners.map((o) => `${o}: ${flag}`)), item.first, undefined, [], owners.map((o) => usesInstead(item.first, `${o}: ${flag}`)));
      return undefined;
    }
    const known = Object.entries(table).flatMap(([key, k]) => (k === 'bool' ? [key] : typeof k === 'object' ? [...k.enum] : []));
    this.error(line, dslTexts().context.unknownFlag(flag, what, suggest(flag, known)), item.first);
    return undefined;
  }
}

export const isArrowTok = (tok: Token | undefined): boolean => tok?.kind === 'word' && ARROWS.has(tok.value);
export const isPunct = (tok: Token | undefined, value: string): boolean => tok?.kind === 'punct' && tok.value === value;

/* ---------- writing ---------- */

export interface AttrWriteOptions {
  /** Keys already expressed elsewhere on the line. */
  skip?: readonly string[];
  /** Child lists: written as `key: []` only when present and empty. */
  structural?: readonly string[];
  /** Items already written, which go before the others. */
  first?: readonly string[];
}

export function attrItems(obj: Record<string, unknown>, table: FieldTable, opts: AttrWriteOptions = {}): string[] {
  const skip = new Set(opts.skip ?? []);
  const structural = new Set(opts.structural ?? []);
  const items: string[] = [...(opts.first ?? [])];
  for (const [key, kind] of Object.entries(table)) {
    if (skip.has(key) || structural.has(key)) continue;
    const v = obj[key];
    if (v === undefined || (key === 'z' && v === 0)) continue;
    if (kind === 'bool' && v === true) items.push(key);
    else if (typeof kind === 'object' && kind.flag && typeof v === 'string' && kind.enum.includes(v)) items.push(v);
    else items.push(`${key}: ${formatValue(v, kind)}`);
  }
  for (const key of structural) {
    const v = obj[key];
    if (v === undefined || (Array.isArray(v) && v.length > 0)) continue;
    items.push(`${formatWord(key)}: ${formatAny(v)}`);
  }
  for (const [key, v] of Object.entries(obj)) {
    if (v === undefined || Object.hasOwn(table, key) || skip.has(key) || structural.has(key)) continue;
    items.push(`${formatWord(key)}: ${formatAny(v)}`);
  }
  return items;
}

export function writeAttrs(obj: Record<string, unknown>, table: FieldTable, opts: AttrWriteOptions = {}): string {
  const items = attrItems(obj, table, opts);
  return items.length > 0 ? `[${items.join(', ')}]` : '';
}

export class Out {
  readonly lines: string[] = [];
  /** The lines of a raw block, which nothing changes. */
  private readonly verbatim = new Set<number>();

  constructor(readonly format = 1) {}

  line(depth: number, ...parts: (string | undefined)[]): void {
    this.lines.push('  '.repeat(depth) + parts.filter((p): p is string => p !== undefined && p !== '').join(' '));
  }

  /** Text that goes as it is. */
  raw(text: string): void {
    for (const line of text.split('\n')) this.verbatim.add(this.lines.push(line) - 1);
  }

  /** The lines of another text, one level further in. */
  nest(other: Out): void {
    const kept = other.lines.reduce((count, line, i) => (line !== '' || other.verbatim.has(i) ? i + 1 : count), 0);
    other.lines.slice(0, kept).forEach((line, i) => {
      if (other.verbatim.has(i)) this.raw(line === '' ? '' : `  ${line}`);
      else if (line === '') this.blank();
      else this.line(1, line);
    });
  }

  blank(): void {
    if (this.lines.length > 0 && this.lines[this.lines.length - 1] !== '') this.lines.push('');
  }

  toString(): string {
    while (this.lines[this.lines.length - 1] === '') this.lines.pop();
    return `${this.lines.join('\n')}\n`;
  }
}

export type { JsonValue };
