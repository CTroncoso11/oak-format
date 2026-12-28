import { suggestTexts } from '../../i18n/suggest.js';
import { EFFECT_TARGET } from '../../model/four/types.js';
import { next, tail, type Place } from './ctx.js';
import { newFour, newPackage } from './four-options.js';
import { glyph, quotes } from './option.js';
import { timeOptions } from './values.js';

/* The places of the lines that came with format 4: value, template, transition, effect and package. */

export const constantPlaces: Place = ({ done, facts }) => {
  const { lines, samples } = suggestTexts();
  if (done.length === 1) return [next({ label: newFour(facts, 'values'), help: lines.value, picture: glyph('key') })];
  return done.length === 2 ? [quotes(samples.value[1])] : [];
};

export const templatePlaces: Place = (ctx) => {
  if (ctx.done.length === 1) return [next({ label: newFour(ctx.facts, 'templates'), help: suggestTexts().lines.template, picture: glyph('key') })];
  return ctx.done.length === 2 ? tail(ctx) : [];
};

export const transitionPlaces: Place = ({ done, facts }) => {
  if (done.length === 1) return [next({ label: newFour(facts, 'transitions'), help: suggestTexts().lines.transition, picture: glyph('motion') })];
  return done.length === 2 ? timeOptions('over') : [];
};

export const effectPlaces: Place = ({ done, facts, spot }) => {
  const { lines } = suggestTexts();
  if (done.length === 1) return [next({ label: newFour(facts, 'effects'), help: lines.effect, picture: glyph('action') })];
  if (done.length !== 2) return [];
  return [{ label: EFFECT_TARGET, help: lines.effectTarget, picture: glyph('node'), ...(spot.below > 0 ? {} : { insert: `${EFFECT_TARGET}\n  `, word: EFFECT_TARGET, more: true }) }];
};

export const packagePlaces: Place = (ctx) => {
  const { done, facts } = ctx;
  const { lines } = suggestTexts();
  if (done.length === 1) return [next({ label: newPackage(facts), help: lines.package, picture: glyph('packet') })];
  if (done.length === 2) return [{ label: '1', help: lines.packageVersion, picture: glyph('word') }];
  return done.length === 3 ? tail(ctx) : [];
};
