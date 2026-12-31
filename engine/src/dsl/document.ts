import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { addsAfter, removes, usesInstead, type Hint, type ReadError } from './hints.js';
import { ARROWS, formatOfHead, formatWord, quote, isNumberText, type SourceLine, type Token } from './lexer.js';
import { isArrowTok, isPunct, LOCKED_WORD, Out, ParseContext, suggest, type Path, type Span, type Tail } from './context.js';
import { coerce, formatAny, formatValue, isObject, plain, put, record, ValueReader, type FieldKind, type FieldTable, type JsonObject, type JsonValue } from './values.js';
import { DIAGRAM_TYPES, DIRECTIONS, includes } from './vocab.js';
import { ANIMATE_KEYWORD, animateKeys, isAnimateLine, readAnimate, writeAnimate } from './animate.js';
import { FORMAT_KEYWORD, definitionWords, explainDefinitions, formatIssue, isDefinitionLine, isTooNew, isWritableFormat, readDefinition, writableDefinitions, writeDefinitions } from './look.js';
import type { DressRole } from '../model/look/table.js';
import { isLookOf, withLook } from './families/dress.js';
import { FORMAT_DATA, FORMAT_FIVE, FORMAT_FOUR, FORMAT_SIX, FORMAT_MAX, FORMAT_STYLES } from '../model/look/rules.js';
import { sceneBlocks, writeSceneBlocks } from './scene-blocks.js';
import { OVERLAY_KEYWORDS, isOverlayLine, overlayKeys, readOverlay, writeOverlay } from './overlay.js';

export class DocParser extends ParseContext {
  private lastOrder: number | undefined;
  /** What the line that is being read would take with `format 5`. */
  private isLater: (key: string) => boolean = () => false;
  private readonly prefix: Path;

  /** `format` is the one of the file, 1 without it: some words exist only from one on. */
  constructor(
    readonly data: JsonObject,
    readonly format = 1,
    parent?: ParseContext,
    prefix: Path = [],
  ) {
    super(parent);
    this.prefix = prefix;
  }

  override fullPath(path: Path): Path {
    return this.prefix.length > 0 ? [...this.prefix, ...path] : path;
  }

  override error(line: SourceLine, message: string, first?: Token, last?: Token, path: Path = [], hints: readonly (Hint | undefined)[] = []): void {
    super.error(line, message, first, last, this.fullPath(path), hints);
  }

  override mark(path: Path, line: SourceLine, first?: Token, last?: Token): void {
    super.mark(this.fullPath(path), line, first, last);
  }

  override markAs(path: Path, written: Path): void {
    super.markAs(this.fullPath(path), this.fullPath(written));
  }

  override unknownField(key: string, what: string, hint: string): string {
    if (!this.hasFive && this.isLater(key)) return lookTexts().needsFormat(FORMAT_FIVE);
    if (!this.hasSix && key === 'parts') return lookTexts().needsFormat(FORMAT_SIX);
    return !this.hasFour && key === 'as' ? lookTexts().needsFormat(FORMAT_FOUR) : super.unknownField(key, what, hint);
  }

  /** The fields of the next line, with the look that its element takes. */
  dress(table: FieldTable, role: DressRole): FieldTable {
    this.isLater = (key) => isLookOf(table, role, key);
    return withLook(table, role, this.format);
  }

  override applyAttrs(...args: Parameters<ParseContext['applyAttrs']>): void {
    super.applyAttrs(...args);
    this.isLater = () => false;
  }

  /** The reader of the lines under one: they fill `data`, that is the value of `path`. */
  within(data: JsonObject, path: Path): DocParser {
    return new DocParser(data, this.format, this, path);
  }

  /** Whether the words of `format 3` exist here. */
  get hasData(): boolean {
    return this.format >= FORMAT_DATA;
  }

  /** Whether the words of `format 4` exist here. */
  get hasFour(): boolean {
    return this.format >= FORMAT_FOUR;
  }

  /** Whether every piece takes a look here. */
  get hasFive(): boolean {
    return this.format >= FORMAT_FIVE;
  }

  /** Whether the templates have parts here. */
  get hasSix(): boolean {
    return this.format >= FORMAT_SIX;
  }

  /** The place of the next style of the file. */
  nextOrder(): number {
    this.lastOrder = (this.lastOrder ?? (isObject(this.data.styles) ? Object.keys(this.data.styles).length : 0)) + 1;
    return this.lastOrder;
  }

  /** Records `@ x,y` of a declaration whose id is `id`. */
  position(line: SourceLine, id: string, tail: Tail): void {
    if (!tail.pos) return;
    put(record(this.data, 'positions'), id, tail.pos.locked ? { x: tail.pos.x, y: tail.pos.y, locked: true } : { x: tail.pos.x, y: tail.pos.y });
    this.mark(['positions', id], line, tail.pos.first, tail.pos.last);
  }
}

/** `x, y` or `x, y locked` when the position has only those fields; undefined for anything else. */
function plainPosition(v: unknown, sep: string): string | undefined {
  if (!isObject(v) || typeof v.x !== 'number' || typeof v.y !== 'number') return undefined;
  const keys = Object.keys(v).length;
  if (keys === 2) return `${String(v.x)}${sep}${String(v.y)}`;
  return keys === 3 && v.locked === true ? `${String(v.x)}${sep}${String(v.y)} ${LOCKED_WORD}` : undefined;
}

export class DocWriter extends Out {
  private readonly used = new Set<string>();
  private readonly positions: Record<string, unknown> | undefined;

  constructor(
    readonly data: Record<string, unknown>,
    private readonly reserved: ReadonlySet<string>,
    format = 1,
  ) {
    super(format);
    this.positions = isObject(data.positions) ? data.positions : undefined;
  }

  get hasData(): boolean {
    return this.format >= FORMAT_DATA;
  }

  get hasFour(): boolean {
    return this.format >= FORMAT_FOUR;
  }

  get hasSix(): boolean {
    return this.format >= FORMAT_SIX;
  }

  /** The fields of a line, with the look that its element takes. */
  dress(table: FieldTable, role: DressRole): FieldTable {
    return withLook(table, role, this.format);
  }

  /** `@ x,y` for the first declaration of `id` that has a plain position. */
  pos(id: unknown): string {
    if (typeof id !== 'string' || !this.positions || this.used.has(id)) return '';
    const p = plainPosition(this.positions[id], ',');
    if (p === undefined) return '';
    this.used.add(id);
    return `@ ${p}`;
  }

  /** A bare declaration whose id would read as a keyword needs the explicit `node` prefix. */
  isReserved(id: string): boolean {
    return this.reserved.has(id);
  }

  leftoverPositions(): void {
    if (!this.positions) return;
    const rest = Object.entries(this.positions).filter(([id, v]) => !this.used.has(id) && v !== undefined);
    if (rest.length === 0 && Object.keys(this.positions).length > 0) return;
    this.blank();
    this.line(0, 'positions');
    for (const [id, v] of rest) this.line(1, formatWord(id), plainPosition(v, ', ') ?? formatAny(v));
  }
}

export interface Family {
  /** Type-level directives, in canonical order. */
  directives: FieldTable;
  /** Top-level keys written by the body. */
  bodyKeys: readonly string[];
  /** Body lists the parser only creates when used; an explicit empty one is kept with `set key: []`. */
  optionalLists?: readonly string[];
  positions?: boolean;
  /** Statement keywords: a declaration whose id is one of them needs an explicit prefix. */
  keywords: readonly string[];
  /** A word allowed on the type line besides the direction (chart kind). */
  headWord?: { key: string; values: readonly string[]; /** The ones that came with `format 3`. */ newer?: readonly string[] };
  /** The type line has the id and the title of the diagram, `topic pedidos "Pedidos"`: what to say when there is no id. */
  named?: () => string;
  /** The top-level keys that the body writes only with `format 3`. */
  dataKeys?: (data: Record<string, unknown>) => readonly string[];
  parse(lines: SourceLine[], doc: DocParser): void;
  write(w: DocWriter): void;
}

const BASE: FieldTable = {
  title: 'str',
  kicker: 'str',
  lead: 'str',
  aspect: 'num',
  iconColor: { enum: ['theme', 'brand'] },
  lang: { enum: ['es', 'en'] },
  legend: 'bool',
};

export interface DocResult {
  data: unknown;
  errors: ReadError[];
  locate: (path: Path) => Span | undefined;
}

function directiveValue(doc: DocParser, line: SourceLine, kind: FieldKind): JsonValue | undefined {
  const t = line.tokens;
  const [first] = t;
  if (!first) return undefined;
  const start = isPunct(t[1], ':') ? 2 : 1;
  if (kind === 'str') return doc.text(line, start, t.length);
  const reader = new ValueReader(line.raw, t, start, t.length, (tok, m, hint) => doc.error(line, m, tok, undefined, [], [hint]));
  if (kind === 'strs' && !isPunct(t[start], '[')) {
    const out: JsonValue[] = [];
    const stops = new Set([',']);
    while (!reader.done) {
      const v = reader.value(stops);
      if (v) out.push(coerce(v, 'str'));
      else {
        const comma = t[Math.min(reader.index, t.length - 1)] ?? first;
        doc.error(line, dslTexts().document.missingBetweenCommas, comma, undefined, [], [removes(line, comma)]);
      }
      if (!reader.skip(',')) break;
    }
    if (!reader.done) doc.error(line, dslTexts().document.extraAfterValues, t[reader.index], t[t.length - 1]);
    return out;
  }
  const v = reader.value(new Set());
  if (!v) return kind === 'bool' ? true : undefined;
  if (!reader.done) doc.error(line, dslTexts().document.extraAfterDirective, t[reader.index], t[t.length - 1]);
  return coerce(v, kind);
}

function readSet(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const key = t[1];
  if (!key || key.kind === 'punct' || !isPunct(t[2], ':')) {
    doc.error(line, dslTexts().document.setSyntax, key?.kind === 'punct' ? t[0] : (key ?? t[0]), undefined, [], [key && t[2] && key.kind === 'word' && t[2].kind !== 'punct' ? addsAfter(key, ':') : undefined]);
    return;
  }
  const reader = new ValueReader(line.raw, t, 3, t.length, (tok, m, hint) => doc.error(line, m, tok, undefined, [], [hint]));
  const v = reader.value(new Set());
  if (!v) {
    doc.error(line, dslTexts().document.missingValue(key.value), key);
    return;
  }
  put(doc.data, key.value, plain(v));
  doc.mark([key.value], line, t[3], t[t.length - 1]);
}

function readPositions(doc: DocParser, line: SourceLine): void {
  const positions = record(doc.data, 'positions');
  doc.mark(['positions'], line);
  for (const child of line.children) {
    doc.consume(child);
    const t = child.tokens;
    const id = t[0];
    if (!id || id.kind === 'punct') {
      doc.error(child, dslTexts().document.expectedPosition, id);
      continue;
    }
    const x = t[1];
    const y = t[3];
    const locked = t.length === 5 && t[4]?.kind === 'word' && t[4].value === LOCKED_WORD;
    if ((t.length === 4 || locked) && x && y && isPunct(t[2], ',') && isNumberText(x.value) && isNumberText(y.value)) {
      put(positions, id.value, locked ? { x: Number(x.value), y: Number(y.value), locked: true } : { x: Number(x.value), y: Number(y.value) });
    } else {
      const v = new ValueReader(child.raw, t, 1, t.length, (tok, m, hint) => doc.error(child, m, tok, undefined, [], [hint])).value(new Set());
      if (!v) {
        doc.error(child, dslTexts().document.missingPosition(id.value), id);
        continue;
      }
      put(positions, id.value, plain(v));
    }
    doc.mark(['positions', id.value], child, t[1], t[t.length - 1]);
  }
}

/** What a page takes from its file: the `format` of the `pages` line, if it has one. */
export interface Inherited {
  format?: number;
}

/** `formt 3` is not near any other word of the first line. */
const formatHint = (tok: Token, next: Token | undefined): Hint | undefined =>
  next?.kind === 'word' && isNumberText(next.value) && suggest(tok.value, [FORMAT_KEYWORD]) !== '' ? usesInstead(tok, FORMAT_KEYWORD) : undefined;

const isFormatWord = (tok: Token): boolean => tok.kind === 'word' && tok.value === FORMAT_KEYWORD;
const isHeadWord = (word: string): boolean => word === FORMAT_KEYWORD || includes(DIRECTIONS, word);

/** Reads the id and the title after the type; returns the place of the next word. */
function readName(doc: DocParser, head: SourceLine, missing: () => string): number {
  const [typeTok, id, title] = head.tokens;
  const isId = id !== undefined && (id.kind === 'str' || (id.kind === 'word' && !isHeadWord(id.value)));
  if (!isId) {
    doc.error(head, missing(), typeTok, undefined, ['id']);
    return 1;
  }
  doc.data.id = id.value;
  doc.mark(['id'], head, id);
  if (title?.kind !== 'str') return 2;
  doc.data.title = title.value;
  doc.mark(['title'], head, title);
  return 3;
}

/** `title "1" --> "*" b` is a relation of the class `title`: a text and an arrow after it. */
const startsWithCardinality = ({ tokens: [first, card, arrow] }: SourceLine): boolean => first?.kind === 'word' && card?.kind === 'str' && isArrowTok(arrow);

/** Reads one diagram from its top-level lines (the first one is the type line). `inherited` says that it is a page of a file. */
export function parseDocument(roots: SourceLine[], families: Record<string, Family>, inherited?: Inherited): DocResult {
  const head = roots[0];
  const probe = new ParseContext();
  const typeTok = head?.tokens[0];
  if (!head || !typeTok) {
    probe.errors.push({ line: 1, col: 1, endCol: 2, message: dslTexts().document.empty(DIAGRAM_TYPES.join(', ')), path: '' });
    return { data: undefined, errors: probe.errors, locate: () => undefined };
  }
  const family = includes(DIAGRAM_TYPES, typeTok.value) ? families[typeTok.value] : undefined;
  if (!family) {
    probe.consume(head);
    probe.error(head, dslTexts().document.badType(DIAGRAM_TYPES.join(', '), typeTok.value, suggest(typeTok.value, DIAGRAM_TYPES)), typeTok);
    return { data: undefined, errors: probe.errors, locate: () => undefined };
  }
  const data: JsonObject = { type: typeTok.value };
  const doc = new DocParser(data, inherited?.format ?? formatOfHead(head.tokens) ?? (head.tokens.some(isFormatWord) ? FORMAT_STYLES : 1));
  doc.consume(head);
  doc.mark([], head);
  doc.mark(['type'], head, typeTok);
  const allowed = [...DIRECTIONS, ...(family.headWord?.values ?? [])];
  for (let i = family.named ? readName(doc, head, family.named) : 1; i < head.tokens.length; i++) {
    const tok = head.tokens[i];
    if (!tok) continue;
    if (isFormatWord(tok)) {
      const next = head.tokens[i + 1];
      const value = next && !allowed.includes(next.value) ? next : undefined;
      if (value) i++;
      const format = value?.kind === 'word' && isNumberText(value.value) ? Number(value.value) : undefined;
      if (inherited) doc.error(head, dslTexts().look.formatInPage, tok, value);
      else if (format === undefined) doc.error(head, dslTexts().look.missingFormat, value ?? tok, undefined, [], [value ? usesInstead(value, String(FORMAT_MAX)) : addsAfter(tok, String(FORMAT_MAX), ` ${FORMAT_MAX}`)]);
      else {
        const issue = formatIssue(format);
        if (isTooNew(format) && issue !== undefined) {
          probe.error(head, issue, value, undefined, [FORMAT_KEYWORD]);
          return { data: undefined, errors: probe.errors, locate: () => undefined };
        }
        data.format = format;
        doc.mark([FORMAT_KEYWORD], head, value);
        if (issue !== undefined) doc.error(head, issue, value, undefined, [FORMAT_KEYWORD], [value && usesInstead(value, String(FORMAT_MAX))]);
      }
    } else if (includes(DIRECTIONS, tok.value)) {
      data.direction = tok.value;
      doc.mark(['direction'], head, tok);
    } else if (family.headWord && family.headWord.values.includes(tok.value)) {
      data[family.headWord.key] = tok.value;
      if (!doc.hasData && family.headWord.newer?.includes(tok.value)) doc.error(head, lookTexts().needsFormat(FORMAT_DATA), tok);
      doc.mark([family.headWord.key], head, tok);
    } else {
      const hint = formatHint(tok, head.tokens[i + 1]);
      doc.error(head, dslTexts().document.badHeadWord(tok.value, allowed.join(', '), suggest(tok.value, allowed)), tok, undefined, [], [hint]);
      if (hint) i++;
    }
  }
  const directives: FieldTable = { ...BASE, direction: { enum: DIRECTIONS }, ...family.directives };
  const body: SourceLine[] = [];
  for (const line of [...head.children, ...roots.slice(1)]) {
    const first = line.tokens[0];
    const word = first?.kind === 'word' && !isArrowTok(line.tokens[1]) ? first.value : undefined;
    const kind = word !== undefined && Object.hasOwn(directives, word) ? directives[word] : undefined;
    if (data.type === 'class' && startsWithCardinality(line)) body.push(line);
    else if (isDefinitionLine(line, doc.format, data.type)) readDefinition(doc, line);
    else if (word === 'set') {
      doc.consume(line);
      readSet(doc, line);
    } else if (word === 'positions' && family.positions) {
      doc.consume(line);
      readPositions(doc, line);
    } else if (isAnimateLine(line)) {
      readAnimate(doc, line);
    } else if (isOverlayLine(line)) {
      readOverlay(doc, line);
    } else if (word !== undefined && kind !== undefined) {
      doc.consume(line);
      const v = directiveValue(doc, line, kind);
      if (v === undefined) doc.error(line, dslTexts().document.missingValue(word), first);
      else {
        data[word] = v;
        const valueAt = isPunct(line.tokens[1], ':') ? 2 : 1;
        doc.mark([word], line, line.tokens[valueAt] ?? first, line.tokens.at(-1));
      }
      if (line.children.length > 0) doc.error(line.children[0] ?? line, dslTexts().document.directiveWithChildren(word));
    } else body.push(line);
  }
  family.parse(body, doc);
  explainDefinitions(doc.errors, body, doc.format);
  return { data, errors: doc.errors, locate: (path) => doc.locate(path) };
}

function fits(v: unknown, kind: FieldKind): boolean {
  if (kind === 'str' || typeof kind === 'object') return typeof v === 'string';
  if (kind === 'num') return typeof v === 'number';
  if (kind === 'bool') return typeof v === 'boolean';
  if (kind === 'strs') return Array.isArray(v) && v.every((e) => typeof e === 'string');
  return true;
}

function directiveLine(key: string, v: unknown, kind: FieldKind): string {
  if (kind === 'bool') return v === true ? key : `${key} off`;
  if (kind === 'str' && typeof v === 'string') return `${key} ${quote(v)}`;
  if (kind === 'strs' && Array.isArray(v)) {
    // A line whose second word is an arrow is a connection.
    const words = v.map((e, i) => (i === 0 && typeof e === 'string' && ARROWS.has(e) ? quote(e) : formatValue(e, 'str')));
    return [key, words.join(', ')].filter(Boolean).join(' ');
  }
  return `${key} ${formatValue(v, kind)}`;
}

/** Input that has no form in the target format (several pages as Mermaid): the caller's mistake, not a bug. */
export class UnsupportedConversionError extends Error {}

export const writeDocument = (data: unknown, families: Record<string, Family>): string => writeLines(data, families).toString();

export function writeLines(data: unknown, families: Record<string, Family>, inherited?: Inherited): Out {
  if (!isObject(data)) throw new UnsupportedConversionError(dslTexts().document.notADiagram);
  const type = data.type;
  const family = includes(DIAGRAM_TYPES, type) ? families[type] : undefined;
  if (!family) throw new UnsupportedConversionError(dslTexts().document.unsupportedType(JSON.stringify(type)));
  const directives: FieldTable = { ...BASE, ...family.directives };
  const format = !inherited && isWritableFormat(data.format) ? data.format : undefined;
  const level = format ?? inherited?.format ?? 1;
  const reserved = new Set([...definitionWords(level), ...Object.keys(directives), ...family.keywords, ...OVERLAY_KEYWORDS, ANIMATE_KEYWORD, 'set', 'direction', 'positions', 'node']);
  const w = new DocWriter(data, reserved, level);
  const headParts: string[] = [String(type)];
  const isNamed = family.named !== undefined && typeof data.id === 'string';
  const isTitled = isNamed && typeof data.title === 'string';
  if (isNamed) headParts.push(isHeadWord(String(data.id)) ? quote(String(data.id)) : formatWord(String(data.id)));
  if (isTitled) headParts.push(quote(String(data.title)));
  const hw = family.headWord;
  const headValue = hw ? data[hw.key] : undefined;
  const headOk = hw !== undefined && includes(hw.values, headValue);
  if (headOk) headParts.push(String(headValue));
  const dirOk = includes(DIRECTIONS, data.direction);
  if (dirOk) headParts.push(String(data.direction));
  if (format !== undefined) headParts.push(FORMAT_KEYWORD, String(format));
  w.line(0, headParts.join(' '));
  const sets: string[] = [];
  for (const [key, kind] of Object.entries(directives)) {
    const v = data[key];
    if (v === undefined || (headOk && key === hw?.key) || (isTitled && key === 'title')) continue;
    if (fits(v, kind)) w.line(0, directiveLine(key, v, kind));
    else sets.push(key);
  }
  if (data.direction !== undefined && !dirOk) sets.push('direction');
  const definitions = writableDefinitions(data, level);
  const blocks = level >= FORMAT_DATA ? sceneBlocks(data, level) : {};
  const known = new Set(['type', 'direction', ...(isNamed ? ['id'] : []), ...(format !== undefined ? [FORMAT_KEYWORD] : []), ...Object.keys(definitions), ...Object.keys(directives), ...family.bodyKeys, ...(level >= FORMAT_DATA ? (family.dataKeys?.(data) ?? []) : []), ...overlayKeys(data, level), ...animateKeys(data, level), ...Object.keys(blocks)]);
  for (const key of Object.keys(data)) if (!known.has(key) && data[key] !== undefined) sets.push(key);
  for (const key of family.optionalLists ?? []) {
    const v = data[key];
    if (Array.isArray(v) && v.length === 0) sets.push(key);
  }
  if (family.positions && data.positions !== undefined && !isObject(data.positions)) sets.push('positions');
  for (const key of sets) w.line(0, `set ${formatWord(key)}: ${formatAny(data[key])}`);
  writeDefinitions(w, definitions);
  w.blank();
  family.write(w);
  writeOverlay(w);
  writeAnimate(w);
  writeSceneBlocks(w, blocks);
  if (family.positions) w.leftoverPositions();
  return w;
}
