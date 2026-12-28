import { definitionWords } from '../../dsl/look.js';
import { formatWord, quote } from '../../dsl/lexer.js';
import { menuTexts } from '../../i18n/menu.js';
import { suggestTexts } from '../../i18n/suggest.js';
import type { Ctx } from '../suggest/ctx.js';
import { hasArrows, boxWords } from '../suggest/families.js';
import { titleOf } from '../suggest/facts.js';
import { lineHelp } from '../suggest/help.js';
import { arrowOptions } from '../suggest/links.js';
import { glyph, type Option } from '../suggest/option.js';
import { ownOf } from '../suggest/own.js';
import { definitionLines, directiveLines, thingLines, zoneLines } from '../suggest/starts.js';
import type { MenuAction, Picture, Writing } from '../types.js';
import { boxEntry, boxWays, changeOf, copyOf, here, isCopied, ownBoxes, presetEntries, withWays, type OwnBox } from './boxes.js';
import { entryOf, group, type Entry, type Group } from './entry.js';
import { moveGroups, stepsEntry } from './moves.js';
import { arrowRows, type Row } from './rows.js';

/* What each action has, made with what the file has already. */

export const ACTIONS: readonly MenuAction[] = ['create', 'connect', 'change', 'animate', 'style', 'data'];

export interface Levels {
  actions: Record<MenuAction, Group[]>;
  /** What makes the most sense now. */
  suggested: Entry[];
  /** The boxes of the file with all that can be done with them. */
  there: Entry[];
  isEmpty: boolean;
}

const line = (word: string, rest: string, name: Extract<Picture, { kind: 'glyph' }>['name'], more: Partial<Option> = {}): Entry => entryOf({ label: word, insert: `${word} ${rest}`, help: lineHelp(word), picture: glyph(name), ...more });

/** The kinds of box of a flow or of a state are called by what they are. */
function thingEntries(type: string, options: readonly Option[]): Entry[] {
  const kinds = boxWords(type);
  return options.map((option) => (kinds.includes(option.label) && option.help !== option.label ? { ...entryOf(option, option.help.charAt(0).toUpperCase() + option.help.slice(1)), help: '' } : entryOf(option)));
}

const AREAS = ['zone', 'lane'];

/** What goes in a drawing or in one of its zones. */
export function createGroups(ctx: Ctx, boxes: readonly OwnBox[]): Group[] {
  const { facts, spot } = ctx;
  const { groups } = menuTexts();
  const { samples, newBox } = suggestTexts();
  const isTop = spot.holder?.kind !== 'zone';
  const options = isTop ? thingLines(ctx) : zoneLines(ctx);
  const isGraph = facts.type === 'architecture' || facts.type === 'flow';
  const [empty, ...presets] = isGraph ? presetEntries(facts, here) : [];
  const things = thingEntries(facts.type, options.filter(({ label }) => !(isGraph && label === newBox.label)));
  const areas = things.filter(({ label }) => AREAS.includes(label));
  const others = things.filter(({ label }) => !AREAS.includes(label));
  const free = isTop
    ? [...(Object.hasOwn(facts.diagram, 'title') ? [] : [line('title', quote(samples.title), 'text')]), line('shape', '', 'node', { more: true }), line('comment', '', 'text', { more: true })]
    : [];
  const copies = boxes.filter(isCopied).flatMap((box) => {
    const twin = copyOf(facts, box);
    return twin ? [boxEntry(box, twin, '')] : [];
  });
  return [group('', [...(empty ? [empty] : []), ...(facts.type === 'architecture' ? presets : []), ...others]), group(groups.zones, [...areas, ...free]), group(groups.copy, copies, true)];
}

const joins = (type: string, id: string): Writing => ({ insert: `${formatWord(id)} ${arrowOptions(type)[0]?.label ?? '->'} `, more: true });

function connectGroups({ facts }: Ctx, all: readonly OwnBox[]): Group[] {
  const { groups } = menuTexts();
  const boxes = all.filter(({ isEnd }) => isEnd);
  if (!hasArrows(facts.type) || boxes.length < 2) return [];
  const [alone, others] = [boxes.filter(({ links }) => links === 0), boxes.filter(({ links }) => links > 0)];
  return [
    group(groups.alone, alone.map((box) => boxEntry(box, joins(facts.type, box.id), '')), true),
    group(alone.length > 0 ? groups.others : groups.from, others.map((box) => boxEntry(box, joins(facts.type, box.id))), true),
  ];
}

function changeGroups({ facts }: Ctx, rows: readonly Row[], boxes: readonly OwnBox[]): Group[] {
  const { groups } = menuTexts();
  const arrows = arrowRows(rows).flatMap(({ row, from, to }): Entry[] => {
    const change = changeOf(row);
    const title = `${titleOf(facts, from)} → ${titleOf(facts, to)}`;
    return change ? [{ label: title, title, help: '', picture: glyph('arrow'), ...change }] : [];
  });
  const changed = boxes.flatMap((box) => {
    const change = box.row && changeOf(box.row);
    return change ? [boxEntry(box, change, '')] : [];
  });
  return [group(groups.which, changed, true), group(groups.arrow, arrows, true), group(groups.diagram, directiveLines(facts).map((option) => entryOf(option)))];
}

/** What each definition of a file is for. */
const PURPOSE: Readonly<Record<string, 'animate' | 'style' | 'data'>> = {
  motion: 'animate',
  packet: 'animate',
  on: 'animate',
  trace: 'animate',
  color: 'style',
  style: 'style',
  icon: 'style',
  dataset: 'data',
  body: 'data',
  scenario: 'data',
  heat: 'data',
  package: 'style',
  value: 'data',
  template: 'style',
  transition: 'animate',
  effect: 'animate',
};

export function levelsOf(ctx: Ctx, rows: readonly Row[]): Levels {
  const { facts } = ctx;
  const { samples } = suggestTexts();
  const { connect, isAlone, actions } = menuTexts();
  const boxes = ownBoxes(ctx, rows);
  const definitions = definitionLines(ctx, definitionWords(facts.format)).map((option) => entryOf(option));
  const defined = (action: 'animate' | 'style' | 'data'): Entry[] => definitions.filter(({ label }) => (ownOf(PURPOSE, label) ?? 'data') === action);
  const scene = Object.hasOwn(facts.diagram, 'animate') ? [] : [line('animate', `scene\n  step : ${quote(samples.step)}`, 'step')];
  const isJoined = hasArrows(facts.type) && boxes.filter(({ isEnd }) => isEnd).length > 1;
  const alone = isJoined ? boxes.find(({ links, isEnd }) => isEnd && links === 0) : undefined;
  const joined = (box: OwnBox): Writing | undefined => (isJoined && box.isEnd ? joins(facts.type, box.id) : undefined);
  return {
    actions: {
      create: createGroups(ctx, boxes),
      connect: connectGroups(ctx, boxes),
      change: changeGroups(ctx, rows, boxes),
      animate: moveGroups(ctx, rows, boxes, [...scene, ...defined('animate')]),
      style: [group('', defined('style'))],
      data: [group('', defined('data'))],
    },
    suggested: [
      ...(alone ? [{ ...boxEntry(alone, joins(facts.type, alone.id), isAlone), label: connect(alone.title), title: connect(alone.title), search: actions.connect.title }] : []),
      ...stepsEntry(ctx, rows),
    ],
    there: boxes.flatMap((box) => {
      const { insert: _insert, ...item } = boxEntry(box, { insert: '' });
      return withWays(item, boxWays(facts, box, joined(box)));
    }),
    isEmpty: boxes.length === 0,
  };
}
