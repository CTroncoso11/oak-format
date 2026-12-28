import { BRAND_PREFIX } from '../model/icons/names.js';
import { inBrackets, type InBrackets } from './suggest/bracket.js';
import type { Ctx } from './suggest/ctx.js';
import { factsOf } from './suggest/facts.js';
import { packageAt, valueInText } from './suggest/four-options.js';
import { areaOf, keyOptions } from './suggest/keys.js';
import { best, type Option } from './suggest/option.js';
import { ownOf } from './suggest/own.js';
import { placeOptions } from './suggest/places.js';
import { spotAt, wordAt, type Spot } from './suggest/spot.js';
import { startOptions } from './suggest/starts.js';
import { attributesAt } from './suggest/tables.js';
import { openAt } from './suggest/tail.js';
import { valuesFor } from './suggest/values.js';
import type { Suggestion, Suggestions } from './types.js';

/** What can go in a piece of the line, given by its columns. */
interface Found {
  from: number;
  to: number;
  prefix: string;
  options: Option[];
  brands?: string;
}

/** `steps` needs two names, so after the first one there is another to write. */
const needsMore = ({ key, taken }: InBrackets): boolean => key === 'steps' && taken.length === 0;

const LASTS = ['duration', 'end', 'milestone'];
const STARTS = ['start', 'after'];
/** The attributes that say nothing without another one, by kind of line: any of the list will do, and the first one is offered. */
const PARTNERS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  heat: { data: ['on'] },
  edge: { fromColumns: ['toColumns'], toColumns: ['fromColumns'] },
  task: { after: LASTS, start: LASTS, duration: STARTS, end: STARTS },
};

/** What is left to write after a value: its brackets, and before the last one the attribute that has to go with it. `isWide` when it writes again the bracket that closes its list. */
function restOf({ key = '', used, isList, closers, isLast }: InBrackets, area: string): { rest: string; back?: number; isWide?: true } {
  const partners = ownOf(ownOf(PARTNERS, area), key) ?? [];
  const [first] = partners;
  if (first === undefined || !isLast || partners.some((other) => used.has(other))) return { rest: closers };
  if (!isList) return { rest: `, ${first}: ${closers}`, back: closers.length };
  if (area !== 'edge') return { rest: closers };
  return closers === '' ? { rest: `], ${first}: []`, back: 1, isWide: true } : { rest: `], ${first}: [${closers}`, back: closers.length };
}

function bracketOptions(ctx: Ctx, at: InBrackets): Found {
  const { facts, spot } = ctx;
  const head = spot.before.slice(0, at.open);
  const line = { area: areaOf(spot.kind, head), head, used: at.used, pack: packageAt(spot) };
  const attributes = attributesAt(facts, spot, at.open);
  const { from, to, prefix, closers, key } = at;
  if (key === undefined) {
    const options = keyOptions(attributes, line, facts);
    if (at.hasValue) return { from, to, prefix, options: options.map(({ label, help, picture }) => ({ label, help, picture })) };
    return { from, to, prefix, options: options.map((option) => ({ ...option, insert: (option.insert ?? option.label) + closers, back: option.back || option.more ? (option.back ?? 0) + closers.length : 0 })) };
  }
  const kind = ownOf(attributes.table, key);
  const isOwn = kind !== undefined || ['set', 'update', 'select', 'data'].includes(line.area);
  const values = isOwn ? valuesFor({ key, kind, ...line, taken: at.taken }, facts) : [];
  const { rest, back, isWide } = restOf(at, line.area);
  const options = values.map((option): Option => {
    const insert = option.insert ?? option.label;
    if (option.more) return { ...option, insert: insert + closers, back: closers.length };
    if (at.isList && needsMore(at)) return { ...option, insert: `${insert}, ${closers}`, back: closers.length, more: true };
    return { ...option, insert: insert + rest, ...(back === undefined ? {} : { back, more: true }) };
  });
  const end = isWide ? spot.raw.indexOf(']', to) + 1 : to;
  return { from, to: end, prefix, options, ...(key === 'icon' && isOwn && prefix.startsWith(BRAND_PREFIX) ? { brands: prefix.slice(BRAND_PREFIX.length) } : {}) };
}

/** Before anything else in the line, a template can bring all of it; with more after the caret, only its word goes in. */
const asWords = (options: readonly Option[]): Option[] => options.flatMap(({ word, label, insert, help, picture, search }) => (word === undefined && insert !== undefined && insert !== label ? [] : [{ label, insert: word ?? label, help, picture, ...(search ? { search } : {}) }]));

function wordOptions(ctx: Ctx): Found | undefined {
  const { spot } = ctx;
  if (spot.isQuoted) return undefined;
  const { word, from, to, done } = wordAt(spot);
  const own: Ctx = { ...ctx, done };
  const options = done.length === 0 ? startOptions(own) : placeOptions(own);
  const hasMore = spot.raw.slice(to).trim() !== '';
  return { from, to, prefix: word, options: hasMore ? asWords(options) : options };
}

/** The lines of a template take the indent of the line that they go in, also those after the caret. */
export function indented({ raw }: Spot, { insert, back = 0, ...item }: Suggestion): Suggestion {
  const indent = /^[ \t]*/.exec(raw)?.[0] ?? '';
  const under = (text: string): string => text.replaceAll('\n', `\n${indent}`);
  const end = insert.length - back;
  const after = under(insert.slice(end));
  return { ...item, insert: under(insert.slice(0, end)) + after, ...(back > 0 ? { back: after.length } : {}) };
}

/** What can go where the caret is, the best first. Undefined when there is nothing useful to say. `query` looks for something else than what is written. */
export function suggestAt(text: string, offset: number, query?: string): Suggestions | undefined {
  const spot = spotAt(text, Math.max(0, Math.min(offset, text.length)));
  if (!spot) return undefined;
  const ctx: Ctx = { facts: factsOf(text, spot), spot, done: spot.before };
  const at = openAt(spot.before).length > 0 ? inBrackets(spot) : undefined;
  const place: Found | undefined = valueInText(ctx) ?? (at ? bracketOptions(ctx, at) : openAt(spot.before).length > 0 ? undefined : wordOptions(ctx));
  if (!place) return undefined;
  const { from, to, prefix, options, brands } = place;
  const written = spot.raw.slice(from, to);
  const found = best(options, query ?? prefix).map((item) => indented(spot, item));
  // After `si:` the logos of the brands go on, and the word itself is not one of them.
  const items = brands === undefined ? found : found.filter(({ insert }) => insert !== BRAND_PREFIX);
  const isDone = items.length === 0 || (items.length === 1 && items[0]?.insert === written);
  if (isDone && brands === undefined) return undefined;
  return { from: spot.start + from, to: spot.start + to, prefix, items, ...(brands === undefined ? {} : { brands }) };
}
