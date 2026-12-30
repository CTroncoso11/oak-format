import { formatWord, type Token } from '../../dsl/lexer.js';
import { DATA_WORD, QUERY_FIELDS } from '../../dsl/query.js';
import type { FieldKind, FieldTable } from '../../dsl/values.js';
import { includes } from '../../dsl/vocab.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { ACTION_KINDS } from '../../model/kinds.js';
import { hasData, metersIn, packetOf, type Facts } from './facts.js';
import { keyHelp, wordHelp } from './help.js';
import { isTooNew } from './newer.js';
import { around, glyph, type Option } from './option.js';
import { ownOf } from './own.js';
import type { Attributes } from './tables.js';
import { columnOptions, namesFor, valuesFor, type Slot } from './values.js';

/** What a line gives of itself to look for its attributes. */
export interface Line {
  area: string;
  head: readonly Token[];
  used: ReadonlyMap<string, string>;
  pack?: string | undefined;
}

/** What each kind of line is asked for the most. The first ones are offered after its title too. */
export const FIRST: Readonly<Record<string, readonly string[]>> = {
  box: ['tech', 'icon', 'fill', 'status'],
  edge: ['color', 'motion', 'kind', 'activate'],
  zone: ['kind', 'note'],
  packet: ['color', 'icon', 'shape'],
  send: ['over', 'delay', 'ease', 'count'],
  play: ['times', 'delay', 'over'],
  show: ['with', 'over', 'delay'],
  hide: ['with', 'over', 'delay'],
  set: ['fill', 'color', 'opacity', 'over'],
  camera: ['zoom', 'over', 'cut'],
  participant: ['tech', 'icon', 'status'],
  class: ['stereotype', 'status', 'fill'],
  entity: ['status', 'fill', 'kind'],
  task: ['duration', 'after', 'start', 'progress'],
  marker: ['date', 'color'],
  control: ['icon', 'items', 'variant'],
  idea: ['icon', 'tech', 'note'],
  shape: ['color', 'fill', 'chart', 'data'],
  comment: ['on', 'by'],
  style: ['fill', 'color', 'stroke', 'motion'],
  git: ['tag', 'id', 'kind'],
  query: ['by', 'sum', 'count', 'x'],
};
/** The lines whose brackets keep the order of the reader. */
const SORTED = ['box', 'edge', 'participant', 'class', 'entity', 'task', 'idea', 'control'];
const SLOTS = 4;

/** What the drawing of a file writes by itself, or that nobody writes by hand. */
const HIDDEN_KINDS: readonly FieldKind[] = ['any', 'points', 'rows'];
const WRITTEN_BY_HAND = ['dash', 'fill', 'committed'];
/** These say nothing without another one. */
const NEEDS: Readonly<Record<string, string>> = { show: 'table', rows: 'table', meterAs: 'meter', value: 'meter', warn: 'meter', crit: 'meter', max: 'meter', unit: 'meter' };
/** Only one of each group goes in a line. */
const ALONE: readonly (readonly string[])[] = [['sum', 'avg', 'count'], ['on', 'travels'], ['tech', 'icon'], ['duration', 'end', 'milestone'], ['after', 'end']];

/** Words that say a value by themselves, `[dashed]`. */
const FLAGS: readonly (readonly [key: string, word: string])[] = [
  ['line', 'dashed'],
  ['weight', 'thick'],
  ['route', 'curved'],
];

/** What a chart does with its dataset, which comes first. */
const isQueryKey = (key: string, { area, head }: Line): boolean => area === 'shape' && head[2]?.value === 'chart' && Object.hasOwn(QUERY_FIELDS, key);

function isOffered(key: string, kind: FieldKind | undefined, line: Line, written: readonly string[]): boolean {
  const { area, used } = line;
  if (used.has(key) || written.includes(key) || (isQueryKey(key, line) && !used.has(DATA_WORD))) return false;
  if (typeof kind === 'string' && HIDDEN_KINDS.includes(kind) && !WRITTEN_BY_HAND.includes(key)) return false;
  const needed = area === 'box' ? ownOf(NEEDS, key) : undefined;
  if (needed !== undefined && !used.has(needed)) return false;
  return !ALONE.some((group) => group.includes(key) && group.some((other) => used.has(other)));
}

const LISTS = ['show', 'steps', 'fromColumns', 'toColumns', 'sides', 'series'];
const keyPicture = (key: string, kind: FieldKind | undefined): Option['picture'] => glyph(kind === 'ms' ? 'time' : key === 'motion' ? 'motion' : key === 'table' || key === DATA_WORD ? 'table' : 'key');

function keyOption(key: string, kind: FieldKind | undefined, line: Line, facts: Facts): Option | undefined {
  const slot: Slot = { key, kind, ...line, taken: [] };
  const help = keyHelp(key, line.area);
  const picture = keyPicture(key, kind);
  if (kind === 'bool' && key !== 'travels') return { label: key, help, picture };
  if (key === 'travels') return { label: key, insert: `${key}: true`, help, picture };
  if (key === 'dash') return { label: key, insert: `${key}: [6, 4]`, help, picture };
  const values = valuesFor(slot, facts);
  if (values.length === 0 && namesFor(slot, facts)) return undefined;
  if (LISTS.includes(key)) return { ...around(key, `${key}: [`, ']', help, picture), more: true };
  if (values.length > 0) return { label: key, insert: `${key}: `, help, picture, more: true };
  return kind === 'num' || kind === 'any' ? { label: key, insert: `${key}: `, help, picture } : around(key, `${key}: "`, '"', help, picture);
}

function flagOptions(table: FieldTable, { area, used }: Line, type: string): Option[] {
  if (area !== 'edge') return [];
  return FLAGS.flatMap(([key, word]) => {
    const kind = table[key];
    return typeof kind === 'object' && kind.enum.includes(word) && !used.has(key) && !used.has(word) ? [{ label: word, help: wordHelp(key, word, area, type), picture: glyph('word') }] : [];
  });
}

/** What the file calls by its own names: the columns of a row, the fields of a packet and the meters of a box. */
function ownNames({ area, head, used }: Line, facts: Facts): Option[] {
  const named = (label: string, help: string, picture: Option['picture']): Option => ({ label, insert: `${formatWord(label)}: `, help, picture, more: true });
  const of = head[1]?.value;
  const own =
    area === 'update' || area === 'select'
      ? columnOptions(facts, of).map(({ label, help, picture }) => named(label, help, picture))
      : area === 'data' && of !== undefined
        ? (packetOf(facts, of)?.fields ?? []).map(({ name }) => named(name, suggestTexts().lines.data, glyph('data')))
        : area === 'set' && hasData(facts)
          ? [...metersIn(facts, of).keys()].map((name) => named(name, suggestTexts().keys.meter, glyph('data')))
          : [];
  return own.filter(({ label }) => !used.has(label));
}

/** The attributes that the line does not have yet. */
export function keyOptions({ table, written }: Attributes, line: Line, facts: Facts): Option[] {
  const { area, used } = line;
  const first = FIRST[area] ?? [];
  const rank = (key: string): number => (first.includes(key) ? first.indexOf(key) : first.length);
  const entries = Object.entries(table).filter(([key, kind]) => isOffered(key, kind, line, written) && !isTooNew(facts, area, key, kind === 'bool' ? true : 1));
  const sorted = SORTED.includes(area) ? entries.sort(([a], [b]) => rank(a) - rank(b)) : entries;
  const options = sorted.flatMap(([key, kind]): Option[] => {
    if (typeof kind === 'object' && kind.flag) return kind.enum.some((word) => used.has(word)) ? [] : kind.enum.map((word) => ({ label: word, help: wordHelp(key, word, area, facts.type), picture: glyph('key') }));
    return [keyOption(key, kind, line, facts)].filter((option) => option !== undefined);
  });
  return [...ownNames(line, facts), ...options.slice(0, SLOTS), ...flagOptions(table, line, facts.type), ...options.slice(SLOTS)];
}

/** What goes after the words of a line that is whole: its brackets with the first attributes, `[tech: ]`. */
export function tailOptions(attributes: Attributes, line: Line, facts: Facts): Option[] {
  const all = keyOptions(attributes, line, facts);
  const first = FIRST[line.area] ?? [];
  const own = ownNames(line, facts).length;
  const asked = all.filter(({ label }, i) => i < own || first.includes(label)).sort((a, b) => first.indexOf(a.label) - first.indexOf(b.label));
  return (asked.length > 0 ? asked : all).slice(0, SLOTS).map(({ label, insert = label, back = 0, ...option }) => ({ ...option, label: `[${insert}]`, back: back > 0 || option.more ? back + 1 : 0 }));
}

export const areaOf = (kind: string, head: readonly Token[]): string => (kind === 'action' && includes(ACTION_KINDS, head[0]?.value) ? head[0].value : kind);
