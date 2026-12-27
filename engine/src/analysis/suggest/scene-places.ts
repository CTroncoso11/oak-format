import { isArrowTok, isPunct } from '../../dsl/context.js';
import { formatWord, quote } from '../../dsl/lexer.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { DURATION } from '../../model/duration.js';
import { FREE_SHAPE_KINDS, MOTION_PRESETS } from '../../model/kinds.js';
import { objects, str } from '../../model/parts/common.js';
import { isText, next, textThenTail, type Place } from './ctx.js';
import { datasetsIn, fresh, hasLook, joinedTo } from './facts.js';
import { keyHelp, shapeHelp } from './help.js';
import { arrowOptions, targetOptions } from './links.js';
import { glyph, quotes, type Option } from './option.js';
import { pieceOptions } from './values.js';

/* The places of the lines that move things or that are on top of the drawing. */

/** The calls of a trace go where there is a connection. */
export const callPlaces: Place = ({ done, facts }) => {
  const [from, arrow] = done;
  if (!from || done.length > 2) return [];
  if (!isArrowTok(arrow)) return done.length === 1 ? arrowOptions('sankey') : [];
  const known = joinedTo(facts, from.value);
  return targetOptions(facts, from.value).sort((a, b) => Number(known.has(b.label)) - Number(known.has(a.label)));
};

/** The free shapes whose text or whose size does not come alone. */
const SHAPE_SAMPLE: Readonly<Record<string, (text: string, data: string | undefined) => string>> = {
  arrow: () => 'arrow @ 0,0 -> 120,0',
  icon: () => 'icon [icon: mail] @ 0,0',
  table: (text) => `table [rows: [[${text}]]] @ 0,0`,
  chart: (text, data) => `chart ${quote(text)} [chart: bar, data: ${data}] @ 0,0`,
};

export const shapePlaces: Place = (ctx) => {
  const { done, facts } = ctx;
  const { samples } = suggestTexts();
  if (done.length === 1) return [next({ label: fresh(samples.shape[0], facts.pieces.ids), help: suggestTexts().name, picture: glyph('node') })];
  if (done.length > 2) return textThenTail(ctx, 3);
  const [data] = datasetsIn(facts).map(([name]) => formatWord(name));
  const text = samples.shape[1];
  return FREE_SHAPE_KINDS.filter((kind) => kind !== 'chart' || data !== undefined).map((label) => ({
    label,
    insert: SHAPE_SAMPLE[label]?.(text, data) ?? `${label} ${quote(text)} @ 0,0`,
    word: label,
    help: shapeHelp(label),
    picture: glyph(label === 'chart' ? 'chart' : label === 'arrow' ? 'arrow' : label === 'table' ? 'table' : label === 'text' ? 'text' : 'node'),
  }));
};

export const commentPlaces: Place = (ctx) => {
  const { comment } = suggestTexts().samples;
  const label = `${fresh('c1', objects(ctx.facts.diagram.comments).map(({ id }) => str(id)))} ${quote(comment)} @ 0,0`;
  return ctx.done.length === 1 ? [{ label, word: 'c1', help: suggestTexts().nameAndText, picture: glyph('text') }] : textThenTail(ctx, 2);
};

export const animatePlaces: Place = ({ done, spot, facts }) => {
  const { preset } = suggestTexts().words;
  const others = spot.tokens.filter(({ end }) => end !== spot.col).map(({ value }) => value);
  const has = (words: readonly string[]): boolean => others.some((word) => words.includes(word));
  if (done.some(({ kind }) => kind !== 'word')) return [];
  const presets = hasLook(facts) ? [...MOTION_PRESETS].sort((a, b) => Number(b === 'scene') - Number(a === 'scene')) : MOTION_PRESETS;
  return [
    ...(has(MOTION_PRESETS) ? [] : presets.map((label) => ({ label, help: preset[label], picture: glyph('motion') }))),
    ...(has(['loop', 'once']) ? [] : (['loop', 'once'] as const).map((label) => ({ label, help: preset[label], picture: glyph('word') }))),
    ...(others.some((word) => DURATION.test(word)) ? [] : [{ label: '8s', help: keyHelp('over', ''), picture: glyph('time') }]),
  ];
};

/** `step a, b -> c : "Text" hold 2s` */
export const stepPlaces: Place = ({ done, facts, spot }) => {
  const last = done.at(-1);
  const { hold } = suggestTexts().words;
  const holds = Object.entries(hold).map(([label, help]) => ({ label, help, picture: glyph('time') }));
  const isEnd = spot.raw.slice(spot.col).trim() === '';
  const label: Option = { label: ':', insert: ': ""', back: 1, help: suggestTexts().text, picture: glyph('text') };
  if (last?.value === 'hold' && done.length > 1) return holds;
  if (done.at(-2)?.value === 'hold') return [];
  const text = done.findIndex((tok) => isPunct(tok, ':'));
  if (text >= 0) return isEnd && text === done.length - 2 && isText(last) ? holds.map((option) => ({ ...option, label: `hold ${option.label}` })) : text === done.length - 1 ? [quotes()] : [];
  if (done.length === 1) return [...(isEnd ? [label] : []), ...pieceOptions(facts)];
  if (last?.value === '->') return targetOptions(facts, done.at(-2)?.value ?? '');
  if (isPunct(last, ',')) return pieceOptions(facts);
  return isEnd ? [label, ...holds.map((option) => ({ ...option, label: `hold ${option.label}` }))] : [];
};
