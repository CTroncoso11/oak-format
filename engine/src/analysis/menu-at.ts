import { isArrowTok } from '../dsl/context.js';
import { formatWord } from '../dsl/lexer.js';
import { definitionWords } from '../dsl/look.js';
import { MENU_LANGS, menuTexts } from '../i18n/menu.js';
import { attributeGroups, sameFill } from './menu/attributes.js';
import { boxEntry, here, namedEntry, ownBoxes, presetEntries, type Placed } from './menu/boxes.js';
import { fourEntries } from './menu/four.js';
import { group, lookedFor, plainText, type Entry, type Group } from './menu/entry.js';
import { ACTIONS, createGroups, levelsOf, type Levels } from './menu/levels.js';
import { endWithin, rowsOf, type Row } from './menu/rows.js';
import { indented, suggestAt } from './suggest-at.js';
import { inBrackets } from './suggest/bracket.js';
import type { Ctx } from './suggest/ctx.js';
import { factsOf, joinedTo, titleOf } from './suggest/facts.js';
import { hasArrows } from './suggest/families.js';
import { glyph } from './suggest/option.js';
import { isTop } from './suggest/outline.js';
import { spotAt, wordAt, type Spot } from './suggest/spot.js';
import { openAt } from './suggest/tail.js';
import type { Menu, MenuAction, MenuAsked, MenuItem, Picture } from './types.js';

/** A long group shows the first ones and a way to see the others. */
const LONG = 6;
const SHOWN = 5;
const ITEMS_MAX = 120;

const ACTION_PICTURES: Readonly<Record<MenuAction, Picture>> = { create: glyph('node'), connect: glyph('arrow'), change: glyph('key'), animate: glyph('motion'), style: glyph('style'), data: glyph('table') };

/** What is written in a place, by its columns, and what can go there. */
interface Place {
  from: number;
  to: number;
  said: string;
  action?: MenuAction;
}

/** `conectar pagos`, `create mongo`: the action, and what is looked for in it. */
function phraseIn({ before, raw, col }: Spot, isTaken: (word: string) => boolean): Place | undefined {
  const [verb] = before;
  if (!verb || before.length < (raw[col - 1] === ' ' ? 1 : 2) || before.some(({ kind }) => kind !== 'word') || before.some((tok) => isArrowTok(tok)) || isTaken(verb.value)) return undefined;
  const word = plainText(verb.value);
  const action = ACTIONS.find((name) => MENU_LANGS.some(({ actions }) => plainText(actions[name].title) === word));
  return action && { from: verb.start, to: raw.trimEnd().length < col ? col : raw.trimEnd().length, said: raw.slice(verb.end, col).trim(), action };
}

function freePlace(ctx: Ctx): Place | undefined {
  const { spot, facts } = ctx;
  if (spot.isQuoted || !spot.env || spot.env.type === 'pages' || spot.kind === 'head' || spot.kind === 'pages') return undefined;
  if (!isTop(spot.holder) && spot.holder?.kind !== 'zone') return undefined;
  const { word, from, to, done } = wordAt(spot);
  if (spot.raw.slice(to).trim() !== '') return undefined;
  if (done.length === 0) return { from, to, said: word };
  const taken = [...definitionWords(facts.format), 'animate', 'data', ...facts.pieces.ids];
  return phraseIn(spot, (own) => taken.includes(own));
}

const actionEntries = (levels: Levels): Entry[] =>
  ACTIONS.filter((name) => levels.actions[name].some(({ entries }) => entries.length > 0)).map((name) => {
    const { title, help, search } = menuTexts().actions[name];
    return { label: title, title, help, search, picture: ACTION_PICTURES[name], insert: '', into: name };
  });

/** Everything of an action under its name, to look in all of them at once. The boxes to join, to change and to copy are together in another place. */
function searchGroups({ actions }: Levels): Group[] {
  const { copy, which, arrow, beats } = menuTexts().groups;
  const apart = [copy, which, arrow, beats];
  return ACTIONS.filter((name) => name !== 'connect').map((name) =>
    group(menuTexts().actions[name].title, actions[name].filter(({ title }) => !apart.includes(title)).flatMap(({ entries }) => entries)),
  );
}

/** What a drawing of boxes has nothing for while it has none. */
const LATER: readonly MenuAction[] = ['create', 'change', 'animate'];

function rootGroups(levels: Levels, type: string): Group[] {
  const { groups } = menuTexts();
  const doing = actionEntries(levels);
  if (levels.isEmpty) return [...levels.actions.create, group(groups.more, doing.filter(({ into }) => (hasArrows(type) ? !LATER.some((name) => name === into) : into !== 'create')))];
  return [group('', doing), group(groups.suggested, levels.suggested)];
}

/** What is written is the name of nothing yet, so it can be that of a box. */
function newNamed(ctx: Ctx, said: string, groups: readonly Group[], place: Placed): Group[] {
  const written = plainText(said);
  const isKnown = groups.some(({ entries }) => entries.some(({ label, title = '' }) => plainText(label) === written || plainText(title) === written));
  const entry = written.length < 2 || isKnown ? undefined : namedEntry(ctx.facts, said, place);
  return entry ? [group(menuTexts().groups.named, [entry])] : [];
}

const isReserved = (word: string): boolean => ['end', 'else', 'node'].includes(word);

interface Shown {
  groups: Group[];
  action?: MenuAction;
}

function freeGroups(ctx: Ctx, rows: readonly Row[], { said, action }: Place): Shown {
  const named = (groups: readonly Group[]): Group[] => (isReserved(said) ? [] : newNamed(ctx, said, groups, here));
  if (!isTop(ctx.spot.holder)) {
    const found = lookedFor(createGroups(ctx, ownBoxes(ctx, rows)), said, true);
    return { groups: [...found, ...named(found)] };
  }
  const levels = levelsOf(ctx, rows);
  if (action) {
    const found = lookedFor(levels.actions[action], said, false);
    const groups = action === 'create' ? [...found, ...named(found)] : found;
    if (groups.length > 0) return { groups, action };
  }
  if (said === '') return { groups: lookedFor(rootGroups(levels, ctx.facts.type), '', false) };
  const { groups: titles } = menuTexts();
  const found = lookedFor([group(titles.actions, actionEntries(levels)), group(titles.there, levels.there, true), ...searchGroups(levels)], said, true);
  return { groups: [...found, ...named(found)] };
}

/** A new box goes after the last one over the caret. */
function boxPlace(rows: readonly Row[], start: number): (line: string) => { from: number; to: number; insert: string } {
  const last = rows.filter((row) => row.start < start && row.visit.kind !== 'edge' && isTop(row.visit.holder) && ['box', 'entity', 'class', 'participant'].includes(row.visit.kind)).at(-1);
  const at = last ? endWithin(rows, last) : start;
  return (line) => ({ from: at, to: at, insert: last ? `\n${line}` : `${line}\n` });
}

/** After `a -> `: what it is not joined to, what it is, and what can be made and joined at once. */
function joinPlace(ctx: Ctx, text: string, query: string | undefined): (Shown & Place) | undefined {
  const { spot, facts } = ctx;
  if (spot.isQuoted || !hasArrows(facts.type) || facts.type === 'sankey') return undefined;
  const { word, from, to, done } = wordAt(spot);
  const [first, arrow] = done;
  if (done.length !== 2 || !first || !isArrowTok(arrow) || spot.raw.slice(to).trim() !== '') return undefined;
  const said = query ?? word;
  const rows = rowsOf(text, spot);
  const known = joinedTo(facts, first.value);
  const boxes = ownBoxes(ctx, rows).filter(({ id, isEnd }) => isEnd && id !== first.value);
  const { groups: titles, freeFrom } = menuTexts();
  const entries = (isJoined: boolean): Entry[] => boxes.filter(({ id }) => known.has(id) === isJoined).map((box) => boxEntry(box, { insert: formatWord(box.id) }));
  const put = boxPlace(rows, spot.start);
  const place: Placed = ({ id, line }) => ({ insert: formatWord(id), also: [put(line)] });
  const presets = facts.type === 'architecture' ? presetEntries(facts, place) : [];
  const found = lookedFor([group(freeFrom(titleOf(facts, first.value)), entries(false), true), group(titles.joined, entries(true), true), group(titles.joinNew, presets)], said, true);
  return { from, to, said, groups: [...found, ...newNamed(ctx, said, found, place)] };
}

function attributePlace(ctx: Ctx, text: string, offset: number, query: string | undefined): Menu | undefined {
  const { spot } = ctx;
  const found = suggestAt(text, offset, query);
  const at = openAt(spot.before).length > 0 ? inBrackets(spot) : undefined;
  if (!found) return undefined;
  const { items, ...where } = found;
  if (!at || at.key !== undefined || at.hasValue) return { ...where, items };
  const isLooking = (query ?? found.prefix) !== '';
  const groups = attributeGroups(items, spot.kind, isLooking);
  const same = isLooking ? [] : sameFill(ctx, rowsOf(text, spot), at);
  return { ...where, items: flat([...groups, group(menuTexts().groups.sameFill, same, true)], false) };
}

function flat(groups: readonly Group[], isWhole: boolean): MenuItem[] {
  const { all, allHelp } = menuTexts();
  const items = groups.flatMap(({ title, entries, isLong }): Entry[] => {
    const isCut = isLong === true && !isWhole && entries.length > LONG;
    const shown = isCut ? [...entries.slice(0, SHOWN), { label: all(entries.length), title: all(entries.length), help: allHelp, picture: glyph('word'), insert: '', into: 'all' as const }] : entries;
    return shown.map((entry) => ({ ...entry, group: title }));
  });
  return items.slice(0, ITEMS_MAX).map(({ search: _search, hasFoundWays: _ways, ...item }) => item);
}

/**
 * What can be done where the caret is. An empty line of a diagram asks first what a person wants to do, and then gives only what goes with it;
 * the other places give what can be written in them. Undefined when there is nothing useful to say.
 */
export function menuAt(text: string, offset: number, asked: MenuAsked = {}): Menu | undefined {
  const spot = spotAt(text, Math.max(0, Math.min(offset, text.length)));
  if (!spot) return undefined;
  const ctx: Ctx = { facts: factsOf(text, spot), spot, done: [] };
  const usual = usualMenu(ctx, text, offset, asked);
  const { action, query = '', isManual = false } = asked;
  // A person who writes only gets them after something else, or Enter at the end of a line would change it.
  if (action || (!isManual && usual?.prefix !== '')) return usual;
  const at = spot.start + spot.col;
  const place = usual ?? { from: at, to: at, prefix: '', items: [] };
  const made = lookedFor([group('', fourEntries(text, ctx, place.from, place.to))], query, false).flatMap(({ entries }) => entries.map(({ search: _search, ...item }): MenuItem => item));
  return made.length === 0 ? usual : { ...place, items: [...place.items, ...made] };
}

function usualMenu(ctx: Ctx, text: string, offset: number, { action, query, isWhole = false }: MenuAsked): Menu | undefined {
  const { spot } = ctx;
  const free = freePlace(ctx);
  const own = free && { ...free, said: query ?? free.said, ...(action ? { action } : {}) };
  const place = own ? { ...own, ...withoutAction(freeGroups(ctx, rowsOf(text, spot), own)) } : joinPlace(ctx, text, query);
  if (!place) return attributePlace(ctx, text, offset, query);
  const items = flat(place.groups, isWhole || place.said !== '').map((item) => inLine(spot, item));
  const written = spot.raw.slice(place.from, place.to);
  const [first] = items;
  if (!first || (items.length === 1 && first.insert === written && !first.into && !first.also)) return undefined;
  const title = place.action && { name: place.action, title: menuTexts().actions[place.action].title };
  return { from: spot.start + place.from, to: spot.start + place.to, prefix: spot.raw.slice(place.from, Math.max(place.from, spot.col)), items, ...(title ? { action: title } : {}) };
}

/** The action that has the groups, which is none when all of them were looked through. */
const withoutAction = ({ groups, action }: Shown): Shown & { action: MenuAction | undefined } => ({ groups, action });

function inLine(spot: Spot, item: MenuItem): MenuItem {
  const own = item.isAway ? item : { ...item, ...indented(spot, item) };
  return item.ways ? { ...own, ways: item.ways.map((way) => (way.isAway ? way : { ...way, insert: indented(spot, { ...item, ...way, help: '' }).insert })) } : own;
}
