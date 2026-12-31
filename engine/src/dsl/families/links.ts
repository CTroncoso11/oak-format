import { dslTexts } from '../../i18n/dsl.js';
import { lookTexts } from '../../i18n/look.js';
import { FORMAT_FOUR } from '../../model/look/rules.js';
import { isArrowTok, writeAttrs } from '../context.js';
import type { DocParser, DocWriter } from '../document.js';
import { formatText, formatWord, quote, type SourceLine, type Token } from '../lexer.js';
import { isObject, type FieldTable } from '../values.js';
import { join } from './shared.js';
import { listOf } from '../../model/read-json.js';

/* The connections of a diagram, one in a line or several in a chain: `a -> b -> c : text [attrs]`. */

/* ---------- reading ---------- */

interface Link {
  /** The line with the words of this connection only, and what goes for all of them. */
  line: SourceLine;
  arrow: Token;
}

const isId = (tok: Token | undefined): boolean => tok !== undefined && tok.kind !== 'punct' && !isArrowTok(tok);

/** `hasCards`: a text beside an arrow is a cardinality, `a "1" --> "*" b`. */
export function linksOf(line: SourceLine, hasCards = false): Link[] {
  const t = line.tokens;
  const heads: { words: Token[]; arrow: Token }[] = [];
  let from = 0;
  for (;;) {
    const at = hasCards && t[from + 1]?.kind === 'str' ? from + 2 : from + 1;
    const arrow = t[at];
    if (!arrow || !isArrowTok(arrow)) break;
    const to = hasCards && t[at + 1]?.kind === 'str' && isId(t[at + 2]) ? at + 2 : at + 1;
    const hasEnd = isId(t[to]);
    heads.push({ words: t.slice(from, hasEnd ? to + 1 : at + 1), arrow });
    from = hasEnd ? to : at + 1;
    if (!hasEnd) break;
  }
  const isWhole = heads.length > 0 && isId(t[from]);
  const rest = t.slice(isWhole ? from + 1 : from);
  return heads.map(({ words, arrow }) => ({ line: { ...line, tokens: [...words, ...rest] }, arrow }));
}

/** Reads each connection of a line with `readOne`, which adds it to the list `key`. A chain needs `format 4`: before it, only its first one is read. */
export function readLinks(doc: DocParser, line: SourceLine, key: string, readOne: (line: SourceLine) => void, hasCards = false): void {
  const links = linksOf(line, hasCards);
  const [first, second] = links;
  if (!first || !second) {
    readOne(line);
    return;
  }
  if (!doc.hasFour) {
    doc.error(line, lookTexts().needsFormat(FORMAT_FOUR), second.arrow);
    readOne(first.line);
    return;
  }
  const before = doc.errors.length;
  for (const { line: own, arrow } of links) {
    const at = listOf(doc.data[key]).length;
    readOne(own);
    if (listOf(doc.data[key]).length > at) doc.mark([key, at], own, arrow);
  }
  const found = doc.errors.splice(before);
  const placeOf = (i: number): string => [found[i]?.line, found[i]?.col, found[i]?.message].join('\0');
  const places = found.map((_, i) => placeOf(i));
  doc.errors.push(...found.filter((_, i) => places.indexOf(placeOf(i)) === i));
}

/** Only the first connection of a line, for a diagram where each one goes on its own line. */
export function readOnlyLink(doc: DocParser, line: SourceLine, readOne: (line: SourceLine) => void): void {
  const [first, second] = linksOf(line);
  if (second) doc.error(line, dslTexts().sequence.noChains, second.arrow);
  readOne(second && first ? first.line : line);
}

/* ---------- writing ---------- */

/** A connection as its line says it: `skip` are the fields that the arrow and its cardinalities already say. */
export interface WrittenLink {
  link: Record<string, unknown>;
  arrow: string;
  fromCard?: string;
  toCard?: string;
  skip?: readonly string[];
}

function isSame(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => isSame(item, b[i]));
  if (!isObject(a) || !isObject(b)) return Object.is(a, b);
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  return keys.every((key) => isSame(Object.hasOwn(a, key) ? a[key] : undefined, Object.hasOwn(b, key) ? b[key] : undefined));
}

const idText = (id: unknown): string => formatWord(String(id));
const cardText = (card: string | undefined): string | undefined => (card === undefined ? undefined : quote(card));

function follows(next: WrittenLink, last: WrittenLink): boolean {
  if (next.link.from !== last.link.to || next.arrow !== last.arrow || next.fromCard !== last.fromCard || next.toCard !== last.toCard) return false;
  // `a --> "b c" "1" --> d` would be read with "b c" as the cardinality of `1`.
  if (next.fromCard !== undefined && last.toCard === undefined && idText(next.link.from).startsWith('"')) return false;
  const { from: _from, to: _to, ...own } = next.link;
  const { from: _lastFrom, to: _lastTo, ...before } = last.link;
  return isSame(own, before);
}

/** Writes the connections in their order. With `format 4`, neighbours that follow one another and say the same go in one line. */
export function writeLinks(w: DocWriter, links: readonly WrittenLink[], table: FieldTable): void {
  const lines: WrittenLink[][] = [];
  for (const link of links) {
    const line = lines.at(-1);
    const last = line?.at(-1);
    if (w.hasFour && line && last && follows(link, last)) line.push(link);
    else lines.push([link]);
  }
  for (const line of lines) {
    const [first] = line;
    if (!first) continue;
    const ends = line.map(({ link, arrow, fromCard, toCard }) => join(cardText(fromCard), arrow, cardText(toCard), idText(link.to)));
    const label = typeof first.link.label === 'string' ? `: ${formatText(first.link.label)}` : undefined;
    const skip = ['from', 'to', ...(first.skip ?? []), ...(label ? ['label'] : [])];
    w.line(0, idText(first.link.from), ...ends, label, writeAttrs(first.link, table, { skip }));
  }
}
