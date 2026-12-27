import { isPunct } from '../../dsl/context.js';
import { ENDPOINT_WORD } from '../../dsl/endpoint.js';
import { formatWord, quote } from '../../dsl/lexer.js';
import { NOTE_SIDES, includes } from '../../dsl/vocab.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { HTTP_METHODS } from '../../model/data/types.js';
import { objects, str } from '../../model/parts/common.js';
import { isText, next, nextOnes, tail, textThenTail, type Place } from './ctx.js';
import { taskIds } from './facts.js';
import { keyHelp } from './help.js';
import { glyph, quotes, type Option } from './option.js';
import { SQL_TYPES } from './samples.js';
import { dayText, endOptions, pieceOptions } from './values.js';

/* The places of the lines that each type of diagram has for its own things. */

export const endpointPlaces: Place = (ctx) => {
  const { done } = ctx;
  const { methods, samples, name } = suggestTexts();
  if (done.length === 1) return [next({ label: samples.endpoint, help: name, picture: glyph('endpoint') })];
  if (done.length === 2) return nextOnes(HTTP_METHODS.map((label) => ({ label, help: methods[label], picture: glyph('endpoint') })));
  if (done.length === 3) return [next({ label: samples.path, help: suggestTexts().lines[ENDPOINT_WORD], picture: glyph('endpoint') })];
  return done.length === 4 ? tail(ctx) : [];
};

export const columnPlaces: Place = (ctx) => {
  if (ctx.done.length > 1) return ctx.done.length === 2 ? tail(ctx) : [];
  const own = objects(ctx.facts.diagram.entities).flatMap(({ columns }) => objects(columns).map(({ type }) => str(type)));
  return nextOnes([...new Set([...own.filter((type) => type !== ''), ...SQL_TYPES])].map((label) => ({ label, help: keyHelp('type', ''), picture: glyph('column') })));
};

/** `note over a, b : text` and `note right of a : text` */
export const notePlaces: Place = ({ done, facts }) => {
  const [, side, of] = done;
  const { side: sides } = suggestTexts().words;
  const text: Option = { label: ':', insert: ': ""', back: 1, help: suggestTexts().text, picture: glyph('text') };
  if (!side) return nextOnes(NOTE_SIDES.map((label) => ({ label: label === 'over' ? label : `${label} of`, help: sides[label], picture: glyph('word') })));
  if (done.some((tok) => isPunct(tok, ':'))) return [];
  if ((side.value === 'left' || side.value === 'right') && !of) return [next({ label: 'of', help: suggestTexts().onPiece, picture: glyph('word') })];
  const start = includes(NOTE_SIDES, side.value) ? (side.value === 'over' ? 2 : 3) : 1;
  return done.length === start || isPunct(done.at(-1), ',') ? nextOnes(endOptions(facts)) : [text];
};

export const markerPlaces: Place = (ctx) =>
  ctx.done.length === 1 ? [{ label: `"…" [date: ${dayText()}]`, insert: `${quote(suggestTexts().samples.task[1])} [date: ${dayText()}]`, help: suggestTexts().lines.marker, picture: glyph('time') }] : textThenTail(ctx, 1);

export const baselinePlaces: Place = (ctx) => {
  if (ctx.done.length > 1) return ctx.done.length === 2 ? tail(ctx) : [];
  const { baseline } = ctx.facts.diagram;
  const dates = `[start: ${dayText()}, end: ${dayText(7)}]`;
  const known = typeof baseline === 'object' && baseline !== null ? Object.keys(baseline) : [];
  return pieceOptions(ctx.facts, taskIds(ctx.facts).filter((id) => !known.includes(id))).map((option) => ({ ...option, insert: `${option.insert ?? option.label} ${dates}`, word: option.insert ?? option.label }));
};

export const seriesPlaces: Place = (ctx) => {
  const { done, facts } = ctx;
  const { categories } = facts.diagram;
  const amount = Array.isArray(categories) && categories.length > 0 ? categories.length : 3;
  const values = Array.from({ length: amount }, (_, i) => String(10 * (i + 1))).join(', ');
  const { samples, number } = suggestTexts();
  if (done.length === 1) return [{ label: `${samples.series} ${values}`, word: samples.series, help: number, picture: glyph('chart') }];
  if (done.length === 2) return [{ label: values, help: number, picture: glyph('chart') }];
  return isPunct(done.at(-1), ',') ? [] : tail(ctx);
};

export const controlPlaces: Place = (ctx) => (ctx.done.length === 1 && ctx.done[0]?.kind === 'word' ? [quotes(), ...tail(ctx)] : textThenTail(ctx, 1));

export const eventPlaces: Place = (ctx) => {
  const { done, facts } = ctx;
  const events = objects(facts.diagram.events);
  const used = (key: string): Option[] => [...new Set(events.map((event) => str(event[key])).filter((text) => text !== ''))].map((label) => ({ label: key === 'label' ? quote(label) : label, insert: key === 'label' ? quote(label) : formatWord(label), help: suggestTexts().used, picture: glyph('data') }));
  const { samples, text } = suggestTexts();
  if (done.length === 1) return [...nextOnes(used('key')), { label: quote(samples.event), help: text, picture: glyph('text') }];
  if (done.length === 2) return [...(isText(done[1]) ? [] : used('label')), ...tail(ctx)];
  return done.length === 3 ? tail(ctx) : [];
};
