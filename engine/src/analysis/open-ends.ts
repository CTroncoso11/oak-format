import { ARROWS, FENCE, formatOfHead, isFence, opensBlock, tokenize, type Token } from '../dsl/lexer.js';
import { analysisTexts } from '../i18n/analysis.js';
import { dslTexts } from '../i18n/dsl.js';
import { FORMAT_DATA } from '../model/look/rules.js';
import { isHexColor } from '../specs/color.js';

/* What a person leaves open while writing: quotes, brackets, a colour without quotes and a body. The text is read as if it was closed, so the rest of the line, and of the file, still says what it says. */

/** Text to put at a column of a line, both counted from 0. */
export interface Insert {
  line: number;
  at: number;
  text: string;
}

export interface OpenEnd {
  line: number;
  from: number;
  to: number;
  message: string;
  kind: 'close' | 'use';
  /** What closes it, or the word with its quotes. */
  text: string;
  inserts: Insert[];
}

export interface Closed {
  text: string;
  open: OpenEnd[];
  /** The place in the text of the person of a place of the closed one; all counted from 0. */
  ownPlace(line: number, col: number): { line: number; col: number };
  /** Whether a letter of the closed text is not in that of the person. */
  isAdded(line: number, col: number): boolean;
}

/** A colour that has only its second quote. */
const HALF_QUOTED = /^(#[\da-f]+)"/i;
const CLOSERS: Readonly<Record<string, string>> = { '[': ']', '{': '}' };

const isPunct = (tok: Token | undefined, value: string): boolean => tok?.kind === 'punct' && tok.value === value;

/** The brackets that nothing closes, from the outside in; undefined when they do not match, which the reader tells better. */
function openBrackets(tokens: readonly Token[]): Token[] | undefined {
  const stack: Token[] = [];
  for (const tok of tokens) {
    if (tok.kind !== 'punct') continue;
    if (CLOSERS[tok.value] !== undefined) stack.push(tok);
    else if (tok.value === ']' || tok.value === '}') {
      const last = stack.at(-1);
      if (last && CLOSERS[last.value] !== tok.value) return undefined;
      stack.pop();
    }
  }
  return stack;
}

/** Whether a bracket opens a list of attributes and is not a part of a text. */
function opensAttributes(tokens: readonly Token[], open: Token): boolean {
  if (open.value !== '[') return tokens[0]?.value === 'set';
  const at = tokens.indexOf(open);
  const [before, next] = [tokens[at - 1], tokens[at + 1]];
  if (at === 1 || next === undefined || before?.kind === 'str' || ARROWS.has(tokens[at - 2]?.value ?? '')) return true;
  return next.kind === 'word' && (isPunct(tokens[at + 2], ':') || /^[\w-]+:./.test(next.value));
}

/** Where quotes that nobody closed end: before what cannot be a part of their text. */
function endOfText(rest: string, isInBrackets: boolean): number {
  const stop = isInBrackets ? rest.search(/[,\]]/) : rest.search(/(?<!\s)\s+\[\s*[\w-]+\s*[:,\]]/);
  return stop >= 0 ? stop : rest.trimEnd().length;
}

interface Edit {
  /** In the line as it is now. */
  at: number;
  text: string;
}
type Found = Pick<OpenEnd, 'from' | 'to' | 'message' | 'kind' | 'text'> & { edits: Edit[] };

function openIn(raw: string): Found | undefined {
  const { tokens, errors, end } = tokenize(raw);
  const last = tokens.at(-1);
  if (!last) return undefined;
  if (errors.length > 0) {
    const at = last.start + 1 + endOfText(raw.slice(last.start + 1), (openBrackets(tokens) ?? []).length > 0);
    return { from: last.start, to: Math.max(at, last.start + 1), message: dslTexts().lexer.unclosedQuotes, kind: 'close', text: '"', edits: [{ at, text: '"' }] };
  }
  const [open, ...inner] = openBrackets(tokens) ?? [];
  const hex = HALF_QUOTED.exec(raw.slice(end))?.[1];
  if (isHexColor(hex) && (open || (tokens[0]?.value === 'color' && tokens.length === 2))) {
    return { from: end, to: end + hex.length + 1, message: analysisTexts().halfQuoted(hex), kind: 'use', text: `"${hex}"`, edits: [{ at: end, text: '"' }] };
  }
  if (!open || !opensAttributes(tokens, open)) return undefined;
  // The place of a box goes after its brackets.
  const place = open.value === '[' ? /(?<!\s)\s+@\s*-?[\d.]+\s*,\s*-?[\d.]+(?:\s*->\s*-?[\d.]+\s*,\s*-?[\d.]+)?(?:\s+locked)?\s*$/.exec(raw.slice(0, end)) : undefined;
  const text = [...inner.reverse(), open].map(({ value }) => CLOSERS[value] ?? '').join('');
  return { from: open.start, to: open.end, message: dslTexts().values.missing(CLOSERS[open.value] ?? ''), kind: 'close', text, edits: [{ at: place && place.index > open.end ? place.index : last.end, text }] };
}

/** A line can have a few things open; one that stays open after closing them is left to the reader. */
const ROUNDS = 6;

function closeLine(raw: string, line: number): { raw: string; open: OpenEnd[] } | undefined {
  let now = raw;
  const inserts: Insert[] = [];
  const open: OpenEnd[] = [];
  /** A column of the line as it was. */
  const ownOf = (at: number): number => {
    let shift = 0;
    for (const { at: own, text } of [...inserts].sort((a, b) => a.at - b.at)) {
      if (own + shift + text.length > at) return Math.min(own, at - shift);
      shift += text.length;
    }
    return at - shift;
  };
  for (let round = 0; round < ROUNDS; round++) {
    const found = openIn(now);
    if (!found) return open.length > 0 ? { raw: now, open } : undefined;
    const { edits, ...rest } = found;
    const own = edits.map(({ at, text }) => ({ line, at: ownOf(at), text }));
    const [from, to] = [ownOf(found.from), ownOf(found.to)];
    for (const { at, text } of edits) now = now.slice(0, at) + text + now.slice(at);
    const [only] = own;
    const before = open.find(({ kind, inserts: [insert] }) => kind === 'close' && insert?.at === only?.at);
    if (before && only && rest.kind === 'close') {
      before.text += only.text;
      before.inserts = [{ ...only, text: before.text }];
    } else open.push({ ...rest, line, from, to, inserts: own });
    inserts.push(...own);
  }
  return undefined;
}

const count = (raw: string, letters: string): number => [...raw].reduce((sum, letter) => sum + (letters.includes(letter) ? 1 : 0), 0);

/** Most lines have nothing open, and this says it without reading their words. */
function mayBeOpen(raw: string): boolean {
  let [quotes, brackets] = [0, 0];
  for (let i = 0; i < raw.length; i++) {
    const letter = raw[i];
    if (letter === '#' || letter === '\\') return true;
    if (letter === '"') quotes++;
    else if (letter === '[' || letter === '{') brackets++;
    else if (letter === ']' || letter === '}') brackets--;
  }
  return quotes % 2 === 1 || brackets !== 0;
}

/** The member of a class is a free text of UML. */
const isMember = (raw: string, type: string | undefined): boolean => type === 'class' && /^\s+(?!class\b|namespace\b)/.test(raw) && !/\s(?:\S*[-.]{2}\S*)\s/.test(raw);

const withoutReturn = (raw: string): string => (raw.endsWith('\r') ? raw.slice(0, -1) : raw);

/** The line after a body that nobody closed and that `opening` starts: after its JSON, or before the first empty line. */
export function endOfBody(lines: readonly string[], opening: number): number {
  const start = opening + 1;
  const first = lines[start]?.trim() ?? '';
  if (tokenize(withoutReturn(lines[opening] ?? '')).tokens[2]?.value !== 'json') {
    const empty = lines.findIndex((raw, i) => i >= start && raw.trim() === '');
    return empty < 0 ? lines.length : empty;
  }
  if (!/^[[{]/.test(first)) return start;
  let depth = 0;
  for (let i = start; i < lines.length; i++) {
    const bare = (lines[i] ?? '').replace(/"(?:\\.|[^"\\])*"/g, '');
    depth += count(bare, '[{') - count(bare, ']}');
    if (depth <= 0) return i + 1;
    if (bare.trim() === '') return i;
  }
  return lines.length;
}

/** `asWritten` are the lines that stay as they are. */
export function closeOpenEnds(text: string, asWritten: ReadonlySet<number> = new Set()): Closed {
  const own = text.split('\n');
  const lines: string[] = [];
  const open: OpenEnd[] = [];
  /** The lines of the closed text that only close a body. */
  const added: number[] = [];
  /** The lines that close a body, from the last one to the first. */
  const fences = own.flatMap((raw, i) => (isFence(raw) ? [i] : [])).reverse();
  let type: string | undefined;
  let hasBlocks = false;
  let line = 0;
  while (line < own.length) {
    const raw = withoutReturn(own[line] ?? '');
    if (type === undefined) {
      const { tokens } = tokenize(raw);
      type = tokens[0]?.value;
      hasBlocks = (formatOfHead(tokens) ?? 0) >= FORMAT_DATA;
    }
    if (hasBlocks && opensBlock(raw)) {
      while ((fences.at(-1) ?? Infinity) <= line) fences.pop();
      const close = fences.at(-1);
      const next = close === undefined ? endOfBody(own, line) : close + 1;
      lines.push(...own.slice(line, next));
      if (close === undefined) {
        const at = raw.lastIndexOf(FENCE);
        open.push({ line, from: at, to: at + FENCE.length, message: dslTexts().data.unclosedBlock, kind: 'close', text: FENCE, inserts: [{ line: next - 1, at: withoutReturn(own[next - 1] ?? '').length, text: `\n${FENCE}` }] });
        added.push(lines.push(FENCE) - 1);
      }
      line = next;
      continue;
    }
    const closed = mayBeOpen(raw) && !asWritten.has(line) && !isMember(raw, type) ? closeLine(raw, line) : undefined;
    if (closed) open.push(...closed.open);
    lines.push(closed?.raw ?? raw);
    line++;
  }
  return { text: open.length === 0 ? text : lines.join('\n'), open, ...placer(open, added) };
}

function placer(open: readonly OpenEnd[], added: readonly number[]): Pick<Closed, 'ownPlace' | 'isAdded'> {
  const inLines = new Map<number, Insert[]>();
  for (const insert of open.flatMap(({ inserts }) => inserts).sort((a, b) => a.at - b.at)) {
    if (!insert.text.startsWith('\n')) inLines.set(insert.line, [...(inLines.get(insert.line) ?? []), insert]);
  }
  const ownPlace: Closed['ownPlace'] = (written, col) => {
    const line = written - added.filter((other) => other < written).length;
    let shift = 0;
    for (const { at, text } of inLines.get(line) ?? []) {
      if (at + shift >= col) break;
      shift += Math.min(text.length, col - at - shift);
    }
    return { line, col: col - shift };
  };
  return { ownPlace, isAdded: (line, col) => added.includes(line) || ownPlace(line, col).col === ownPlace(line, col + 1).col };
}
