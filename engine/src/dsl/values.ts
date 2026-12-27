import { dslTexts } from '../i18n/dsl.js';
import { DURATION, durationMs, formatDuration } from '../model/duration.js';
import { addsAfter, addsBefore, removes, type Hint } from './hints.js';
import { formatAttrText, formatWord, isNumberText, quote, type Token } from './lexer.js';

export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;
export interface JsonObject {
  [key: string]: JsonValue;
}

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export { put } from '../model/path.js';

export function list(obj: JsonObject, key: string): JsonValue[] {
  const cur = obj[key];
  if (Array.isArray(cur)) return cur;
  const created: JsonValue[] = [];
  obj[key] = created;
  return created;
}

export function record(obj: JsonObject, key: string): JsonObject {
  const cur = obj[key];
  if (typeof cur === 'object' && cur !== null && !Array.isArray(cur)) return cur;
  const created: JsonObject = {};
  obj[key] = created;
  return created;
}

/** How an attribute value is read and written. */
export type FieldKind =
  | 'str'
  | 'num'
  | 'bool'
  | 'strs'
  /** Lists of texts: the cells of a table, row by row. */
  | 'rows'
  | 'idOrIds'
  | 'numOrStr'
  /** Milliseconds, written as `1s` or `800ms`. */
  | 'ms'
  | 'any'
  | 'points'
  /**
   * `yields`: a bare word goes to this field only when no other field of the table takes it.
   * `num`: the field also takes a number, which is written without quotes.
   */
  | { enum: readonly string[]; flag?: boolean; yields?: boolean; num?: true };

export type FieldTable = Record<string, FieldKind>;

/** A parsed value before it is typed by its field. */
export type ParsedValue =
  | { t: 'scalar'; value: string | number | boolean | null; bare: boolean; text: string }
  | { t: 'list'; items: ParsedValue[] }
  | { t: 'obj'; entries: [string, ParsedValue][] };

export class ValueReader {
  private i: number;

  constructor(
    private readonly raw: string,
    private readonly tokens: Token[],
    start: number,
    private readonly end: number,
    private readonly fail: (tok: Token | undefined, message: string, hint?: Hint) => void,
  ) {
    this.i = start;
  }

  get index(): number {
    return this.i;
  }

  skip(value: string): boolean {
    const tok = this.peek();
    if (tok?.kind !== 'punct' || tok.value !== value) return false;
    this.i++;
    return true;
  }

  get done(): boolean {
    return this.i >= this.end;
  }

  private peek(): Token | undefined {
    return this.i < this.end ? this.tokens[this.i] : undefined;
  }

  /** Reads one value that stops at a top-level comma or at the end. */
  value(stops: ReadonlySet<string>): ParsedValue | undefined {
    const first = this.peek();
    if (!first) return undefined;
    if (first.kind === 'punct' && first.value === '[') return this.listValue();
    if (first.kind === 'punct' && first.value === '{') return this.objValue();
    const from = this.i;
    while (this.peek() && !(this.peek()?.kind === 'punct' && stops.has(this.peek()?.value ?? ''))) this.i++;
    const last = this.tokens[this.i - 1];
    if (this.i === from || !last) return undefined;
    if (this.i - from === 1) {
      if (first.kind === 'str') return { t: 'scalar', value: first.value, bare: false, text: first.value };
      if (first.kind === 'word') return { t: 'scalar', value: literal(first.value), bare: true, text: first.value };
    }
    const text = this.raw.slice(first.start, last.end);
    return { t: 'scalar', value: text, bare: false, text };
  }

  private expect(value: string): boolean {
    const tok = this.peek();
    if (tok?.kind === 'punct' && tok.value === value) {
      this.i++;
      return true;
    }
    const last = this.tokens[this.end - 1];
    const kind = value === ':' ? 'add' : 'close';
    this.fail(tok ?? last, dslTexts().values.missing(value), tok ? { ...addsBefore(tok, value), kind } : last && { ...addsAfter(last, value), kind });
    return false;
  }

  private listValue(): ParsedValue {
    this.i++;
    const items: ParsedValue[] = [];
    const stops = new Set([',', ']']);
    while (!this.done && !(this.peek()?.kind === 'punct' && this.peek()?.value === ']')) {
      const v = this.value(stops);
      if (v) items.push(v);
      else {
        const tok = this.peek();
        this.fail(tok, dslTexts().values.missingInList, tok && removes({ tokens: this.tokens }, tok));
      }
      if (this.peek()?.value === ',' && this.peek()?.kind === 'punct') this.i++;
      else break;
    }
    this.expect(']');
    return { t: 'list', items };
  }

  private objValue(): ParsedValue {
    this.i++;
    const entries: [string, ParsedValue][] = [];
    const stops = new Set([',', '}']);
    while (!this.done && !(this.peek()?.kind === 'punct' && this.peek()?.value === '}')) {
      const key = this.peek();
      if (!key || key.kind === 'punct') {
        this.fail(key, dslTexts().values.expectedFieldName);
        break;
      }
      this.i++;
      if (!this.expect(':')) break;
      const v = this.value(stops);
      if (v) entries.push([key.value, v]);
      if (this.peek()?.value === ',' && this.peek()?.kind === 'punct') this.i++;
      else break;
    }
    this.expect('}');
    return { t: 'obj', entries };
  }
}

function literal(text: string): string | number | boolean | null {
  if (isNumberText(text)) return Number(text);
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === 'null') return null;
  return text;
}

export function plain(v: ParsedValue): JsonValue {
  if (v.t === 'scalar') return v.value;
  if (v.t === 'list') return v.items.map(plain);
  return Object.fromEntries(v.entries.map(([k, e]) => [k, plain(e)]));
}

const TRUE_WORDS = new Set(['true', 'on', 'yes', 'si', 'sí']);
const FALSE_WORDS = new Set(['false', 'off', 'no']);

const POINT = /^\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*$/;

function readPoints(v: ParsedValue): JsonValue {
  if (v.t !== 'list') return plain(v);
  const points: JsonObject[] = [];
  for (const item of v.items) {
    const m = item.t === 'scalar' && typeof item.value === 'string' ? POINT.exec(item.text) : null;
    if (!m) return plain(v);
    points.push({ x: Number(m[1]), y: Number(m[2]) });
  }
  return points;
}

/** A time as the text writes it; undefined for a number without its unit. */
export const timeOf = (v: ParsedValue): number | undefined => (v.t === 'scalar' && v.bare ? durationMs(v.text) : undefined);

export function coerce(v: ParsedValue, kind: FieldKind): JsonValue {
  if (kind === 'points') return readPoints(v);
  if (typeof kind === 'object') return v.t === 'scalar' && v.bare && !(kind.num && isNumberText(v.text)) ? v.text : plain(v);
  if (kind === 'any') return plain(v);
  if (kind === 'rows') return v.t === 'list' ? v.items.map((row) => coerce(row, 'strs')) : plain(v);
  if (kind === 'strs') return v.t === 'list' ? v.items.map((e) => coerce(e, 'str')) : [coerce(v, 'str')];
  if (kind === 'idOrIds') return v.t === 'list' ? v.items.map((e) => coerce(e, 'str')) : coerce(v, 'str');
  if (v.t !== 'scalar') return plain(v);
  if (kind === 'ms') return timeOf(v) ?? v.value;
  switch (kind) {
    case 'str':
      return v.bare ? v.text : v.value;
    case 'num':
    case 'numOrStr':
      return v.bare && isNumberText(v.text) ? Number(v.text) : v.bare ? v.text : v.value;
    case 'bool':
      if (v.bare && TRUE_WORDS.has(v.text.toLowerCase())) return true;
      if (v.bare && FALSE_WORDS.has(v.text.toLowerCase())) return false;
      return v.value;
  }
}

export function formatAny(v: unknown): string {
  if (typeof v === 'string') return formatAttrText(v, false);
  if (typeof v === 'number' || typeof v === 'boolean' || v === null) return String(v);
  if (Array.isArray(v)) return `[${v.map(formatAny).join(', ')}]`;
  if (isObject(v)) {
    const entries = Object.entries(v).filter(([, e]) => e !== undefined);
    return `{${entries.map(([k, e]) => `${formatWord(k)}: ${formatAny(e)}`).join(', ')}}`;
  }
  return 'null';
}

const isPoint = (v: unknown): v is { x: number; y: number } => isObject(v) && typeof v.x === 'number' && typeof v.y === 'number' && Object.keys(v).length === 2;

export function formatValue(v: unknown, kind: FieldKind): string {
  if (kind === 'points' && Array.isArray(v) && v.every(isPoint)) return `[${v.map((p) => `${p.x} ${p.y}`).join(', ')}]`;
  if (kind === 'ms') {
    if (typeof v === 'number' && v >= 0 && Number.isSafeInteger(v)) return formatDuration(v);
    if (typeof v === 'string' && DURATION.test(v)) return quote(v);
  }
  if (typeof v === 'string') {
    const keep = kind === 'str' || kind === 'strs' || kind === 'idOrIds' || (typeof kind === 'object' && !kind.num);
    return formatAttrText(v, keep);
  }
  if (Array.isArray(v) && (kind === 'strs' || kind === 'idOrIds')) return `[${v.map((e) => formatValue(e, 'str')).join(', ')}]`;
  if (Array.isArray(v) && kind === 'rows') return `[${v.map((row) => formatValue(row, 'strs')).join(', ')}]`;
  return formatAny(v);
}
