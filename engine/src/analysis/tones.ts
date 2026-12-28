import { LOCKED_WORD, isArrowTok, isPunct } from '../dsl/context.js';
import { FENCE, FORMAT_KEYWORD, isNumberText, tokenize, type SourceLine, type Token } from '../dsl/lexer.js';
import { DURATION } from '../model/duration.js';
import { EFFECT_TARGET } from '../model/four/types.js';
import { FORMAT_FOUR } from '../model/look/rules.js';
import { PAINT_KEYS } from '../model/look/resolve.js';
import { PALETTE, isHexColor, isPaletteName, longHex } from '../specs/color.js';
import { blockEnd, isUnder, outlineOf, type LineKind, type Visit } from './suggest/outline.js';
import { tailStart } from './suggest/tail.js';
import { shapeOf } from './suggest/tone-shapes.js';
import type { Tone, ToneToken } from './types.js';

/** The hex of each own colour that a line sees. */
type Colors = ReadonlyMap<string, string>;

const PERCENT = /^-?\d+(\.\d+)?%$/;
const isAmount = (word: string): boolean => isNumberText(word) || DURATION.test(word) || PERCENT.test(word);
const isPaint = (key: string | undefined): boolean => key === 'burstColor' || PAINT_KEYS.some((known) => known === key);

function hexOf(value: string, colors: Colors): string | undefined {
  if (isHexColor(value)) return longHex(value);
  return isPaletteName(value) ? PALETTE[value] : colors.get(value);
}

/** A bracket that is open. In a list, all its words are values of the attribute that has it. */
interface Frame {
  key?: string;
  isList: boolean;
}

/** `{{version}}`, the name of a value inside a text. */
const VALUE_REF = /\{\{[a-z][a-z0-9-]*\}\}/g;

/** Paints one line, from left to right. */
class Brush {
  readonly tones: ToneToken[] = [];

  constructor(
    private readonly tokens: readonly Token[],
    private readonly colors: Colors,
    /** Whether `color` is a colour here, and not a column. */
    private readonly hasPaint: boolean,
    private readonly raw: string,
    private readonly hasFour: boolean,
    private readonly isInEffect: boolean,
  ) {}

  put(from: number, to: number, tone: Tone, color?: string): void {
    this.tones.push(color === undefined ? { from, to, tone } : { from, to, tone, color });
  }

  /** `isColor`: a name is one of a colour here. */
  token(tok: Token, tone: Tone, isColor = false): void {
    if (this.isInEffect && tok.kind === 'word' && tok.value === EFFECT_TARGET) this.put(tok.start, tok.end, 'keyword');
    else if (tok.kind === 'punct') this.put(tok.start, tok.end, 'punct');
    else if (tok.kind === 'str') this.text(tok.start, tok.end, 'string', isHexColor(tok.value) || isColor ? hexOf(tok.value, this.colors) : undefined);
    else if (tone === 'value' || tone === 'number') this.put(tok.start, tok.end, isAmount(tok.value) ? 'number' : 'value', isColor ? hexOf(tok.value, this.colors) : undefined);
    else this.put(tok.start, tok.end, tone !== 'label' && isArrowTok(tok) ? 'arrow' : tone);
  }

  /** A text, whose values have their own colour. */
  private text(from: number, to: number, tone: Tone, color?: string): void {
    let at = from;
    for (const { index, 0: ref } of this.hasFour ? this.raw.slice(from, to).matchAll(VALUE_REF) : []) {
      const open = from + index;
      const end = open + ref.length;
      if (open > at) this.put(at, open, tone);
      this.put(open, open + 2, 'punct');
      this.put(open + 2, end - 2, 'value');
      this.put(end - 2, end, 'punct');
      at = end;
    }
    if (at < to) this.put(at, to, tone, color);
  }

  /** Some words that are only one thing: a text, or a value with spaces. */
  joined(start: number, end: number, tone: Tone): void {
    const [first, last] = [this.tokens[start], this.tokens[end - 1]];
    if (!first || !last || start >= end) return;
    if (first.kind === 'str' || end - start === 1) for (const tok of this.tokens.slice(start, end)) this.token(tok, tone);
    else this.text(first.start, last.end, tone);
  }

  cells(start: number, end: number): void {
    let first = start;
    for (let i = start; i <= end; i++) {
      const tok = this.tokens[i];
      if (i < end && !isPunct(tok, ',')) continue;
      this.joined(first, i, 'value');
      if (i < end && tok) this.token(tok, 'punct');
      first = i + 1;
    }
  }

  columns(start: number, end: number): void {
    this.tokens.slice(start, end).forEach((tok, i, all) => this.token(tok, i === 0 || isPunct(all[i - 1], ',') ? 'id' : 'keyword'));
  }

  /** Names, and the text that a `:` can start. */
  names(start: number, end: number): void {
    const colon = this.tokens.findIndex((tok, i) => i >= start && i < end && isPunct(tok, ':'));
    const last = colon < 0 ? end : colon;
    for (const tok of this.tokens.slice(start, last)) this.token(tok, 'id');
    if (colon >= 0) this.afterColon(colon, end, 'label');
  }

  afterColon(colon: number, end: number, tone: Tone): void {
    const mark = this.tokens[colon];
    if (mark) this.token(mark, 'punct');
    this.joined(colon + 1, end, tone);
  }

  /** The brackets and the place of a line, or its `key: value` when it has them without brackets. */
  attrs(start: number, frames: Frame[]): void {
    for (let i = start; i < this.tokens.length; i++) {
      const tok = this.tokens[i];
      if (!tok) continue;
      const frame = frames.at(-1);
      if (tok.kind === 'punct') this.bracket(tok, frames, frame);
      else if (!frame) this.token(tok, tok.value === LOCKED_WORD ? 'keyword' : 'value');
      else if (frame.key !== undefined) this.token(tok, 'value', this.hasPaint && isPaint(frame.key));
      else if (isPunct(this.tokens[i + 1], ':')) {
        frame.key = tok.value;
        this.put(tok.start, tok.end, 'key');
      } else if (tok.kind === 'word' && tok.value.indexOf(':') > 0) this.pair(tok);
      else this.token(tok, 'key');
    }
  }

  private bracket(tok: Token, frames: Frame[], frame: Frame | undefined): void {
    this.token(tok, 'punct');
    if (tok.value === '[') frames.push(frame?.key === undefined ? { isList: false } : { key: frame.key, isList: true });
    else if (tok.value === '{') frames.push({ isList: false });
    else if (tok.value === ']' || tok.value === '}') frames.pop();
    else if (tok.value === ',' && frame && !frame.isList) delete frame.key;
  }

  /** `id:1042` is one word of the reader. */
  private pair({ value, start, end }: Token): void {
    const colon = value.indexOf(':');
    this.put(start, start + colon, 'key');
    this.put(start + colon, start + colon + 1, 'punct');
    this.token({ kind: 'word', value: value.slice(colon + 1), start: start + colon + 1, end }, 'value', this.hasPaint && isPaint(value.slice(0, colon)));
  }
}

/** The lines whose attributes have the names of the columns of a table. */
const isOfData = ({ kind, line: { tokens } }: Visit): boolean => kind === 'query' || kind === 'case' || (kind === 'shape' && tokens[2]?.value === 'chart') || (kind === 'action' && ['update', 'select', 'data'].includes(tokens[0]?.value ?? ''));

const HOLD = 'hold';

/** The words of a step before its `hold 2s`. */
const holdAt = (kind: LineKind, tokens: readonly Token[], end: number): number => (kind === 'step' && tokens[end - 2]?.kind === 'word' && tokens[end - 2]?.value === HOLD ? end - 2 : end);

const isInEffect = ({ kind, holder }: Visit): boolean => kind === 'action' && isUnder(holder, 'effect');

function paintLine(visit: Visit, colors: Colors): ToneToken[] {
  const { kind, line } = visit;
  const { tokens, raw } = line;
  const brush = new Brush(tokens, colors, !isOfData(visit), raw, visit.env.format >= FORMAT_FOUR, isInEffect(visit));
  const { head, rest } = shapeOf(visit);
  const isPairs = rest === 'pairs';
  const tail = tailStart(tokens, Math.min(1, head.length));
  const start = Math.min(head.length, tail);
  tokens.slice(0, start).forEach((tok, i) => brush.token(tok, head[i] ?? 'label', kind === 'color' && i === 2));
  if (isPairs) brush.attrs(start, [{ isList: false }]);
  else {
    const end = holdAt(kind, tokens, tail);
    if (rest === 'names') brush.names(start, end);
    else if (isPunct(tokens[start], ':') && start < end) brush.afterColon(start, end, rest === 'text' ? 'label' : 'value');
    else if (rest === 'text') brush.joined(start, end, 'label');
    else if (rest === 'cells') brush.cells(start, end);
    else if (rest === 'columns') brush.columns(start, end);
    else for (const tok of tokens.slice(start, end)) brush.token(tok, kind === 'head' && tok.value === FORMAT_KEYWORD ? 'keyword' : 'value');
    tokens.slice(end, tail).forEach((tok, i) => brush.token(tok, i === 0 ? 'keyword' : 'value'));
    brush.attrs(tail, []);
  }
  const after = tokens.at(-1)?.end ?? 0;
  const fence = line.block === undefined ? -1 : raw.indexOf(FENCE, after);
  if (fence >= 0) brush.put(fence, fence + FENCE.length, 'punct');
  paintComment(raw, Math.max(after, fence < 0 ? 0 : fence + FENCE.length), brush.tones);
  return brush.tones;
}

/** After its last word, a line can only have a comment. */
function paintComment(raw: string, after: number, tones: ToneToken[]): void {
  const from = raw.indexOf('#', after);
  if (from >= 0) tones.push({ from, to: raw.trimEnd().length, tone: 'comment' });
}

/** The own colours of each page, with the shared ones, which go in all of them. */
function colorsOf(visits: readonly Visit[]): (page: number | undefined) => Colors {
  const byPage = new Map<number | undefined, Map<string, string>>([[undefined, new Map()]]);
  const shared = visits.filter(({ kind }) => kind === 'color');
  for (const { env, line } of shared) {
    const [, name, value] = line.tokens;
    if (!name || !value || !isHexColor(value.value)) continue;
    const page = byPage.get(env.page) ?? new Map(byPage.get(undefined));
    page.set(name.value, longHex(value.value));
    byPage.set(env.page, page);
  }
  return (page) => byPage.get(page) ?? byPage.get(undefined) ?? new Map();
}

/** A line of a text that cannot be read whole. */
function looseVisit(raw: string, no: number): Visit {
  const { tokens } = tokenize(raw);
  const line: SourceLine = { no, indent: 0, raw, tokens, lexErrors: [], children: [] };
  return { line, kind: 'unknown', env: { type: '', format: 1 } };
}

/** The lines of the last text, by all that gives them their colours. One that did not change keeps its same list. */
let known = new Map<string, ToneToken[]>();
let last: { text: string; tones: ToneToken[][] } | undefined;

/** The colour of each piece of a text, line by line. It never throws, and the list of a line that did not change is the same object. */
export function tonesOf(text: string): ToneToken[][] {
  if (last?.text === text) return last.tones;
  const raws = text.split('\n').map((raw) => (raw.endsWith('\r') ? raw.slice(0, -1) : raw));
  const outline = outlineOf(text);
  const byLine = new Map(outline.map((visit) => [visit.line.no, visit]));
  const colors = colorsOf(outline);
  const next = new Map<string, ToneToken[]>();
  const keep = (key: string, make: () => ToneToken[]): ToneToken[] => {
    const tones = next.get(key) ?? known.get(key) ?? make();
    next.set(key, tones);
    return tones;
  };
  const names = new Map<Colors, string>();
  const nameOf = (seen: Colors): string => {
    const name = names.get(seen) ?? [...seen].join();
    names.set(seen, name);
    return name;
  };
  const tones: ToneToken[][] = [];
  while (tones.length < raws.length) {
    const no = tones.length + 1;
    const raw = raws[no - 1] ?? '';
    const visit = byLine.get(no) ?? (outline.length === 0 ? looseVisit(raw, no) : undefined);
    if (!visit) {
      tones.push(keep(`#${raw}`, () => commentOnly(raw)));
      continue;
    }
    const seen = colors(visit.env.page);
    tones.push(keep(`${visit.kind} ${visit.env.type} ${visit.env.format} ${isInEffect(visit)} ${nameOf(seen)}\n${visit.line.block === undefined ? '' : FENCE}${raw}`, () => paintLine(visit, seen)));
    if (visit.line.block === undefined) continue;
    const end = blockEnd(visit.line, raws);
    for (let at = no; at <= end && at < raws.length; at++) {
      const isClosing = at === end && (raws[at] ?? '').trim() === FENCE;
      tones.push(keep(`${isClosing ? 'fence' : 'raw'}\n${raws[at] ?? ''}`, () => rawLine(raws[at] ?? '', isClosing ? 'punct' : 'raw')));
    }
  }
  known = next;
  last = { text, tones };
  return tones;
}

function commentOnly(raw: string): ToneToken[] {
  const tones: ToneToken[] = [];
  paintComment(raw, 0, tones);
  return tones;
}

function rawLine(raw: string, tone: Tone): ToneToken[] {
  const from = raw.length - raw.trimStart().length;
  const to = raw.trimEnd().length;
  return from < to ? [{ from, to, tone }] : [];
}
