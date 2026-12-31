import { dslTexts } from '../../i18n/dsl.js';
import { arrowHint, nearHint } from '../hints.js';
import { CROW_LEFT, CROW_RIGHT, flatten, formatText, formatWord, quote, type SourceLine } from '../lexer.js';
import { isArrowTok, writeAttrs, type Path } from '../context.js';
import type { DocParser, DocWriter, Family } from '../document.js';
import { list, type FieldTable, type JsonObject } from '../values.js';
import { CARDINALITIES, CLASS_KINDS, CLASS_RELATION_KINDS, COLUMN_KEYS, COMPONENT_PORTS, EDGE_ROUTES, EDGE_SIDES, EDGE_WEIGHTS, ER_KINDS, SHAPE_COLORS, STATUSES } from '../vocab.js';
import { readLinks, writeLinks, type WrittenLink } from './links.js';
import { CARGO_FIELDS, MOTION_FIELDS, PAINT_FIELDS, TEXT_FIELDS, asRecord, declLine, idOf, join, readDeclTail, readLinkTail, writeGrouped } from './shared.js';
import { listOf } from '../../model/read-json.js';

/* ---------- er ---------- */

const ENTITY: FieldTable = { label: 'str', kind: { enum: ER_KINDS }, stereotype: 'str', status: { enum: STATUSES }, w: 'num', h: 'num', ...PAINT_FIELDS, ...TEXT_FIELDS, columns: 'any' };
const ENTITY_4: FieldTable = { ...ENTITY, as: 'str' };
const COLUMN: FieldTable = { type: 'str', key: { enum: COLUMN_KEYS, flag: true }, nullable: 'bool', note: 'str' };
const EDGE_PATH: FieldTable = { via: 'points', exit: { enum: EDGE_SIDES }, enter: { enum: EDGE_SIDES }, labelAt: 'num' };
/** The look of a relation. `[normal]` is its speed, so that word is not a flag of `weight`. */
const RELATION_LOOK: FieldTable = {
  route: { enum: EDGE_ROUTES },
  travel: 'str',
  class: 'idOrIds',
  color: { enum: SHAPE_COLORS },
  weight: { enum: EDGE_WEIGHTS.filter((w) => w !== 'normal'), num: true },
  opacity: 'num',
  headSize: 'num',
  ...CARGO_FIELDS,
};
const ER_RELATION: FieldTable = {
  label: 'str',
  fromCard: { enum: CARDINALITIES },
  toCard: { enum: CARDINALITIES },
  identifying: 'bool',
  fromColumns: 'strs',
  toColumns: 'strs',
  status: { enum: STATUSES },
  ...MOTION_FIELDS,
  ...EDGE_PATH,
  ...RELATION_LOOK,
};

const crowKey = (v: string, table: Record<string, string>): string | undefined => Object.entries(table).find(([, c]) => c === v)?.[0];

function writtenRelation(rel: Record<string, unknown>): WrittenLink {
  const left = typeof rel.fromCard === 'string' ? crowKey(rel.fromCard, CROW_LEFT) : undefined;
  const right = typeof rel.toCard === 'string' ? crowKey(rel.toCard, CROW_RIGHT) : undefined;
  if (left && right && typeof rel.identifying === 'boolean') return { link: rel, arrow: `${left}${rel.identifying ? '--' : '..'}${right}`, skip: ['fromCard', 'toCard', 'identifying'] };
  return { link: rel, arrow: '->' };
}

function readErRelation(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const arrow = t[1]?.value ?? '';
  const relations = list(doc.data, 'relations');
  const path: Path = ['relations', relations.length];
  const from = idOf(t[0]);
  const to = idOf(t[2]);
  const crow = /^(.{2})(--|\.\.)(.{2})$/.exec(arrow);
  const fromCard = crow ? CROW_LEFT[crow[1] ?? ''] : undefined;
  const toCard = crow ? CROW_RIGHT[crow[3] ?? ''] : undefined;
  if ((arrow !== '->' && (!fromCard || !toCard)) || from === undefined || to === undefined) {
    doc.error(line, dslTexts().structured.badErRelation, t[1], undefined, [], [from !== undefined && to !== undefined ? arrowHint(t[1], '->') : undefined]);
    return;
  }
  const rel: JsonObject = { from, to };
  if (fromCard && toCard) {
    rel.fromCard = fromCard;
    rel.toCard = toCard;
    rel.identifying = crow?.[2] === '--';
  }
  doc.mark(path, line);
  doc.mark([...path, 'from'], line, t[0]);
  doc.mark([...path, 'to'], line, t[2]);
  readLinkTail(doc, line, 3, rel, path, doc.dress(ER_RELATION, 'relation'), dslTexts().what.relation);
  relations.push(rel);
}

function readEntity(doc: DocParser, line: SourceLine): void {
  const entities = list(doc.data, 'entities');
  const path: Path = ['entities', entities.length];
  const id = idOf(line.tokens[1]);
  if (id === undefined) {
    doc.error(line, dslTexts().structured.missingEntityId, line.tokens[0]);
    return;
  }
  const entity: JsonObject = { id };
  doc.mark(path, line);
  doc.mark([...path, 'id'], line, line.tokens[1]);
  readDeclTail(doc, line, 2, entity, path, 'label', doc.dress(doc.hasFour ? ENTITY_4 : ENTITY, 'node'), dslTexts().what.entity, true);
  entities.push(entity);
  for (const col of flatten(line.children)) {
    doc.consume(col);
    const columns = list(entity, 'columns');
    const colPath: Path = [...path, 'columns', columns.length];
    const name = idOf(col.tokens[0]);
    if (name === undefined) {
      doc.error(col, dslTexts().structured.expectedColumn, col.tokens[0]);
      continue;
    }
    const column: JsonObject = { name };
    doc.mark(colPath, col);
    doc.mark([...colPath, 'name'], col, col.tokens[0]);
    readDeclTail(doc, col, 1, column, colPath, 'type', COLUMN, dslTexts().what.column);
    columns.push(column);
  }
}

function erStatement(doc: DocParser, line: SourceLine): void {
  doc.consume(line);
  if (line.tokens[0]?.kind === 'word' && line.tokens[0].value === 'entity' && !isArrowTok(line.tokens[1])) {
    readEntity(doc, line);
    return;
  }
  if (isArrowTok(line.tokens[1])) readLinks(doc, line, 'relations', (own) => readErRelation(doc, own));
  else
    doc.error(line, dslTexts().structured.expectedEntity(line.tokens[0]?.value ?? ''), line.tokens[0], undefined, [], [nearHint(line.tokens[0], ['entity'])]);
  for (const child of line.children) erStatement(doc, child);
}

export const er: Family = {
  directives: {},
  bodyKeys: ['entities', 'relations', 'positions'],
  optionalLists: ['relations'],
  positions: true,
  keywords: ['entity'],
  parse(lines, doc) {
    list(doc.data, 'entities');
    for (const line of lines) erStatement(doc, line);
  },
  write(w) {
    for (const raw of listOf(w.data.entities)) {
      const e = asRecord(raw);
      const areNamed = listOf(e.columns).every((column) => typeof asRecord(column).name === 'string');
      w.line(0, declLine(['entity', formatWord(String(e.id))], e.label, e, w.dress(w.hasFour ? ENTITY_4 : ENTITY, 'node'), { labelKey: 'label', skip: ['id'], structural: areNamed ? ['columns'] : [] }, w.pos(e.id)));
      for (const c of areNamed ? listOf(e.columns) : []) {
        const col = asRecord(c);
        const type = typeof col.type === 'string' ? formatText(col.type) : undefined;
        w.line(1, join(formatWord(String(col.name)), type, writeAttrs(col, COLUMN, { skip: ['name', ...(type ? ['type'] : [])] })));
      }
    }
    const rels = listOf(w.data.relations);
    if (rels.length > 0) w.blank();
    writeLinks(w, rels.map((raw) => writtenRelation(asRecord(raw))), w.dress(ER_RELATION, 'relation'));
  },
};

/* ---------- class ---------- */

const CLASS: FieldTable = {
  label: 'str',
  kind: { enum: CLASS_KINDS },
  stereotype: 'str',
  ports: { enum: COMPONENT_PORTS },
  status: { enum: STATUSES },
  w: 'num',
  h: 'num',
  ...PAINT_FIELDS,
  ...TEXT_FIELDS,
  attributes: 'strs',
  methods: 'strs',
};
const CLASS_4: FieldTable = { ...CLASS, as: 'str' };
const CLASS_6: FieldTable = { ...CLASS_4, parts: 'any' };
const NAMESPACE: FieldTable = { title: 'str', classes: 'strs' };
const CLASS_RELATION: FieldTable = { label: 'str', kind: { enum: CLASS_RELATION_KINDS }, fromCard: 'str', toCard: 'str', fromRole: 'str', toRole: 'str', ...MOTION_FIELDS, ...EDGE_PATH, ...RELATION_LOOK };

const REL_ARROWS: Record<string, string | undefined> = {
  '--|>': 'inheritance',
  '..|>': 'implementation',
  '*--': 'composition',
  'o--': 'aggregation',
  '-->': 'association',
  '..>': 'dependency',
  '--': undefined,
};
const REVERSED: Record<string, string> = { '<|--': '--|>', '<|..': '..|>', '--*': '*--', '--o': 'o--', '<--': '-->', '<..': '..>' };
const KIND_ARROW = Object.fromEntries(Object.entries(REL_ARROWS).flatMap(([a, k]) => (k ? [[k, a]] : [])));

function readClassRelation(doc: DocParser, line: SourceLine): void {
  const t = line.tokens;
  const k = isArrowTok(t[1]) ? 1 : 2;
  const written = t[k]?.value ?? '';
  const arrow = REVERSED[written] ?? written;
  const relations = list(doc.data, 'relations');
  const path: Path = ['relations', relations.length];
  const hasToCard = t[k + 1]?.kind === 'str' && (t[k + 2]?.kind === 'word' || t[k + 2]?.kind === 'str');
  let from = idOf(t[0]);
  let to = idOf(t[hasToCard ? k + 2 : k + 1]);
  let fromCard = k === 2 ? t[1]?.value : undefined;
  let toCard = hasToCard ? t[k + 1]?.value : undefined;
  if (!(arrow in REL_ARROWS) || from === undefined || to === undefined) {
    doc.error(line, dslTexts().structured.badClassRelation, t[k], undefined, [], [from !== undefined && to !== undefined ? arrowHint(t[k], '-->') : undefined]);
    return;
  }
  if (written !== arrow) {
    [from, to] = [to, from];
    [fromCard, toCard] = [toCard, fromCard];
  }
  const rel: JsonObject = { from, to };
  const kind = REL_ARROWS[arrow];
  if (kind !== undefined) rel.kind = kind;
  if (fromCard !== undefined) rel.fromCard = fromCard;
  if (toCard !== undefined) rel.toCard = toCard;
  doc.mark(path, line);
  const ends = [t[0], t[hasToCard ? k + 2 : k + 1]];
  if (written !== arrow) ends.reverse();
  doc.mark([...path, 'from'], line, ends[0]);
  doc.mark([...path, 'to'], line, ends[1]);
  readLinkTail(doc, line, hasToCard ? k + 3 : k + 2, rel, path, doc.dress(CLASS_RELATION, 'relation'), dslTexts().what.relation);
  relations.push(rel);
}

/** Members are raw lines (UML text such as `+total(): Money`); `attr "…"` / `method "…"` force the compartment. */
function readMember(line: SourceLine, cls: JsonObject): [string, number] | undefined {
  const t = line.tokens;
  const first = t[0];
  const last = t[t.length - 1];
  if (!first || !last) return undefined;
  const explicit = t.length === 2 && first.kind === 'word' && (first.value === 'attr' || first.value === 'method') && t[1]?.kind === 'str';
  const text = explicit ? (t[1]?.value ?? '') : line.raw.slice(first.start, last.end);
  const field = explicit ? (first.value === 'attr' ? 'attributes' : 'methods') : text.includes('(') ? 'methods' : 'attributes';
  const members = list(cls, field);
  members.push(text);
  return [field, members.length - 1];
}

function readClass(doc: DocParser, line: SourceLine, ns: JsonObject | undefined): void {
  const classes = list(doc.data, 'classes');
  const path: Path = ['classes', classes.length];
  const id = idOf(line.tokens[1]);
  if (id === undefined) {
    doc.error(line, dslTexts().structured.missingClassId, line.tokens[0]);
    return;
  }
  const cls: JsonObject = { id };
  doc.mark(path, line);
  doc.mark([...path, 'id'], line, line.tokens[1]);
  readDeclTail(doc, line, 2, cls, path, 'label', doc.dress(doc.hasSix ? CLASS_6 : doc.hasFour ? CLASS_4 : CLASS, 'node'), dslTexts().what.class, true);
  classes.push(cls);
  if (ns) list(ns, 'classes').push(id);
  for (const member of flatten(line.children)) {
    const at = readMember(member, cls);
    if (at) doc.mark([...path, ...at], member);
  }
}

function classStatement(doc: DocParser, line: SourceLine, ns: JsonObject | undefined): void {
  doc.consume(line);
  const t = line.tokens;
  const w = t[0]?.kind === 'word' ? t[0].value : undefined;
  if (isArrowTok(t[1]) || isArrowTok(t[2])) {
    readLinks(doc, line, 'relations', (own) => readClassRelation(doc, own), true);
    return;
  }
  if (w === 'class') readClass(doc, line, ns);
  else if (w === 'namespace' && !ns) {
    const namespaces = list(doc.data, 'namespaces');
    const path: Path = ['namespaces', namespaces.length];
    const id = idOf(t[1]);
    if (id === undefined) doc.error(line, dslTexts().structured.missingNamespaceId, t[0]);
    const obj: JsonObject = { id: id ?? '', title: '', classes: [] };
    doc.mark(path, line);
    doc.mark([...path, 'id'], line, t[id === undefined ? 0 : 1]);
    readDeclTail(doc, line, 2, obj, path, 'title', doc.dress(NAMESPACE, 'zone'), dslTexts().what.namespace, true);
    namespaces.push(obj);
    for (const child of line.children) classStatement(doc, child, obj);
  } else doc.error(line, dslTexts().structured.expectedClass(t[0]?.value ?? ''), t[0], undefined, [], [nearHint(t[0], ['class', 'namespace'])]);
}

function writtenClassRelation(rel: Record<string, unknown>): WrittenLink {
  const known = typeof rel.kind === 'string' ? KIND_ARROW[rel.kind] : undefined;
  const fromCard = typeof rel.fromCard === 'string' ? rel.fromCard : undefined;
  const toCard = typeof rel.toCard === 'string' ? rel.toCard : undefined;
  const skip = [...(known ? ['kind'] : []), ...(fromCard !== undefined ? ['fromCard'] : []), ...(toCard !== undefined ? ['toCard'] : [])];
  return { link: rel, arrow: known ?? '--', fromCard, toCard, skip };
}

const memberSafe = (s: string): boolean => s !== '' && s === s.trim() && !/[#\n\r\t]/.test(s) && !/^(attr|method)\s/.test(s);

function writeClass(w: DocWriter, c: Record<string, unknown>, depth: number): void {
  w.line(depth, declLine(['class', formatWord(String(c.id))], c.label, c, w.dress(w.hasSix ? CLASS_6 : w.hasFour ? CLASS_4 : CLASS, 'node'), { labelKey: 'label', skip: ['id'], structural: ['attributes', 'methods'] }, w.pos(c.id)));
  const write = (values: unknown, method: boolean): void => {
    for (const m of listOf(values)) {
      const text = typeof m === 'string' ? m : String(m);
      const raw = typeof m === 'string' && memberSafe(m) && text.includes('(') === method;
      w.line(depth + 1, raw ? text : `${method ? 'method' : 'attr'} ${quote(text)}`);
    }
  };
  write(c.attributes, false);
  write(c.methods, true);
}

export const classDiagram: Family = {
  directives: {},
  bodyKeys: ['classes', 'relations', 'namespaces', 'positions'],
  optionalLists: ['relations', 'namespaces'],
  positions: true,
  keywords: ['class', 'namespace'],
  parse(lines, doc) {
    list(doc.data, 'classes');
    for (const line of lines) classStatement(doc, line, undefined);
  },
  write(w) {
    const nsLine = (n: Record<string, unknown>, explicit: boolean): string =>
      declLine(['namespace', formatWord(String(n.id))], n.title, n, w.dress(NAMESPACE, 'zone'), { labelKey: 'title', skip: ['id', ...(explicit ? [] : ['classes'])] }, w.pos(n.id));
    writeGrouped(
      listOf(w.data.classes),
      listOf(w.data.namespaces),
      'classes',
      (c, depth) => writeClass(w, c, depth),
      (n, explicit) => w.line(0, nsLine(n, explicit)),
    );
    const rels = listOf(w.data.relations);
    if (rels.length > 0) w.blank();
    writeLinks(w, rels.map((raw) => writtenClassRelation(asRecord(raw))), w.dress(CLASS_RELATION, 'relation'));
  },
};
