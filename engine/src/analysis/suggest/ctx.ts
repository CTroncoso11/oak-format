import { isPunct } from '../../dsl/context.js';
import { formatWord, quote, type Token } from '../../dsl/lexer.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { fresh, type Facts } from './facts.js';
import { packageAt } from './four-options.js';
import { areaOf, tailOptions } from './keys.js';
import { glyph, quotes, type Option } from './option.js';
import type { Spot } from './spot.js';
import { attributesAt } from './tables.js';

/** What a place of a line needs to say what goes in it. */
export interface Ctx {
  facts: Facts;
  spot: Spot;
  /** The words before the one that is being written. */
  done: readonly Token[];
}

/** One more word of the line, after which there is something more to write. */
export const next = (option: Option): Option => ({ ...option, insert: `${option.insert ?? option.label} `, more: true, word: option.insert ?? option.label });

export const nextOnes = (options: readonly Option[]): Option[] => options.map(next);

/** What goes in the places of a kind of line. */
export type Place = (ctx: Ctx) => Option[];

export type NameAndText = readonly [id: string, text: string];

/** A name that is free, and its text: `caja-2 "Caja"`. */
export const named = ([id, text]: NameAndText, taken: Iterable<string>): string => `${formatWord(fresh(id, taken))} ${quote(text)}`;

/** The first letter of a name in capitals, to be its title. */
export const titled = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1).replaceAll('-', ' ');

export const titleOption = (id: string): Option => next({ label: quote(titled(id)), help: suggestTexts().lines.title, picture: glyph('text') });

/** The brackets of a line that is whole, with what it is asked for the most. */
export function tail({ facts, spot, done }: Ctx): Option[] {
  const [first] = done;
  if (!first || spot.raw.slice(spot.col).trim() !== '') return [];
  return tailOptions(attributesAt(facts, { ...spot, tokens: done }, done.length), { area: areaOf(spot.kind, done), head: done, used: new Map(), pack: packageAt(spot) }, facts);
}

/** The place after the last comma of a line, not before `start`. */
export const afterComma = (tokens: readonly Token[], start: number): number => tokens.reduce((at, tok, i) => (i >= start && isPunct(tok, ',') ? i + 1 : at), start);

export const isText = (tok: Token | undefined): boolean => tok?.kind === 'str';

/** The text of a line that can have brackets after it: empty quotes, and then the brackets. */
export function textThenTail(ctx: Ctx, at: number, help?: string): Option[] {
  if (ctx.done.length === at) return [quotes(help), ...tail(ctx)];
  return ctx.done.length === at + 1 && isText(ctx.done[at]) ? tail(ctx) : [];
}
