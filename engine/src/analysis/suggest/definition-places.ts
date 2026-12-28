import { isPunct } from '../../dsl/context.js';
import { quote } from '../../dsl/lexer.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { BODY_FORMATS, COLUMN_TYPES } from '../../model/data/types.js';
import { objects } from '../../model/parts/common.js';
import { PALETTE } from '../../specs/color.js';
import { afterComma, next, nextOnes, tail, textThenTail, type Place } from './ctx.js';
import { hasData, type Facts } from './facts.js';
import { glyph, type Option } from './option.js';
import { freePalette } from './four-options.js';
import { BODY_SAMPLE, newBody, newColor, newMotion, newStyle } from './samples.js';
import { hexOptions, pieceOptions, timeOptions } from './values.js';

/* The places of the lines that give a name to something of the file: a colour, an animation, a dataset. */

const LABEL_MAX = 30;

/** A new definition, whole, in the place of its name. */
export function made(text: string, picture: Option['picture'], help = suggestTexts().nameAndText): Option {
  const [label = text] = text.split('\n');
  return { label: label.length > LABEL_MAX ? `${label.slice(0, LABEL_MAX - 1)}…` : label, insert: text, word: label.split(' ')[0] ?? label, help, picture };
}

export const colorPlaces: Place = (ctx) => {
  const { samples, name } = suggestTexts();
  if (ctx.done.length === 1) return [{ label: newColor(ctx.facts), word: samples.color, help: name, picture: { kind: 'color', value: PALETTE.teal } }];
  return ctx.done.length === 2 ? hexOptions() : [];
};

export const stylePlaces: Place = (ctx) => {
  if (ctx.done.length > 1) return ctx.done.length === 2 ? tail(ctx) : [];
  const { words, lines } = suggestTexts();
  return nextOnes([...Object.entries(words.style).map(([label, help]) => ({ label, help, picture: glyph('style') })), { label: newStyle(ctx.facts), help: lines.style, picture: glyph('style') }]);
};

export const motionPlaces: Place = (ctx) => {
  if (ctx.done.length === 1) return [made(newMotion(ctx.facts), glyph('motion'), suggestTexts().nameAndTime)];
  if (ctx.done.length === 2) return timeOptions('over');
  return ctx.done.length === 3 && hasData(ctx.facts) ? tail(ctx) : [];
};

export const palettePlaces: Place = (ctx) => {
  const { length } = ctx.done;
  if (length === 1) return nextOnes(freePalette(ctx).map((label) => ({ label, help: suggestTexts().colors[label], picture: { kind: 'color', value: PALETTE[label] } })));
  if (length === 2) return nextOnes(hexOptions());
  return length === 3 ? hexOptions() : [];
};

export const bodyPlaces: Place = (ctx) => {
  const { done, facts } = ctx;
  const { bodies, name } = suggestTexts();
  if (done.length === 1) return [next({ label: newBody(facts), help: name, picture: glyph('body') })];
  if (done.length === 2) return BODY_FORMATS.map((label) => ({ label, insert: `${label} ${quote(BODY_SAMPLE[label])}`, word: label, help: bodies[label], picture: glyph('body') }));
  return textThenTail(ctx, 3);
};

/** The pieces that wait for what happens when a person touches them: each one has only one. */
export function untapped(facts: Facts): Option[] {
  const tapped = new Set(objects(facts.diagram.taps).map(({ on }) => on));
  return pieceOptions(facts, facts.pieces.ids.filter((id) => !tapped.has(id)));
}

export const tapPlaces: Place = (ctx) => {
  const { done, facts } = ctx;
  if (done.length === 1) return [next({ label: 'tap', help: suggestTexts().words.tap.tap, picture: glyph('action') })];
  if (done.length > 2) return done.length === 3 ? tail(ctx) : [];
  return ctx.spot.below > 0 ? pieceOptions(facts) : untapped(facts).map(({ label, insert = label, ...option }) => ({ ...option, label, insert: `${insert}\n  `, word: insert, more: true }));
};

/** `columns id number, producto text` */
export const columnsPlaces: Place = ({ done }) => {
  const { columns } = suggestTexts().words;
  const [name, ...more] = done.slice(afterComma(done, 1));
  return name && more.length === 0 ? COLUMN_TYPES.map((label) => ({ label, help: columns[label], picture: glyph('column') })) : [];
};

/** `cliente: 4` of a packet and of a scenario: its brackets go after the value. */
export const valuePlaces =
  (start: number): Place =>
  (ctx) =>
    ctx.done.length > start + 2 && isPunct(ctx.done.at(-2), ':') ? tail(ctx) : [];
