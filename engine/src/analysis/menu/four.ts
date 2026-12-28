import { isArrowTok, isPunct } from '../../dsl/context.js';
import { TEMPLATE_FIELDS } from '../../dsl/four.js';
import { formatWord, quote, type Token } from '../../dsl/lexer.js';
import { sharedWords } from '../../dsl/look.js';
import { menuTexts } from '../../i18n/menu.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { EFFECT_TARGET } from '../../model/four/types.js';
import { isGraphKind } from '../../model/graph-keys.js';
import { FORMAT_FOUR, isLookName } from '../../model/look/rules.js';
import { stripMarks } from '../../model/search.js';
import { namesOf } from '../four.js';
import { itemsOf } from '../suggest/bracket.js';
import type { Ctx } from '../suggest/ctx.js';
import { fresh, type Facts } from '../suggest/facts.js';
import { newFour } from '../suggest/four-options.js';
import { glyph } from '../suggest/option.js';
import { isTop, isUnder, type LineKind } from '../suggest/outline.js';
import { attributesAt } from '../suggest/tables.js';
import { tailStart } from '../suggest/tail.js';
import type { Picture, TextEdit } from '../types.js';
import type { Entry } from './entry.js';
import { allRowsOf, endWithin, hasKey, idAt, tailOf, type Row } from './rows.js';

/* What the line of the caret can turn into with the words of format 4. The drawing stays the same. */

type Kind = 'template' | 'constant' | 'chain' | 'effect';
const PICTURES: Readonly<Record<Kind, Picture>> = { template: glyph('style'), constant: glyph('key'), chain: glyph('arrow'), effect: glyph('action') };

interface Place {
  text: string;
  ctx: Ctx;
  rows: readonly Row[];
  row: Row;
}

/** The blanks that a line starts with. */
const blanks = ({ visit }: Row): string => /^[ \t]*/.exec(visit.line.raw)?.[0] ?? '';

/** Writes a definition in the diagram of the caret: after the last one of its kind, after any other, or after the first line. */
function defines({ text, rows }: Place, word: string, block: readonly string[]): TextEdit | undefined {
  const tops = rows.filter(({ visit }) => isTop(visit.holder) && visit.kind !== 'page');
  const [head, first = head] = tops;
  // A block goes on after its line, up to its quotes.
  const known = tops.filter(({ visit: { kind, line } }) => sharedWords(FORMAT_FOUR).includes(kind) && line.block === undefined);
  const after = known.filter(({ visit }) => visit.kind === word).at(-1) ?? known.at(-1);
  if (!head || !first) return undefined;
  const at = after ? endWithin(rows, after) : head.start + head.visit.line.raw.trimEnd().length;
  const indent = blanks(after ?? first);
  const next = tops.find(({ start }) => start > at);
  const isApart = next === undefined || known.includes(next) || text.slice(at, next.start).split('\n').length > 2;
  return { from: at, to: at, insert: `${block.map((line) => `\n${indent}${line}`).join('')}${isApart ? '' : '\n'}` };
}

const withDefinition = (own: TextEdit, definition: TextEdit | undefined): TextEdit[] => (definition ? [own, definition] : []);

/** A name in the file for what a person wrote: `Mi tienda` is `mi-tienda`. */
function nameFor(said: string, taken: readonly string[], fallback: string): string {
  const name = stripMarks(said.toLowerCase()).replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+/, '').slice(0, 30).replace(/-+$/, '');
  return fresh(isLookName(name) ? name : fallback, taken);
}

/** The attributes of a box go to a template, and the box asks for it. */
function template(place: Place): TextEdit[] {
  const { ctx, row } = place;
  const { facts, spot } = ctx;
  const { tokens, raw } = row.visit.line;
  const open = tailStart(tokens, 1);
  const tail = tailOf(row);
  if (!tail?.open || !tail.close || hasKey(row, 'as') || !Object.hasOwn(attributesAt(facts, { ...spot, tokens }, open).table, 'as')) return [];
  const items = itemsOf(tail.words).flatMap((words) => {
    const [first, last] = [words[0], words.at(-1)];
    return first && last ? [{ key: first.value.split(':')[0] ?? '', text: raw.slice(first.start, last.end) }] : [];
  });
  const isShared = ({ key }: { key: string }): boolean => Object.hasOwn(TEMPLATE_FIELDS, key);
  const shared = items.filter(isShared).map(({ text }) => text);
  if (shared.length === 0) return [];
  const name = nameFor(tokens[idAt(row, facts.type)]?.value ?? '', namesOf(facts.four, 'templates'), newFour(facts, 'templates'));
  const rest = items.filter((item) => !isShared(item)).map(({ text }) => text);
  const own = { from: row.start + tail.open.start, to: row.start + tail.close.end, insert: `[${[`as: ${name}`, ...rest].join(', ')}]` };
  return withDefinition(own, defines(place, 'template', [`template ${name} [${shared.join(', ')}]`]));
}

/** The lines whose text can have the name of a value; the ones about the whole diagram have more words. */
const TEXTS: readonly LineKind[] = ['zone', 'box', 'edge', 'step', 'packet', 'class', 'entity', 'participant', 'block', 'else', 'note', 'section', 'marker', 'idea', 'screen', 'event', 'group'];
const TEXT_WORDS: readonly (string | undefined)[] = ['title', 'lead', 'kicker'];

/** The text of the caret gets a name. */
function constant(place: Place): TextEdit[] {
  const { ctx, row } = place;
  const { facts, spot } = ctx;
  const { kind, line } = row.visit;
  if (!TEXTS.includes(kind) && !(kind === 'directive' && TEXT_WORDS.includes(line.tokens[0]?.value))) return [];
  const texts = line.tokens.slice(0, tailStart(line.tokens, 1)).filter((tok, i) => tok.kind === 'str' && (i > 0 || kind === 'idea') && tok.value.trim() !== '' && !tok.value.includes('{{'));
  const isEnd = spot.raw.slice(spot.col).trim() === '';
  const said = texts.find(({ start, end }) => start <= spot.col && spot.col <= end) ?? (isEnd ? texts.at(-1) : undefined);
  // In a class, the texts next to the arrow are how many there are.
  if (!said || (kind === 'edge' && !isPunct(line.tokens[line.tokens.indexOf(said) - 1], ':'))) return [];
  const name = nameFor(said.value, namesOf(facts.four, 'values'), newFour(facts, 'values'));
  return withDefinition({ from: row.start + said.start, to: row.start + said.end, insert: quote(`{{${name}}}`) }, defines(place, 'value', [`value ${name} ${quote(said.value)}`]));
}

interface Links {
  row: Row;
  words: readonly Token[];
  /** Its text and its attributes. */
  tail: string;
}

/** The connections of a line, when nothing would be lost if they went in another one. */
function linksOf(row: Row): Links | undefined {
  const { kind, line } = row.visit;
  const { tokens, raw, lexErrors } = line;
  const cut = tokens.findIndex((tok) => isPunct(tok, ':') || isPunct(tok, '['));
  const words = cut < 0 ? tokens : tokens.slice(0, cut);
  const isWhole = words.length > 2 && words.length % 2 === 1 && words.every((tok, i) => (i % 2 === 1 ? isArrowTok(tok) : tok.kind === 'word' && !isArrowTok(tok)));
  const last = tokens.at(-1);
  if (kind !== 'edge' || lexErrors.length > 0 || !isWhole || !last || raw.slice(last.end).trim() !== '') return undefined;
  return { row, words, tail: raw.slice(words.at(-1)?.end, last.end).trim() };
}

/** The connections next to the one of the caret that go on from it, with its same text and attributes. */
function chain({ ctx: { facts }, rows, row }: Place): TextEdit[] {
  const own = linksOf(row);
  if (!own || !isGraphKind(facts.type)) return [];
  const joined = [own];
  const isNext = (before: Links, after: Links): boolean => before.row.visit.line.no + 1 === after.row.visit.line.no && before.row.visit.holder === after.row.visit.holder && before.words.at(-1)?.value === after.words[0]?.value && before.tail === after.tail;
  const at = rows.indexOf(row);
  for (let i = at - 1, first = own; i >= 0; i--) {
    const before = linksOf(rows[i] ?? row);
    if (!before || !isNext(before, first)) break;
    joined.unshift((first = before));
  }
  for (let i = at + 1, last = own; i < rows.length; i++) {
    const after = linksOf(rows[i] ?? row);
    if (!after || !isNext(last, after)) break;
    joined.push((last = after));
  }
  const [first, last] = [joined[0], joined.at(-1)];
  if (!first || !last || joined.length < 2) return [];
  const written = joined.map(({ row: { visit }, words }, i) => visit.line.raw.slice(words[i === 0 ? 0 : 1]?.start, words.at(-1)?.end));
  return [{ from: first.row.start + (first.words[0]?.start ?? 0), to: last.row.start + last.row.visit.line.raw.trimEnd().length, insert: [...written, ...(own.tail === '' ? [] : [own.tail])].join(' ') }];
}

/** The piece of an action that an effect can change; undefined for the actions that name none, or more than one. */
function targetOf({ visit: { kind, line } }: Row): Token | undefined {
  const [word, first, on, piece] = line.tokens;
  if (kind !== 'action' || line.lexErrors.length > 0) return undefined;
  const at = word?.value === 'play' && on?.value === 'on' ? 3 : word && ['set', 'show', 'hide', 'count', 'write', 'camera'].includes(word.value) ? 1 : -1;
  const target = at === 3 ? piece : at === 1 ? first : undefined;
  const next = line.tokens[at + 1];
  if (!target || target.kind === 'punct' || isArrowTok(next) || isPunct(next, ',')) return undefined;
  return word?.value === 'camera' && ['all', 'follow'].includes(target.value) ? undefined : target;
}

/** The actions next to the one of the caret that are about the same piece go to an effect, and the step runs it. */
function effect(place: Place): TextEdit[] {
  const { text, ctx, rows, row } = place;
  const { visit } = row;
  const target = targetOf(row)?.value;
  if (target === undefined || isUnder(visit.holder, 'effect')) return [];
  const inside = (top: Row): Row[] => rows.filter((other) => other.start >= top.start && other.start <= endWithin(rows, top));
  const isSame = (top: Row | undefined): top is Row => top !== undefined && inside(top).every((other) => targetOf(other)?.value === target);
  if (!isSame(row)) return [];
  const beside = rows.filter((other) => other.visit.kind === 'action' && other.visit.holder === visit.holder);
  let first = beside.indexOf(row);
  let last = first;
  while (isSame(beside[first - 1])) first--;
  while (isSame(beside[last + 1])) last++;
  const picked = beside.slice(first, last + 1);
  const from = picked[0]?.start ?? row.start;
  const to = endWithin(rows, picked.at(-1) ?? row);
  const targets = picked.flatMap(inside).flatMap((one) => (targetOf(one) ? [{ start: one.start + (targetOf(one)?.start ?? 0), end: one.start + (targetOf(one)?.end ?? 0) }] : []));
  let actions = '';
  let at = from;
  for (const { start, end } of targets) {
    actions += text.slice(at, start) + EFFECT_TARGET;
    at = end;
  }
  actions += text.slice(at, to);
  const indent = blanks(row);
  const lines = actions.split('\n').flatMap((line) => (line.trim() === '' ? [] : [`  ${(line.startsWith(indent) ? line.slice(indent.length) : line.trimStart()).trimEnd()}`]));
  const name = newFour(ctx.facts, 'effects');
  return withDefinition({ from: from + indent.length, to, insert: `run ${name} on ${formatWord(target)}` }, defines(place, 'effect', [`effect ${name} ${EFFECT_TARGET}`, ...lines]));
}

const MAKERS: readonly (readonly [Kind, (place: Place) => TextEdit[]])[] = [
  ['chain', chain],
  ['effect', effect],
  ['template', template],
  ['constant', constant],
];

/** The same edits when what is between `from` and `to` has to be one of them. */
function around(text: string, from: number, to: number, edits: readonly TextEdit[]): Pick<Entry, 'insert' | 'also'> {
  const over = edits.find((edit) => edit.from < to && edit.to > from);
  if (!over) return { insert: text.slice(from, to), also: [...edits] };
  const start = Math.min(from, over.from);
  const end = Math.max(to, over.to);
  const sides = [{ from: start, to: from, insert: '' }, { from: to, to: end, insert: '' }].filter((side) => side.from < side.to);
  return { insert: text.slice(start, over.from) + over.insert + text.slice(over.to, end), also: [...sides, ...edits.filter((edit) => edit !== over)] };
}

/** What the line of the caret can turn into, for a menu that writes between `from` and `to`. */
export function fourEntries(text: string, ctx: Ctx, from: number, to: number): Entry[] {
  if (ctx.facts.format < FORMAT_FOUR) return [];
  const rows = allRowsOf(text, ctx.spot);
  const row = rows.find(({ start }) => start === ctx.spot.start);
  if (!row) return [];
  return MAKERS.flatMap(([kind, make]) => {
    const edits = make({ text, ctx, rows, row });
    const { title, help, search } = menuTexts().four[kind];
    return edits.length === 0 ? [] : [{ label: title, title, help, search, picture: PICTURES[kind], group: menuTexts().groups.four, ...around(text, from, to, edits) }];
  });
}
