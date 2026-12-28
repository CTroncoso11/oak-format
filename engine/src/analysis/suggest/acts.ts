import { formatCell } from '../../dsl/cells.js';
import { formatWord } from '../../dsl/lexer.js';
import { includes } from '../../dsl/vocab.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { HIDDEN, isPrivateName } from '../../model/data/private.js';
import type { Column, Dataset } from '../../model/data/types.js';
import { EFFECT_TARGET } from '../../model/four/types.js';
import { ACTION_KINDS, FORMAT_2_ACTIONS, type ActionKind } from '../../model/kinds.js';
import { afterComma, next, nextOnes, tail, type Ctx } from './ctx.js';
import { caseData, datasetOf, hasData, joinedTo, valuesIn, type Facts } from './facts.js';
import { effectOptions } from './four-options.js';
import { connectionOptions, joinedOptions } from './links.js';
import { glyph, quotes, type Option } from './option.js';
import { isUnder, type Visit } from './outline.js';
import { datasetOptions, motionOptions, packetOptions, pieceOptions } from './values.js';

/** The data that an action can change: those of its scenario, or those of all of them for a tap. */
function dataNear(facts: Facts, holder: Visit | undefined): [string, string][] {
  let at = holder;
  while (at && at.kind !== 'scenario' && at.kind !== 'on') at = at.holder;
  if (!at) return [];
  const cells = caseData(facts, at.kind === 'scenario' ? at.line.tokens[1]?.value : undefined);
  return Object.entries(cells).map(([name, cell]) => [name, isPrivateName(name) ? HIDDEN : formatCell(cell)]);
}

/** The actions of an effect are always about its `target`. */
const piecesFor = ({ facts, spot }: Ctx): Option[] => (isUnder(spot.holder, 'effect') ? [{ label: EFFECT_TARGET, help: suggestTexts().lines.effectTarget, picture: glyph('node') }] : pieceOptions(facts));

/** The actions that can go here: some of them need something that the file has to have. */
export function actionOptions({ facts, spot }: Ctx): Option[] {
  const { actions } = suggestTexts();
  const kinds = hasData(facts) ? ACTION_KINDS : FORMAT_2_ACTIONS;
  const { datasets = {} } = facts.defs;
  const has = (found: object): boolean => Object.keys(found).length > 0;
  const isInEffect = isUnder(spot.holder, 'effect');
  const lacks: Partial<Record<ActionKind, boolean>> = {
    send: isInEffect || packetOptions(facts).length === 0,
    data: packetOptions(facts).length === 0,
    play: motionOptions(facts).length === 0,
    insert: !has(datasets),
    update: !has(datasets),
    delete: !has(datasets),
    select: !has(datasets),
    value: dataNear(facts, spot.holder).length === 0,
    run: isInEffect || effectOptions(facts).length === 0,
  };
  return kinds.filter((kind) => !lacks[kind]).map((label) => next({ label, help: actions[label], picture: glyph('action') }));
}

const ARROW = (): Option => next({ label: '->', help: suggestTexts().words.arrow['->'], picture: glyph('arrow') });

/** A piece or a connection, `api` or `web -> api`, that starts at the word `start`. */
function target(ctx: Ctx, start: number, pieces: () => Option[] = () => nextOnes(piecesFor(ctx))): Option[] {
  const { done, facts } = ctx;
  const words = done.slice(afterComma(done, start));
  const [from, arrow] = words;
  if (!from) return pieces();
  if (words.length === 1) return [...tail(ctx), ...(joinedTo(facts, from.value).size > 0 ? [ARROW()] : [])];
  if (arrow?.value !== '->') return [];
  if (words.length === 2) return nextOnes(joinedOptions(facts, from.value));
  return words.length === 3 ? tail(ctx) : [];
}

/** What `set` changes the most in each piece goes with its name. */
function setOptions(ctx: Ctx): Option[] {
  return piecesFor(ctx).map((option) => {
    const role = isUnder(ctx.spot.holder, 'effect') ? 'node' : ctx.facts.pieces.piece(option.label)?.role;
    const key = role === 'zone' ? 'opacity' : role === 'node' ? 'fill' : 'color';
    return { ...option, insert: `${option.insert ?? option.label} [${key}: ]`, back: 1, more: true, word: option.insert ?? option.label };
  });
}

function send(ctx: Ctx): Option[] {
  const { done, facts } = ctx;
  if (done.length === 1) return nextOnes(packetOptions(facts));
  if (done.length === 2) return [...connectionOptions(facts), ...nextOnes(piecesFor(ctx))];
  const last = done.at(-1);
  if (last?.value === '->') return nextOnes(piecesFor(ctx));
  if (last?.kind === 'punct') return [];
  return [...(done.length > 3 ? tail(ctx) : []), ARROW()];
}

/** `play latido on api`, `run aviso on api`: one of the names of the file, and then a piece. */
const onPiece =
  (names: (facts: Facts) => Option[]) =>
  (ctx: Ctx): Option[] => {
    const { done, facts } = ctx;
    if (done.length === 1) return names(facts).map((option) => ({ ...option, insert: `${option.label} on `, more: true, word: option.label }));
    if (done.length === 2) return [next({ label: 'on', help: suggestTexts().onPiece, picture: glyph('word') })];
    return target(ctx, 3);
  };

/** A new row, with a value of the right type in each column and a key that no other has. */
export function sampleRow({ columns, rows }: Dataset): string {
  const cells: Record<Column['type'], string> = { text: suggestTexts().samples.cell, number: '1', bool: 'true' };
  const keys = rows.map(([key]) => (typeof key === 'number' ? key : 0));
  return columns.map(({ type }, i) => (i === 0 && type === 'number' ? String(1 + Math.max(0, ...keys)) : cells[type])).join(', ');
}

/** `insert pedidos`, `update pedidos 1012`: a dataset and one of its rows. */
function row(ctx: Ctx): Option[] {
  const { done, facts } = ctx;
  const [kind, name] = done;
  if (!name) return nextOnes(datasetOptions(facts));
  const own = datasetOf(facts, name.value);
  const { sampleRow: help, rowKey } = suggestTexts();
  if (done.length > 2) return done.length === 3 && kind?.value !== 'insert' ? tail(ctx) : [];
  if (kind?.value === 'select') return tail(ctx);
  if (!own) return [];
  if (kind?.value === 'insert') return [{ label: sampleRow(own), help, picture: glyph('table') }];
  return nextOnes(valuesIn(own, own.columns[0]?.name ?? '').map((cell) => ({ label: formatCell(cell), help: rowKey, picture: glyph('data') })));
}

function camera(ctx: Ctx): Option[] {
  const { done, facts } = ctx;
  const { camera: words } = suggestTexts().words;
  if (done.length === 1) return [{ label: 'all', help: words.all, picture: glyph('word') }, next({ label: 'follow', help: words.follow, picture: glyph('packet') }), ...nextOnes(piecesFor(ctx))];
  if (done[1]?.value === 'follow') return done.length === 2 ? packetOptions(facts) : [];
  return done.length === 2 ? tail(ctx) : [];
}

function value({ facts, spot, done }: Ctx): Option[] {
  const near = dataNear(facts, spot.holder);
  if (done.length === 1) return near.map(([label, help]) => next({ label, insert: formatWord(label), help, picture: glyph('data') }));
  const now = done.length === 2 ? near.find(([name]) => name === done[1]?.value)?.[1] : undefined;
  if (now === undefined) return [];
  return [now === HIDDEN ? quotes() : { label: now, help: suggestTexts().used, picture: glyph('data') }];
}

const PLACES: Record<ActionKind, (ctx: Ctx) => Option[]> = {
  send,
  play: onPiece(motionOptions),
  set: (ctx) => target(ctx, 1, () => setOptions(ctx)),
  show: (ctx) => target(ctx, 1),
  hide: (ctx) => target(ctx, 1),
  count: (ctx) => (ctx.done.length === 1 ? nextOnes(piecesFor(ctx)) : ctx.done.length === 2 ? [next({ label: '0 -> 100', help: suggestTexts().number, picture: glyph('data') })] : ctx.done.length === 5 ? tail(ctx) : []),
  write: (ctx) => (ctx.done.length === 1 ? nextOnes(piecesFor(ctx)) : ctx.done.length === 2 ? [quotes()] : ctx.done.length === 3 ? tail(ctx) : []),
  camera,
  insert: row,
  update: row,
  delete: row,
  select: row,
  data: (ctx) => (ctx.done.length === 1 ? nextOnes(packetOptions(ctx.facts)) : ctx.done.length === 2 ? [...tail(ctx), quotes()] : ctx.done.length === 3 ? tail(ctx) : []),
  value,
  run: onPiece(effectOptions),
};

/** The places of an action, after its first word. */
export function actionPlaces(ctx: Ctx): Option[] {
  const kind = ctx.done[0]?.value;
  return includes(ACTION_KINDS, kind) ? PLACES[kind](ctx) : [];
}
