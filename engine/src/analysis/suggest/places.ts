import { isNumberText, quote } from '../../dsl/lexer.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { actionPlaces } from './acts.js';
import { isText, next, nextOnes, tail, textThenTail, titleOption, type Ctx, type Place } from './ctx.js';
import { endsIn } from './facts.js';
import { boxWords, directiveKind } from './families.js';
import { headPlaces, pagesPlaces } from './first-line.js';
import { gitPlaces } from './git.js';
import { arrowOptions, edgePlaces } from './links.js';
import { glyph, quotes, type Option } from './option.js';
import type { LineKind } from './outline.js';
import { newDataset, newIcon, newName, newPacket, newScenario } from './samples.js';
import { columnOptions, dayText, datasetOptions, valuesFor } from './values.js';
import { bodyPlaces, colorPlaces, columnsPlaces, made, motionPlaces, palettePlaces, stylePlaces, tapPlaces, valuePlaces } from './definition-places.js';
import { constantPlaces, effectPlaces, packagePlaces, templatePlaces, transitionPlaces } from './four-places.js';
import { animatePlaces, callPlaces, commentPlaces, shapePlaces, stepPlaces } from './scene-places.js';
import { baselinePlaces, columnPlaces, controlPlaces, endpointPlaces, eventPlaces, markerPlaces, notePlaces, seriesPlaces } from './thing-places.js';

/* What goes in each place of a line, after its first word and outside its brackets. */

type Samples = ReturnType<typeof suggestTexts>['samples'];
type NamedSample = { [K in keyof Samples]: Samples[K] extends string ? never : K }[keyof Samples];

/** `word id "Title" [ … ]`: a new name with its text, then the text alone, then the brackets. */
const declared =
  (sample: NamedSample, picture: Option['picture'] = glyph('text')): Place =>
  (ctx) => {
    const { done, facts } = ctx;
    const [, id] = done;
    const { samples, nameAndText } = suggestTexts();
    if (!id) return [next({ label: sample === 'packet' ? newPacket(facts) : newName(facts, samples[sample], endsIn(facts)), help: nameAndText, picture })];
    if (done.length === 2) return [titleOption(id.value), ...(sample === 'page' ? [] : tail(ctx))];
    return done.length === 3 && isText(done[2]) ? tail(ctx) : [];
  };

const boxPlaces: Place = (ctx) => {
  const { done, facts } = ctx;
  const [first] = done;
  if (!first) return [];
  const isPrefix = first.kind === 'word' && boxWords(facts.type).includes(first.value);
  if (isPrefix && done.length === 1 && !endsIn(facts).includes(first.value)) return [next({ label: newName(facts, suggestTexts().samples[facts.type === 'state' ? 'state' : 'box']), help: suggestTexts().nameAndText, picture: glyph('node') })];
  if (done.length === 1 && endsIn(facts).includes(first.value)) return arrowOptions(facts.type);
  const id = done[isPrefix && done[1]?.kind === 'word' ? 1 : 0];
  const at = isPrefix && done[1]?.kind === 'word' ? 2 : 1;
  if (id && done.length === at) return [titleOption(id.value), ...tail(ctx), ...arrowOptions(facts.type)];
  return done.length === at + 1 && isText(done[at]) ? tail(ctx) : [];
};

/** A line that starts with the name of something that arrows join, and nothing more. */
const arrowPlaces: Place = ({ done, facts }) => (done.length === 1 && endsIn(facts).includes(done[0]?.value ?? '') ? arrowOptions(facts.type) : []);

const directivePlaces: Place = ({ done, facts }) => {
  const [word] = done;
  const kind = directiveKind(facts.type, word?.value ?? '');
  if (!word || done.length > 1 || kind === 'bool') return [];
  if (word.value === 'today') return [{ label: quote(dayText()), help: suggestTexts().today, picture: glyph('time') }];
  if (kind === 'str') return [quotes(suggestTexts().text)];
  return valuesFor({ key: word.value, kind, area: 'directive', used: new Map(), taken: [], head: done }, facts);
};

/** The moments of an animation. */
const percentOptions = (): Option[] => nextOnes(Object.entries(suggestTexts().words.at).map(([label, help]) => ({ label, help, picture: glyph('time') })));

const PLACES: Partial<Record<LineKind, Place>> = {
  head: headPlaces,
  pages: pagesPlaces,
  page: declared('page'),
  directive: directivePlaces,
  color: colorPlaces,
  style: stylePlaces,
  motion: motionPlaces,
  package: packagePlaces,
  palette: palettePlaces,
  value: constantPlaces,
  template: templatePlaces,
  transition: transitionPlaces,
  effect: effectPlaces,
  point: (ctx) => (ctx.done.length === 1 ? percentOptions() : ctx.done.length === 2 ? tail(ctx) : []),
  packet: declared('packet', glyph('packet')),
  field: valuePlaces(0),
  icon: (ctx) => (ctx.done.length === 1 ? [made(newIcon(ctx.facts), glyph('node'))] : []),
  dataset: (ctx) => (ctx.done.length === 1 ? [made(newDataset(ctx.facts), glyph('table'))] : ctx.done.length === 2 ? [titleOption(ctx.done[1]?.value ?? '')] : []),
  columns: columnsPlaces,
  body: bodyPlaces,
  scenario: (ctx) => (ctx.done.length === 1 ? [made(newScenario(ctx.facts), glyph('step'))] : declared('scenario')(ctx)),
  case: valuePlaces(1),
  on: tapPlaces,
  trace: (ctx) => (ctx.done.length === 1 ? [quotes()] : textThenTail(ctx, 1)),
  call: callPlaces,
  heat: (ctx) => (ctx.done.length === 1 ? nextOnes(columnOptions(ctx.facts, undefined)) : ctx.done.length === 2 ? tail(ctx) : []),
  query: (ctx) => (ctx.done.length === 1 ? nextOnes(datasetOptions(ctx.facts)) : ctx.done.length === 2 ? tail(ctx) : []),
  shape: shapePlaces,
  comment: commentPlaces,
  reply: (ctx) => textThenTail(ctx, 1),
  animate: animatePlaces,
  step: stepPlaces,
  action: actionPlaces,
  edge: edgePlaces,
  box: boxPlaces,
  zone: (ctx) => declared(ctx.facts.type === 'flow' ? 'lane' : ctx.facts.type === 'class' ? 'group' : 'zone', glyph('zone'))(ctx),
  endpoint: endpointPlaces,
  entity: declared('entity', glyph('table')),
  column: columnPlaces,
  class: declared('class', glyph('node')),
  participant: declared('participant', glyph('node')),
  block: (ctx) => (ctx.done.length === 1 ? [quotes()] : []),
  else: (ctx) => (ctx.done.length === 1 ? [quotes()] : []),
  note: notePlaces,
  divider: (ctx) => (ctx.done.length === 1 ? [quotes()] : []),
  section: (ctx) => textThenTail(ctx, 1),
  task: (ctx) => (ctx.done.length === 1 ? [titleOption(ctx.done[0]?.value ?? ''), ...tail(ctx)] : textThenTail(ctx, 1)),
  marker: markerPlaces,
  baseline: baselinePlaces,
  series: seriesPlaces,
  git: gitPlaces,
  idea: (ctx) => textThenTail(ctx, ctx.done[0]?.value === 'root' ? 1 : 0),
  screen: (ctx) => textThenTail(ctx, 1),
  control: controlPlaces,
  partitions: (ctx) => (ctx.done.length === 1 ? ['3', '4'].map((label) => ({ label, help: suggestTexts().lines.partitions, picture: glyph('data') })) : ctx.done.length === 2 && isNumberText(ctx.done[1]?.value ?? '') ? tail(ctx) : []),
  event: eventPlaces,
  group: declared('group', glyph('node')),
  unknown: arrowPlaces,
};

export const placeOptions = (ctx: Ctx): Option[] => {
  const { kind } = ctx.spot;
  const found = PLACES[kind]?.(ctx) ?? [];
  return found.length === 0 ? arrowPlaces(ctx) : found;
};
