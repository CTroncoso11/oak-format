import { parseOak } from '../../dsl/index.js';
import { isCells } from '../../model/data/cells.js';
import type { Cell, Cells, Dataset } from '../../model/data/types.js';
import { NO_DEFINITIONS, definitionsFor } from '../../model/look/definitions.js';
import { FORMAT_DATA, FORMAT_FOUR, FORMAT_STYLES } from '../../model/look/rules.js';
import { GRAPH_KEYS, isGraphKind } from '../../model/graph-keys.js';
import { isObject, type JsonObject } from '../../model/model.js';
import { pagesOf } from '../../model/pages.js';
import { objects, str } from '../../model/parts/common.js';
import { sankeyNodes } from '../../model/parts/sankey.js';
import { messagesIn } from '../../model/scene/messages.js';
import { pieceIndex, type PieceIndex } from '../../model/scene/targets.js';
import type { Definitions } from '../../specs/look.js';
import { NO_FOUR, fourNamesOf, type FourNames } from '../four.js';
import { knownNames } from '../names.js';
import type { Picture } from '../types.js';
import { glyph, icon } from './option.js';
import { outlineOf, type Env, type LineKind } from './outline.js';
import { ownOf } from './own.js';
import type { Spot } from './spot.js';

/* What the file has already, without the line that is being written. */

export interface Facts extends Env {
  diagram: JsonObject;
  defs: Definitions;
  pieces: PieceIndex;
  four: FourNames;
}

export interface Link {
  from: string;
  to: string;
  label: string;
}

const NOTHING: JsonObject = {};
const NO_PIECES = pieceIndex(NOTHING);

function read(text: string, env: Env): Facts {
  const { data } = parseOak(text);
  const { page } = env;
  const names = (...known: JsonObject[]): FourNames => (env.format < FORMAT_FOUR ? NO_FOUR : fourNamesOf(known, outlineOf(text).filter((visit) => visit.env.page === undefined || visit.env.page === page)));
  if (!isObject(data)) return { ...env, diagram: NOTHING, defs: NO_DEFINITIONS, pieces: NO_PIECES, four: names() };
  const own = page === undefined ? data : objects(data.pages)[page]?.diagram;
  const diagram = isObject(own) ? own : NOTHING;
  const id = page === undefined ? undefined : pagesOf(data).find(({ index }) => index === page)?.id;
  return { ...env, diagram, defs: definitionsFor(data, id), pieces: pieceIndex(diagram, env.format), four: names(data, diagram) };
}

let last: { text: string; page: number | undefined; facts: Facts } | undefined;

/** The lines that hold things of the diagram, which are there also while their own line is being written. */
const HOLDERS: readonly LineKind[] = ['page', 'zone', 'block', 'else', 'section', 'package', 'transition', 'effect', 'template'];

/** The same facts while the person writes in one line. */
export function factsOf(text: string, { start, raw, kind, env, below }: Spot): Facts {
  const own = env ?? { type: '', format: 1 };
  if (kind === 'head' || kind === 'pages') return { ...own, diagram: NOTHING, defs: NO_DEFINITIONS, pieces: NO_PIECES, four: NO_FOUR };
  // Without their own line, the steps of a scene or the rows of a table would be read as boxes.
  const isHolder = HOLDERS.includes(kind) || (kind === 'box' && own.type === 'state');
  const taken = raw.length + (isHolder || below === 0 ? 0 : below + 1);
  const others = text.slice(0, start) + text.slice(start + taken);
  if (last?.text !== others || last.page !== own.page) last = { text: others, page: own.page, facts: read(others, own) };
  return last.facts;
}

export const hasLook = ({ format }: Env): boolean => format >= FORMAT_STYLES;
export const hasData = ({ format }: Env): boolean => format >= FORMAT_DATA;

/* ---------- boxes and connections ---------- */

const tasksIn = ({ diagram }: Facts): JsonObject[] => objects(diagram.sections).flatMap((section) => objects(section.tasks));

function elementOf(facts: Facts, id: string): JsonObject | undefined {
  const found = facts.pieces.piece(id)?.element;
  if (found) return found;
  const { type, diagram } = facts;
  const others = type === 'sequence' ? objects(diagram.participants) : type === 'sankey' ? sankeyNodes(diagram).map(({ id: own, title }): JsonObject => ({ id: own, title })) : type === 'gantt' ? tasksIn(facts) : [];
  return others.find((element) => element.id === id);
}

const firstText = (...texts: (string | undefined)[]): string => texts.find((text) => text !== undefined && text !== '') ?? '';

/** What a person reads of a box: its title, or its name. */
export function titleOf(facts: Facts, id: string): string {
  const { title, label, name, text, method, path } = elementOf(facts, id) ?? {};
  return firstText(str(title), str(label), str(name), str(text), [str(method), str(path)].join(' ').trim(), id);
}

/** The logo of the technology of a box, its icon or what it is. */
export function faceOf(facts: Facts, id: string): Picture {
  const { tech, icon: own } = elementOf(facts, id) ?? {};
  if (typeof tech === 'string') return icon(tech);
  if (typeof own === 'string') return icon(own);
  const piece = facts.pieces.piece(id);
  return glyph(piece?.role === 'zone' ? 'zone' : piece?.path.includes('endpoints') ? 'endpoint' : 'node');
}

const ENDS: Readonly<Record<string, readonly [string, number, string]>> = { sequence: ['steps', 0, 'from'], sankey: ['links', 0, 'from'] };

/** What a connection can join. */
export function endsIn({ diagram, type, format, defs }: Facts): readonly string[] {
  const path = isGraphKind(type) ? ([GRAPH_KEYS[type].edges, 0, 'from'] as const) : ownOf(ENDS, type);
  return (path && knownNames(diagram, [...path], format, defs)) ?? [];
}

export function linksIn({ diagram, type }: Facts): Link[] {
  const written = isGraphKind(type) ? objects(diagram[GRAPH_KEYS[type].edges]) : type === 'sankey' ? objects(diagram.links) : type === 'sequence' ? messagesIn(diagram).map(({ element }) => element) : [];
  return written.flatMap(({ from, to, label }) => (typeof from === 'string' && typeof to === 'string' ? [{ from, to, label: str(label) }] : []));
}

/** The other ends of the connections of a box. */
export const joinedTo = (facts: Facts, id: string): Set<string> => new Set(linksIn(facts).flatMap(({ from, to }) => (from === id ? [to] : to === id ? [from] : [])));

export const taskIds = (facts: Facts): string[] => tasksIn(facts).map(({ id }) => str(id));

/** The days that the tasks start or end. */
export const taskDates = (facts: Facts): string[] => tasksIn(facts).flatMap(({ start, end }) => [start, end].filter((day) => typeof day === 'string'));

/* ---------- data ---------- */

export const datasetsIn = ({ defs }: Facts): [string, Dataset][] => Object.entries(defs.datasets ?? {});
export const datasetOf = ({ defs }: Facts, name: string | undefined): Dataset | undefined => ownOf(defs.datasets, name);

export const packetOf = ({ defs }: Facts, name: string | undefined): NonNullable<Definitions['packets']>[string] | undefined => ownOf(defs.packets, name);

/** The values of a column, each one once, in the order of its rows. */
export function valuesIn({ columns, rows }: Dataset, name: string): Cell[] {
  const at = columns.findIndex((column) => column.name === name);
  return at < 0 ? [] : [...new Set(rows.flatMap((row) => row[at] ?? []))];
}

/** The meters of all the boxes, with their values. */
export function metersIn({ pieces }: Facts, only?: string): Map<string, string> {
  const ids = only === undefined ? pieces.ids : [only];
  const boxes = ids.map((id) => pieces.piece(id)?.element).filter((element) => element !== undefined);
  return new Map(boxes.flatMap(({ meter, value }): [string, string][] => (typeof meter === 'string' ? [[meter, typeof value === 'number' ? String(value) : '']] : [])));
}

/** The data of a case, or those of all of them. */
export function caseData({ diagram }: Facts, scenario?: string): Cells {
  const found = objects(diagram.scenarios).filter(({ id }) => scenario === undefined || id === scenario);
  return Object.fromEntries(found.flatMap(({ data }) => (isCells(data) ? Object.entries(data) : [])));
}

/** A name that nothing has yet. */
export function fresh(base: string, taken: Iterable<string>): string {
  const known = taken instanceof Set ? taken : new Set(taken);
  if (!known.has(base)) return base;
  let n = 2;
  while (known.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}
