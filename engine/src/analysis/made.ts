import { FENCE, isFence, opensBlock, tokenize } from '../dsl/lexer.js';
import { toOak } from '../dsl/index.js';
import { lookTexts } from '../i18n/look.js';
import { sceneTexts } from '../i18n/scene.js';
import { GRAPH_KEYS } from '../model/graph-keys.js';
import { ALL_DEFINITION_KEYS, type DefinitionKey } from '../model/look/definitions.js';
import { FORMAT_DATA, FORMAT_FIVE, FORMAT_FOUR, FORMAT_MAX, FORMAT_STYLES, isLookName } from '../model/look/rules.js';
import { isObject, type Json, type JsonObject } from '../model/model.js';
import { Id } from '../specs/id.js';
import { idsIn } from './declared.js';
import type { DiagramAt, Path } from './issues.js';
import { indentOf, isBlank } from './lines.js';
import { endOfBody } from './open-ends.js';
import { eolOf, quotedIn, type ReadText } from './reading.js';
import type { Fix, MadeThing, TextEdit } from './types.js';

/* What a name that points to nothing lacks: a line that makes it, written as Oak writes it and put with the others of its kind. */

/* ---------- what it is ---------- */

/** The message of a missing definition, without a suggestion. */
const MISSING: Partial<Record<MadeThing, (name: string) => string>> = {
  style: (name) => lookTexts().missingClass(name, ''),
  color: (name) => lookTexts().missingColor(name, ''),
  motion: (name) => sceneTexts().missingMotion(name, ''),
  packet: (name) => sceneTexts().missingPacket(name, ''),
  dataset: (name) => sceneTexts().data.missingDataset(name, ''),
  body: (name) => sceneTexts().data.missingBody(name, ''),
};

const isMade = (what: string): what is keyof typeof MISSING => Object.hasOwn(MISSING, what);

export const missingDefinition = (message: string, name: string): MadeThing | undefined =>
  Object.entries(MISSING).flatMap(([what, text]) => (isMade(what) && message.startsWith(text(name)) ? [what] : []))[0];

export const isMissingPiece = (message: string, name: string): boolean => message.startsWith(sceneTexts().missingPiece(name, ''));

/* ---------- how it is written ---------- */

const titleOf = (name: string): string => {
  const words = name.replace(/[-_.]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1) || name;
};

interface PieceKind {
  what: MadeThing;
  key: string;
  /** The other lists of its level. */
  beside: readonly string[];
  titleKey?: string;
}

const PIECES: Readonly<Record<string, PieceKind>> = {
  architecture: { what: 'node', key: 'nodes', beside: ['zones'], titleKey: 'title' },
  flow: { what: 'node', key: 'nodes', beside: ['lanes'], titleKey: 'label' },
  sequence: { what: 'participant', key: 'participants', beside: [], titleKey: 'label' },
  er: { what: 'entity', key: 'entities', beside: [] },
  class: { what: 'class', key: 'classes', beside: ['namespaces'] },
  state: { what: 'state', key: 'states', beside: [], titleKey: 'label' },
};

const typeOf = ({ type }: JsonObject): string => (typeof type === 'string' ? type : '');
const pieceKind = (diagram: JsonObject): PieceKind | undefined => (Object.hasOwn(PIECES, typeOf(diagram)) ? PIECES[typeOf(diagram)] : undefined);

/** The lines of some statements, without the one of the type. */
const linesOf = (data: JsonObject): string[] => toOak(data).trimEnd().split('\n').slice(2);

/** Where a query reads numbers and where texts. */
const NUMBER_COLUMNS = ['sum', 'avg', 'x', 'y', 'size', 'metric'] as const;
const TEXT_COLUMNS = ['by', 'split', 'color', 'on', 'time', 'show', 'steps'] as const;

/** The columns that the one who asks for a dataset names, or two of any. */
function columnsFor(owner: Json | undefined): JsonObject[] {
  const named = (keys: readonly string[]): string[] => (isObject(owner) ? keys.flatMap((key) => [owner[key]].flat().flatMap((name) => (typeof name === 'string' ? [name] : []))) : []);
  const numbers = new Set(named(NUMBER_COLUMNS));
  const texts = new Set(named(TEXT_COLUMNS).filter((name) => !numbers.has(name)));
  if (numbers.size + texts.size === 0) return [{ name: 'id', type: 'number' }, { name: 'name', type: 'text' }];
  return [...[...texts].map((name) => ({ name, type: 'text' })), ...[...numbers].map((name) => ({ name, type: 'number' }))];
}

const DEFINITIONS: Partial<Record<MadeThing, { key: DefinitionKey; value: (name: string, owner: Json | undefined) => Json; prefix?: string }>> = {
  color: { key: 'colors', value: () => '#2f6db5' },
  style: { key: 'styles', value: () => ({ order: 1, weight: 'thick' }), prefix: '.' },
  // Everything that moves can change its opacity, and only the boxes their size.
  motion: { key: 'motions', value: () => ({ durationMs: 600, frames: [{ at: 50, opacity: 0.4 }] }) },
  packet: { key: 'packets', value: () => ({}) },
  dataset: { key: 'datasets', value: (name, owner) => ({ title: titleOf(name), columns: columnsFor(owner), rows: [] }) },
  body: { key: 'bodies', value: () => ({ format: 'json', text: '{}' }) },
};

/* ---------- where it goes ---------- */

/** The place of a new line: after this one, counted from 0. */
interface Place {
  after: number;
  indent: string;
  /** What is new of its kind goes apart from the rest. */
  isApart: boolean;
}

/** A diagram inside its text. */
class Section {
  /** Where its paths start in the file. */
  constructor(
    private readonly read: ReadText,
    private readonly at: Path,
    private readonly data: JsonObject,
  ) {}

  private lineOf(path: Path): number {
    return this.read.spanOf([...this.at, ...path], '').line - 1;
  }

  private get head(): number {
    return this.lineOf(['type']);
  }

  private raw(line: number): string {
    return this.read.lines[line] ?? '';
  }

  /** The indent of its statements. */
  private get indent(): string {
    const own = this.raw(this.head);
    let least: string | undefined;
    for (const raw of this.read.lines.slice(this.head + 1)) {
      if (isBlank(raw) || raw.trimStart().startsWith('#')) continue;
      if (this.at.length > 0 && indentOf(raw) < indentOf(own)) break;
      if (least === undefined || indentOf(raw) < indentOf(least)) least = raw;
    }
    return (least ?? own).slice(0, indentOf(least ?? own));
  }

  /** The statement that holds a line, and its last line. */
  private statement(line: number): { start: number; end: number } {
    let start = line;
    while (start > this.head + 1 && (isBlank(this.raw(start)) || indentOf(this.raw(start)) > this.indent.length)) start--;
    if (opensBlock(this.raw(start))) {
      const close = this.read.lines.findIndex((raw, i) => i > start && isFence(raw));
      return { start, end: close > 0 ? close : endOfBody(this.read.lines, start) - 1 };
    }
    let end = start;
    for (let i = start + 1; i < this.read.lines.length; i++) {
      if (isBlank(this.raw(i))) continue;
      if (indentOf(this.raw(i)) <= indentOf(this.raw(start))) break;
      end = i;
    }
    return { start, end };
  }

  private lastOf(keys: readonly string[]): { start: number; end: number } | undefined {
    const lines = keys.flatMap((key) => {
      const list = this.data[key];
      const names: Path = Array.isArray(list) ? list.map((_, i) => i) : isObject(list) ? Object.keys(list) : [];
      return names.map((name) => this.lineOf([key, name]));
    });
    const last = lines.reduce((max, line) => Math.max(max, line), this.head);
    return last > this.head ? this.statement(last) : undefined;
  }

  /** The last line of what the diagram says about itself: its type, its title, its legend. */
  private get lastDirective(): number {
    const own = new Set(Object.entries(this.data).flatMap(([key, value]) => (isObject(value) || (Array.isArray(value) && value.some(isObject)) ? [] : [this.lineOf([key])])));
    let line = this.head;
    while (own.has(line + 1)) line++;
    return line;
  }

  forDefinition(key: DefinitionKey): Place {
    const same = this.lastOf([key]);
    const { indent } = this;
    if (same) return { after: same.end, indent, isApart: same.end > same.start };
    const other = this.lastOf(ALL_DEFINITION_KEYS);
    return { after: other?.end ?? this.lastDirective, indent, isApart: true };
  }

  forPiece({ key, beside }: PieceKind, edgesKey: string): Place {
    const { indent } = this;
    const last = this.lastOf([key, ...beside]);
    if (last) return { after: last.end, indent, isApart: last.end > last.start };
    const edges = this.data[edgesKey];
    const first = Array.isArray(edges) && edges.length > 0 ? this.lineOf([edgesKey, 0]) : 0;
    if (first > this.head) return { after: first - 1, indent, isApart: true };
    return { after: this.lastOf(ALL_DEFINITION_KEYS)?.end ?? this.lastDirective, indent, isApart: true };
  }

  forEdge(edgesKey: string, piece: PieceKind): Place {
    const last = this.lastOf([edgesKey]);
    if (last) return { after: last.end, indent: this.indent, isApart: false };
    return { ...this.forPiece(piece, edgesKey), isApart: true };
  }
}

/** A line that is further in than its neighbours would be inside of what goes before it. */
function afterDeeper(lines: readonly string[], after: number, indent: string): number {
  let last = after;
  for (let i = after + 1; i < lines.length && (isBlank(lines[i]) || indentOf(lines[i] ?? '') > indent.length); i++) if (!isBlank(lines[i])) last = i;
  return last;
}

/** New lines after another one, with a blank line around what goes apart. */
function insertion(read: ReadText, { after: wanted, indent, isApart }: Place, lines: readonly string[]): TextEdit {
  const after = afterDeeper(read.lines, wanted, indent);
  const eol = eolOf(read.text);
  const at = read.index.offsetOf(after, (read.lines[after] ?? '').length);
  const before = isApart && !isBlank(read.lines[after]) ? [''] : [];
  const isLast = after >= read.lines.length - 1;
  const behind = isApart && !isLast && !isBlank(read.lines[after + 1]) ? [''] : [];
  return { from: at, to: at, insert: [...before, ...lines.map((line) => (line === '' ? line : `${indent}${line}`)), ...behind].map((line) => `${eol}${line}`).join('') };
}

export interface Maker {
  read: ReadText;
  /** The diagram that uses the name, and the file with the definitions that it shares. */
  used: DiagramAt;
  file: JsonObject;
}

export function makesDefinition({ read, file, used }: Maker, what: MadeThing, name: string, owner: Json | undefined): Fix | undefined {
  const kind = DEFINITIONS[what];
  // The end of another body would close the one that is open.
  const isInBody = what === 'body' && read.errors.some(({ fixes }) => fixes.some((fix) => fix.kind === 'close' && fix.text === FENCE));
  if (!kind || !isLookName(name) || isInBody) return undefined;
  const { key, value, prefix = '' } = kind;
  const format = typeof used.format === 'number' ? used.format : FORMAT_MAX;
  const lines = linesOf({ type: 'flow', format: Math.max(format, key === 'datasets' || key === 'bodies' ? FORMAT_DATA : 0), [key]: { [`${prefix}${name}`]: value(name, owner) } });
  return { kind: 'create', what, name, edits: [insertion(read, new Section(read, [], file).forDefinition(key), lines)] };
}

export const edgesOf = (type: string): string => Object.entries(GRAPH_KEYS).find(([kind]) => kind === type)?.[1].edges ?? 'steps';

const sectionOf = ({ read, used }: Maker): Section => new Section(read, used.path, used.diagram);

/** The diagrams whose connections need nothing but their two ends. */
const PLAIN_EDGES = ['architecture', 'flow', 'state'];
const edgeLines = (type: string, [from, to]: Pair): string[] => linesOf({ type, [edgesOf(type)]: [{ from, to }] });

/** Two pieces that something needs joined. */
export type Pair = readonly [from: string, to: string];

/** A piece and, for what goes over connections, those that it needs with the others. */
export function makesPiece(maker: Maker, name: string, pairs: readonly Pair[] = []): Fix | undefined {
  const { diagram, format } = maker.used;
  const kind = pieceKind(diagram);
  // A zone has a name too, and no connection goes to it.
  if (!kind || !Id.safeParse(name).success || idsIn(diagram).includes(name)) return undefined;
  const type = typeOf(diagram);
  const lines = linesOf({ type, ...(format === undefined ? {} : { format }), [kind.key]: [{ id: name, ...(kind.titleKey === undefined ? {} : { [kind.titleKey]: titleOf(name) }) }] });
  const piece = insertion(maker.read, sectionOf(maker).forPiece(kind, edgesOf(type)), lines);
  const edges = PLAIN_EDGES.includes(type) ? pairs.flatMap((pair) => edgeLines(type, pair)) : [];
  const joins = edges.length > 0 ? [insertion(maker.read, sectionOf(maker).forEdge(edgesOf(type), kind), edges)] : [];
  // With no other connection both go in the same place, and a place takes one edit.
  const isSamePlace = joins[0]?.from === piece.from;
  return { kind: 'create', what: kind.what, name, edits: isSamePlace ? [{ ...piece, insert: piece.insert + joins.map(({ insert }) => insert).join('') }] : [piece, ...joins] };
}

/** The connection that an action names and that nobody wrote. */
export function makesEdge(maker: Maker, message: string): Fix | undefined {
  const type = typeOf(maker.used.diagram);
  const kind = pieceKind(maker.used.diagram);
  const [from, to] = quotedIn(message);
  if (!kind || !PLAIN_EDGES.includes(type) || from === undefined || to === undefined || !message.startsWith(sceneTexts().missingEdge(from, to))) return undefined;
  const key = edgesOf(type);
  const [text = ''] = edgeLines(type, [from, to]);
  return { kind: 'add', text, edits: [insertion(maker.read, sectionOf(maker).forEdge(key, kind), [text])] };
}

/* ---------- what an element lacks ---------- */

/** A title after the id of a box. */
export function addsTitle({ index }: ReadText, name: string, line: number, endCol: number): Fix {
  const text = JSON.stringify(titleOf(name));
  const at = index.offsetOf(line - 1, endCol - 1);
  return { kind: 'add', text, edits: [{ from: at, to: at, insert: ` ${text}` }] };
}

/** The `format` that a message asks for. */
export const formatNeeded = (message: string): number | undefined => [FORMAT_DATA, FORMAT_STYLES, FORMAT_FIVE, FORMAT_FOUR, FORMAT_FIVE].find((format) => message === lookTexts().needsFormat(format));

/** The `format` that the file needs, in its first line. */
export function addsFormat({ index, lines }: ReadText, format: number): Fix | undefined {
  const line = lines.findIndex((raw) => tokenize(raw).tokens.length > 0);
  const { tokens } = tokenize(lines[line] ?? '');
  const last = tokens.at(-1);
  if (!last) return undefined;
  const edit = (from: number, to: number, insert: string): Fix | undefined => (lines[line]?.slice(from, to) === insert ? undefined : { kind: 'add', text: `format ${format}`, edits: [{ from: index.offsetOf(line, from), to: index.offsetOf(line, to), insert }] });
  const old = tokens.findIndex(({ kind, value }) => kind === 'word' && /^format(?::.+)?$/.test(value));
  const word = tokens[old];
  if (word && word.value.includes(':')) return edit(word.start + word.value.indexOf(':') + 1, word.end, String(format));
  const number = word && tokens.slice(old + 1).find(({ kind }) => kind !== 'punct');
  if (number && /^-?[\d.]/.test(number.value)) return edit(number.start, number.end, String(format));
  if (tokens[0]?.value !== 'pages') return edit(last.end, last.end, ` format ${format}`);
  return last.value === ']' ? edit(last.start, last.start, `${tokens.at(-2)?.value === '[' ? '' : ', '}format: ${format}`) : edit(last.end, last.end, ` [format: ${format}]`);
}
