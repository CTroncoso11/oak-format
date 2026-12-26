import { dslTexts } from '../i18n/dsl.js';
import type { Diagnostic } from '../source-map.js';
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
  first: Token;
  last: Token;
}

export interface Tail {
  /** Index after the last token of the statement head/label. */
  end: number;
  attrs: AttrItem[];
  /** `@ x,y`, or `@ x,y locked` for a box the editor must not move. */
  pos?: { x: number; y: number; locked: boolean; first: Token; last: Token };
}

export const LOCKED_WORD = 'locked';

const pathKey = (path: Path): string => path.map(String).join('\u0000');

export class ParseContext {
  readonly errors: Diagnostic[] = [];
  private readonly spans = new Map<string, Span>();

  span(line: SourceLine, first?: Token, last?: Token): Span {
    const a = first ?? line.tokens[0];
    const b = last ?? first ?? line.tokens[line.tokens.length - 1];
    const col = (a?.start ?? line.indent) + 1;
    return { line: line.no, col, endCol: Math.max(col + 1, (b?.end ?? line.raw.length) + 1) };
  }

  error(line: SourceLine, message: string, first?: Token, last?: Token, path: Path = []): void {
    this.errors.push({ ...this.span(line, first, last), message, path: path.join('.') });
  }

  /** Reports lexer problems of a line the parser actually consumed; only a line that defines a body takes a block. */
  consume(line: SourceLine, takesBlock = false): void {
    if (line.block !== undefined && !takesBlock) this.error(line, dslTexts().data.blockPlace, line.tokens[0], line.tokens.at(-1));
    for (const e of line.lexErrors) this.errors.push({ line: line.no, col: e.col, endCol: e.endCol, message: e.message, path: '' });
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
      if (hit) return hit;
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
          this.error(line, dslTexts().context.missingBracket, close);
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
      const fail = (tok: Token | undefined, message: string): void => this.error(line, message, tok ?? first);
      if (first.kind !== 'punct' && second?.kind === 'punct' && second.value === ':') {
        const reader = new ValueReader(line.raw, t, i + 2, end, fail);
        const value = reader.value(stops);
        let j = reader.index;
        if (j < end && !isPunct(t[j], ',')) {
          this.error(line, dslTexts().context.extraInAttribute, t[j]);
          while (j < end && !isPunct(t[j], ',')) j++;
        }
        if (!value) this.error(line, dslTexts().context.missingValue(first.value), first, second);
        items.push({ key: first.value, value, first, last: t[j - 1] ?? second });
        i = j;
        continue;
      }
      if (first.kind === 'word' && (!second || (second.kind === 'punct' && second.value === ','))) {
        const colon = first.value.indexOf(':');
        if (colon > 0) {
          const text = first.value.slice(colon + 1);
          items.push({ key: first.value.slice(0, colon), value: { t: 'scalar', value: isNumberText(text) ? Number(text) : text, bare: true, text }, first, last: first });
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
      this.error(line, dslTexts().context.badAttribute, first, t[j - 1]);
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
        this.error(line, dslTexts().context.unknownField(item.key, what, suggest(item.key, Object.keys(table))), item.first, item.last, [...path, item.key]);
      }
      if (kind === 'ms' && timeOf(item.value) === undefined) this.error(line, dslTexts().context.badTime(item.key, item.value.t === 'scalar' ? item.value.text : '[]'), item.first, item.last, [...path, item.key]);
      put(target, item.key, kind === undefined ? plain(item.value) : coerce(item.value, kind));
      this.mark([...path, item.key], line, item.first, item.last);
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
      this.error(line, dslTexts().context.ambiguousFlag(flag, what, owners.map((o) => `${o}: ${flag}`)), item.first);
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
