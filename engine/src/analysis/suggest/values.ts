import { formatCell } from '../../dsl/cells.js';
import { formatWord, quote, type Token } from '../../dsl/lexer.js';
import type { FieldKind } from '../../dsl/values.js';
import { NEW_CHART_KINDS, includes } from '../../dsl/vocab.js';
import { SUGGEST_LANGS, suggestTexts } from '../../i18n/suggest.js';
import { LOCAL_ICONS } from '../../local-icons.js';
import { isPrivateName } from '../../model/data/private.js';
import { QUERY_COLUMNS } from '../../model/data/query-rules.js';
import { BRAND_PREFIX } from '../../model/icons/names.js';
import { OWN_PREFIX } from '../../model/icons/own.js';
import { durationMs, formatDuration } from '../../model/duration.js';
import { ARROW_MOTIONS, SHOW_WITHS, TRAVELS } from '../../model/kinds.js';
import { inOrder } from '../../model/look/definitions.js';
import { PAINT_KEYS } from '../../model/look/resolve.js';
import { takesAlpha } from '../../model/look/table.js';
import { objects, str } from '../../model/parts/common.js';
import { PALETTE, isSeeThrough } from '../../specs/color.js';
import { TECH } from '../../tech.js';
import type { Picture } from '../types.js';
import { datasetOf, datasetsIn, endsIn, faceOf, hasData, metersIn, packetOf, taskDates, taskIds, titleOf, valuesIn, type Facts } from './facts.js';
import { motionRefOptions, packageColorOptions, packageIconOptions, packetRefOptions, standsOn, styleRefOptions, templateOptions, transitionOptions } from './four-options.js';
import { keyHelp, wordHelp } from './help.js';
import { isTooNew } from './newer.js';
import { glyph, icon, quotes, type Option } from './option.js';
import { ownOf } from './own.js';

/** An attribute whose value is wanted. */
export interface Slot {
  key: string;
  kind: FieldKind | undefined;
  /** The kind of line, or the action, that has it. */
  area: string;
  used: ReadonlyMap<string, string>;
  taken: readonly string[];
  /** The words of the line before its brackets. */
  head: readonly Token[];
  /** The name of the package that has the line. */
  pack?: string | undefined;
}

export const pieceOption = (facts: Facts, id: string): Option => ({ label: id, insert: formatWord(id), help: titleOf(facts, id), picture: faceOf(facts, id) });
export const pieceOptions = (facts: Facts, ids: readonly string[] = facts.pieces.ids): Option[] => ids.map((id) => pieceOption(facts, id));

/* ---------- names of the file ---------- */

const styleNames = (facts: Facts): Option[] => {
  const base = inOrder(facts.defs.styles).flatMap(([selector]) => (selector.startsWith('.') ? [{ label: selector.slice(1), help: suggestTexts().lines.style, picture: glyph('style') }] : []));
  return styleRefOptions(facts, base);
};

/** The colours of Oak, found also by their names in both languages. */
const paletteOptions = (): Option[] =>
  Object.entries(PALETTE).map(([label, value]) => {
    const name = label as keyof typeof PALETTE;
    return { label, help: suggestTexts().colors[name], search: SUGGEST_LANGS.map(({ colors }) => colors[name]).join(' '), picture: { kind: 'color', value } };
  });
/** The same ones by their values, where a name does not go. */
export const hexOptions = (): Option[] => paletteOptions().map((option) => ({ ...option, label: quote(PALETTE[option.label as keyof typeof PALETTE]) }));

/** The names of the colours came to some places with a format: before it, they take the colour itself. */
const paintOptions = (facts: Facts, { area, key }: Slot): Option[] => (isTooNew(facts, area, key, 'teal') ? hexOptions() : colorOptions(facts, key));

const colorOptions = (facts: Facts, key: string): Option[] => [
  ...Object.entries(facts.defs.colors).flatMap(([label, value]) => (isSeeThrough(value) && !takesAlpha(key) ? [] : [{ label, help: value, picture: { kind: 'color' as const, value } }])),
  ...packageColorOptions(facts),
  ...paletteOptions(),
];

export const motionOptions = (facts: Facts): Option[] => {
  const base: Option[] = Object.entries(facts.defs.motions ?? {}).map(([label, { durationMs }]) => ({ label, help: suggestTexts().lasts(durationMs < 1000 ? `${durationMs}ms` : `${durationMs / 1000}s`), picture: glyph('motion') }));
  return motionRefOptions(facts, base);
};

export const packetOptions = (facts: Facts): Option[] => {
  const base: Option[] = Object.entries(facts.defs.packets ?? {}).map(([label, { label: text, icon: own }]) => ({ label, help: text ?? suggestTexts().lines.packet, picture: own === undefined ? glyph('packet') : icon(own) }));
  return packetRefOptions(facts, base);
};

export const datasetOptions = (facts: Facts): Option[] => datasetsIn(facts).map(([label, { title }]) => ({ label, insert: formatWord(label), help: title ?? suggestTexts().lines.dataset, picture: glyph('table') }));

const bodyOptions = ({ defs }: Facts): Option[] => Object.entries(defs.bodies ?? {}).map(([label, { title, format }]) => ({ label, insert: formatWord(label), help: title ?? format, picture: glyph('body') }));

/** The columns of a dataset, or those of all of them while the line names none. */
export function columnOptions(facts: Facts, name: string | undefined): Option[] {
  const own = datasetOf(facts, name);
  const { columns: types } = suggestTexts().words;
  return (own ? [own] : name === undefined || name === '' ? datasetsIn(facts).map(([, set]) => set) : []).flatMap(({ columns }) => columns.map(({ name: label, type }) => ({ label, insert: formatWord(label), help: types[type], picture: glyph('column') })));
}

/** The different values of a column, for an action that looks for some of them. */
export function cellOptions(facts: Facts, dataset: string | undefined, column: string): Option[] {
  const own = datasetOf(facts, dataset);
  return own ? valuesIn(own, column).map((cell) => ({ label: formatCell(cell), help: suggestTexts().cell, picture: glyph('data') })) : [];
}

/** What a packet says already in one of its fields. */
function fieldOptions(facts: Facts, packet: string | undefined, field: string): Option[] {
  const known = packetOf(facts, packet)?.fields?.find(({ name }) => name === field)?.value;
  return [known === undefined || isPrivateName(field) ? quotes() : { label: formatCell(known), help: suggestTexts().used, picture: glyph('data') }];
}

const entityColumns = ({ diagram }: Facts, entity: string | undefined): Option[] =>
  objects(objects(diagram.entities).find(({ id }) => id === entity)?.columns).map(({ name, type }) => ({ label: str(name), insert: formatWord(str(name)), help: str(type) || suggestTexts().lines.columns, picture: glyph('column') }));

/* ---------- pictures ---------- */

/** What an icon shows, in both languages, so that `correo` and `mail` find the same one. */
const searchOf = (name: (typeof LOCAL_ICONS)[number]): string => SUGGEST_LANGS.map(({ icons }) => icons[name]).join(' ');

function iconOptions(facts: Facts): Option[] {
  const { icons, ownIcon, brands } = suggestTexts();
  return [
    ...Object.keys(facts.defs.icons ?? {}).map((name) => ({ label: `${OWN_PREFIX}${name}`, help: ownIcon, picture: icon(`${OWN_PREFIX}${name}`) })),
    ...packageIconOptions(facts),
    { label: BRAND_PREFIX, help: brands, picture: glyph('word'), more: true },
    ...LOCAL_ICONS.map((name) => ({ label: name, help: icons[name], search: searchOf(name), picture: icon(name) })),
  ];
}

/** The ones that people ask for the most go first; the others keep the order of the table. */
const FIRST_TECHS = ['react', 'nextjs', 'nodejs', 'nestjs', 'postgres', 'redis', 'mongodb', 'kafka', 'rabbitmq', 'docker', 'python'];
const techRank = (key: string): number => (FIRST_TECHS.includes(key) ? FIRST_TECHS.indexOf(key) : FIRST_TECHS.length);
const techOptions = (): Option[] =>
  [...TECH.values()].sort((a, b) => techRank(a.key) - techRank(b.key)).map(({ key, title, stereotype, category }) => ({ label: key, help: title, search: `${stereotype} ${category}`, picture: icon(key) }));

/* ---------- times and numbers ---------- */

const TIMES: Readonly<Record<string, readonly string[]>> = {
  over: ['500ms', '1s', '2s', '200ms'],
  delay: ['200ms', '500ms', '1s'],
  every: ['1s', '2s', '500ms'],
  latency: ['20ms', '100ms', '500ms'],
  limit: ['250ms', '500ms', '1s'],
  pace: ['500ms', '1s', '2s'],
};
export function timeOptions(key: string): Option[] {
  const speeds: Readonly<Record<string, string>> = suggestTexts().words.gradual;
  return (ownOf(TIMES, key) ?? ['1s', '2s', '500ms']).map((label) => ({ label, help: ownOf(speeds, label) ?? keyHelp(key, ''), picture: glyph('time') }));
}

/** A group of a topic comes back after it stops. */
function backOptions({ used }: Slot): Option[] {
  const stop = durationMs(used.get('stop') ?? '') ?? 0;
  return [1000, 2000].map((more) => ({ label: formatDuration(stop + more), help: keyHelp('back', 'group'), picture: glyph('time') }));
}

/** How many events of each partition a group has read: none of them. */
const readAlready = ({ diagram: { partitions } }: Facts): string => `[${Array.from({ length: Number(partitions) || 1 }, () => '0').join(', ')}]`;

/** Numbers that go well, to start from one of them. */
const NUMBERS: Readonly<Record<string, readonly number[]>> = {
  scale: [1.1, 1.2, 0.9],
  scaleX: [1.1, -1, 0.9],
  scaleY: [1.1, 0.9],
  rotate: [8, -8, 15],
  x: [6, -6],
  y: [-6, 6],
  opacity: [0.5, 0, 1],
  weight: [3, 4],
  times: [2, 3],
  count: [2, 3],
  size: [20, 26, 34],
  radius: [8, 16, 0],
  fillAngle: [90, 45],
  z: [1, -1],
  fontSize: [14, 18],
  headSize: [1.5, 2],
  corner: [12, 0, 24],
  labelSize: [10, 12],
  patternSize: [40, 24],
  pad: [40, 80],
  shiftX: [10, -10],
  shiftY: [10, -10],
  labelAt: [0.3, 0.7],
  shadowX: [4, -4],
  shadowY: [4, 8],
  shadowBlur: [12, 24],
  shadowOpacity: [0.3, 0.6],
  zoom: [1.5, 2],
  burst: [12, 24],
  blur: [4, 8, 12],
  glow: [8, 16, 24],
  ripple: [1, 3, 5],
  progress: [25, 50, 100],
  rows: [5, 10],
  width: [200, 280],
  height: [80, 120],
  w: [200, 280],
  h: [80, 120],
  value: [40, 80],
  warn: [70],
  crit: [90],
  max: [100],
  top: [5, 10],
  partition: [0, 1],
  offset: [0, 1],
  format: [3],
  aspect: [1.6, 2.4],
  yMin: [0],
  yMax: [100],
  expect: [200, 503],
};
const METER_VALUES = [40, 80];
const STATUS_CODES = [200, 201, 404, 500];

export function numberOptions(key: string, area: string): Option[] {
  const samples = area === 'endpoint' && key === 'status' ? STATUS_CODES : (ownOf(NUMBERS, key) ?? []);
  return samples.map((value) => ({ label: String(value), help: keyHelp(key, area), picture: glyph('key') }));
}

/** The dates of a plan, from a day on. */
export const dayText = (after = 0, now = new Date()): string => {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + after);
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
};
const dateOptions = (label = dayText()): Option[] => [{ label, help: suggestTexts().today, picture: glyph('time') }];
const LENGTHS = ['1w', '3d', '2w'];
/** A week after the last date of the plan, so that no task ends before it starts. */
function dayAfter(facts: Facts, start = ''): string {
  const last = [...taskDates(facts), start, dayText()].sort().at(-1);
  return dayText(7, last === undefined ? undefined : new Date(`${last}T00:00:00`));
}
const SPANS: Readonly<Record<string, (facts: Facts, slot: Slot) => Option[]>> = {
  start: () => dateOptions(),
  end: (facts, { used }) => dateOptions(dayAfter(facts, used.get('start'))),
  date: () => dateOptions(),
  duration: () => LENGTHS.map((label) => ({ label, help: keyHelp('duration', 'task'), picture: glyph('time') })),
  lag: () => LENGTHS.map((label) => ({ label, help: keyHelp('lag', 'task'), picture: glyph('time') })),
};

/* ---------- words ---------- */

export function wordOptions(key: string, words: readonly string[], { type }: Facts, area: string): Option[] {
  const picture = (name: string): Picture => (key === 'ease' ? { kind: 'ease', name } : glyph(key === 'motion' ? 'motion' : key === 'chart' || (key === 'kind' && area === 'directive') ? 'chart' : 'word'));
  return words.map((label) => ({ label, help: wordHelp(key, label, area, type), picture: picture(label) }));
}

const lastTwo = (head: readonly Token[]): [string | undefined, string | undefined] => {
  const arrow = head.findIndex(({ value }) => /^\S*(--|\.\.|->)\S*$/.test(value));
  return arrow < 0 ? [undefined, undefined] : [head[0]?.value, head[arrow + 1]?.value];
};

const isQuery = ({ area, head }: Slot): boolean => area === 'query' || (area === 'shape' && head[2]?.value === 'chart');
const isPaint = (key: string): boolean => key === 'burstColor' || PAINT_KEYS.some((known) => known === key);
const isGantt = (area: string): boolean => area === 'task' || area === 'baseline' || area === 'marker';

/** The names of the file that an attribute takes; undefined for one that takes something else. */
export function namesFor(slot: Slot, facts: Facts): Option[] | undefined {
  const { key, area, used, head, pack } = slot;
  const from = area === 'query' ? head[1]?.value : used.get('data');
  if (isQuery(slot) && (includes(QUERY_COLUMNS, key) || key === 'steps')) return columnOptions(facts, from);
  switch (key) {
    case 'class':
      return area === 'style' ? styleNames(facts).filter(({ label }) => !standsOn(facts, 'styles', label, { name: head[1]?.value, pack })) : styleNames(facts);
    case 'as':
      return area === 'template' ? templateOptions(facts).filter(({ label }) => !standsOn(facts, 'templates', label, { name: head[1]?.value, pack })) : templateOptions(facts);
    case 'carry':
      return packetOptions(facts);
    case 'body':
      return bodyOptions(facts);
    case 'table':
    case 'data':
      return datasetOptions(facts);
    case 'show':
      return columnOptions(facts, used.get('table') ?? '');
    case 'time':
      return columnOptions(facts, from);
    case 'on':
      return area === 'heat' ? columnOptions(facts, from) : area === 'write' ? undefined : pieceOptions(facts);
    case 'from':
    case 'to':
      return pieceOptions(facts);
    case 'after':
      return area === 'task' ? pieceOptions(facts, taskIds(facts)) : undefined;
    case 'fromColumns':
      return entityColumns(facts, lastTwo(head)[0]);
    case 'toColumns':
      return entityColumns(facts, lastTwo(head)[1]);
    case 'motion':
      return motionsFor(slot, facts);
    default:
      return undefined;
  }
}

/** The movements of Oak go along a line; a box has its own ones, or none. */
function motionsFor({ area, head }: Slot, facts: Facts): Option[] {
  const own = motionOptions(facts);
  const isLine = area === 'edge' || (area === 'shape' && head[2]?.value === 'arrow') || (area === 'style' && head[1]?.value !== 'node');
  const words = isLine ? ARROW_MOTIONS : own.length > 0 ? ['none'] : [];
  return [...own, ...wordOptions('motion', words, facts, area)];
}

/** What an attribute can have, the best first. Empty when only the person knows. */
export function valuesFor(slot: Slot, facts: Facts): Option[] {
  const { key, kind, area, taken } = slot;
  if (kind === undefined && area === 'set') return METER_VALUES.map((value) => ({ label: String(value), help: suggestTexts().number, picture: glyph('data') }));
  if (kind === undefined && (area === 'update' || area === 'select')) return cellOptions(facts, slot.head[1]?.value, key);
  const names = namesFor(slot, facts);
  if (names) return names.filter(({ label }) => !taken.includes(label));
  const span = isGantt(area) ? ownOf(SPANS, key) : undefined;
  if (span) return span(facts, slot);
  if (area === 'data' && kind === undefined) return fieldOptions(facts, slot.head[1]?.value, key);
  if (key === 'at' && (area === 'comment' || area === 'reply')) return [{ label: `${new Date().toISOString().slice(0, 19)}Z`, help: suggestTexts().today, picture: glyph('time') }];
  if (key === 'committed') return [{ label: readAlready(facts), help: suggestTexts().number, picture: glyph('data') }];
  if (key === 'back') return backOptions(slot);
  if (key === 'with' && (area === 'show' || area === 'hide')) return [...wordOptions('with', SHOW_WITHS, facts, area), ...transitionOptions(facts)];
  if (kind === 'ms') return timeOptions(key);
  if (kind === 'bool') return wordOptions('switch', key === 'travels' ? ['true'] : ['true', 'false'], facts, area);
  // `iconColor` of a whole diagram says who chooses them, and not a colour.
  if (isPaint(key) && area !== 'directive') return paintOptions(facts, slot);
  if (key === 'travel') return wordOptions(key, TRAVELS, facts, area);
  if (key === 'tech') return techOptions();
  if (key === 'icon') return iconOptions(facts);
  if (key === 'meter') return [...metersIn(facts).keys()].map((label) => ({ label, help: keyHelp(key, area), picture: glyph('data') }));
  if (key === 'sides') return wordOptions(key, ['top', 'right', 'bottom', 'left'], facts, area).filter(({ label }) => !taken.includes(label));
  if (typeof kind === 'object') {
    const isOld = (key === 'chart' || (key === 'kind' && area === 'directive')) && !hasData(facts);
    return [...wordOptions(key, kind.enum.filter((word) => !isOld || !includes(NEW_CHART_KINDS, word)), facts, area), ...(kind.num ? numberOptions(key, area) : [])];
  }
  return numberOptions(key, area);
}

export const endOptions = (facts: Facts): Option[] => pieceOptions(facts, endsIn(facts));
