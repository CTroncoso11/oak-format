import { modelTexts } from '../../i18n/model.js';
import { COLUMN_KEYS, ER_CARDINALITIES, type Cardinality, type ColumnKey } from '../kinds.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { stripMarks } from '../search.js';

export { stripMarks };

export const DEFAULT_FROM_CARD: Cardinality = 'one';
export const DEFAULT_TO_CARD: Cardinality = 'zero-many';

export type ErEnd = 'from' | 'to';

export interface KeyColumn {
  name: string;
  type?: string;
  key?: ColumnKey;
  nullable?: boolean;
}

export interface KeyEntity {
  id: string;
  columns: readonly KeyColumn[];
}

export interface KeyRelation {
  from: string;
  to: string;
  fromCard?: Cardinality;
  toCard?: Cardinality;
  identifying?: boolean;
  fromColumns?: readonly string[];
  toColumns?: readonly string[];
}

export interface KeyRole {
  parent: ErEnd;
  child: ErEnd;
  unique: boolean;
}

export interface KeyPair {
  parent: string;
  child: string;
}

export interface KeyMatch {
  pairs: KeyPair[];
  missing: string[];
}

const isColumnKey = (value: Json | undefined): value is ColumnKey =>
  typeof value === 'string' && COLUMN_KEYS.some((key) => key === value);

const isCardinality = (value: Json | undefined): value is Cardinality =>
  typeof value === 'string' && ER_CARDINALITIES.some((card) => card === value);

function stringList(value: Json | undefined): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') return undefined;
    out.push(item);
  }
  return out;
}

export function keyColumnOf(column: JsonObject): KeyColumn | undefined {
  if (typeof column.name !== 'string') return undefined;
  const parsed: KeyColumn = { name: column.name };
  if (typeof column.type === 'string') parsed.type = column.type;
  if (isColumnKey(column.key)) parsed.key = column.key;
  if (typeof column.nullable === 'boolean') parsed.nullable = column.nullable;
  return parsed;
}

export function keyColumnsOf(entity: JsonObject | undefined): KeyColumn[] {
  const list = entity && Array.isArray(entity.columns) ? entity.columns : [];
  return list.flatMap((column) => {
    if (!isObject(column)) return [];
    const parsed = keyColumnOf(column);
    return parsed ? [parsed] : [];
  });
}

export function keyEntityOf(entity: JsonObject | undefined): KeyEntity | undefined {
  if (!entity || typeof entity.id !== 'string') return undefined;
  return { id: entity.id, columns: keyColumnsOf(entity) };
}

export function keyRelationOf(relation: JsonObject): KeyRelation {
  const fromColumns = stringList(relation.fromColumns);
  const toColumns = stringList(relation.toColumns);
  return {
    from: typeof relation.from === 'string' ? relation.from : '',
    to: typeof relation.to === 'string' ? relation.to : '',
    ...(isCardinality(relation.fromCard) ? { fromCard: relation.fromCard } : {}),
    ...(isCardinality(relation.toCard) ? { toCard: relation.toCard } : {}),
    ...(typeof relation.identifying === 'boolean' ? { identifying: relation.identifying } : {}),
    ...(fromColumns === undefined ? {} : { fromColumns }),
    ...(toColumns === undefined ? {} : { toColumns }),
  };
}

export function keyEntitiesOf(doc: JsonObject): Map<string, KeyEntity> {
  const entities = new Map<string, KeyEntity>();
  const list = Array.isArray(doc.entities) ? doc.entities : [];
  for (const item of list) {
    if (!isObject(item)) continue;
    const entity = keyEntityOf(item);
    if (entity) entities.set(entity.id, entity);
  }
  return entities;
}

const baseName = (id: string): string => id.slice(id.lastIndexOf('.') + 1);

const isMany = (card: Cardinality): boolean => card === 'many' || card === 'zero-many';

export function normalizeName(text: string): string {
  return stripMarks(text).toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function serialKind(raw: string): 'small' | 'int' | 'big' | undefined {
  const value = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (value === 'serial') return 'int';
  if (value === 'bigserial') return 'big';
  if (value === 'smallserial') return 'small';
  const match = /^(?:(smallint|small|int|integer|bigint|big) )?(identity|autoincrement|auto_increment|auto increment)(?: ?\([^)]*\))?$/.exec(value);
  if (!match) return undefined;
  const base = match[1] ?? '';
  if (base.startsWith('small')) return 'small';
  if (base.startsWith('big')) return 'big';
  return 'int';
}

/** Which end is referenced (parent) and which holds the FK (child); undefined for many-to-many (a join table, no FK columns). */
export function keyRole(rel: Pick<KeyRelation, 'fromCard' | 'toCard'>): KeyRole | undefined {
  const fromCard = rel.fromCard ?? DEFAULT_FROM_CARD;
  const toCard = rel.toCard ?? DEFAULT_TO_CARD;
  const fromMany = isMany(fromCard);
  const toMany = isMany(toCard);
  if (fromMany && toMany) return undefined;
  if (toMany) return { parent: 'from', child: 'to', unique: false };
  if (fromMany) return { parent: 'to', child: 'from', unique: false };
  if (fromCard === 'zero-one' && toCard === 'one') return { parent: 'to', child: 'from', unique: true };
  return { parent: 'from', child: 'to', unique: true };
}

/** The explicit pairs seen from the roles; undefined when unbound, many-to-many, or the two arrays differ in length. */
export function keyPairs(rel: KeyRelation): KeyPair[] | undefined {
  if (rel.fromColumns === undefined || rel.toColumns === undefined) return undefined;
  if (rel.fromColumns.length !== rel.toColumns.length) return undefined;
  const role = keyRole(rel);
  if (role === undefined) return undefined;
  const parentColumns = role.parent === 'from' ? rel.fromColumns : rel.toColumns;
  const childColumns = role.child === 'from' ? rel.fromColumns : rel.toColumns;
  const pairs: KeyPair[] = [];
  for (let i = 0; i < parentColumns.length; i++) {
    const parent = parentColumns[i];
    const child = childColumns[i];
    if (parent !== undefined && child !== undefined) pairs.push({ parent, child });
  }
  return pairs;
}

export function keyEndColumns(role: KeyRole, pairs: readonly KeyPair[]): { fromColumns: string[]; toColumns: string[] } {
  const child = pairs.map((pair) => pair.child);
  const parent = pairs.map((pair) => pair.parent);
  return role.child === 'from' ? { fromColumns: child, toColumns: parent } : { fromColumns: parent, toColumns: child };
}

/** Names of the `pk` columns, in order. */
export function primaryKey(entity: KeyEntity): string[] {
  return entity.columns.filter((col) => col.key === 'pk').map((col) => col.name);
}

/** For each parent pk column, the child column that plays the FK, by the naming rules; `missing` lists pk columns with no match. */
export function matchKey(parent: KeyEntity, child: KeyEntity, opts: { identifying: boolean; taken: ReadonlySet<string> }): KeyMatch {
  const pairs: KeyPair[] = [];
  const missing: string[] = [];
  const selected = new Set<KeyColumn>();
  const taken = (col: KeyColumn): boolean => opts.taken.has(col.name) || selected.has(col);
  const parentName = baseName(parent.id);
  const parentStems = [parentName];
  if (/ies$/i.test(parentName)) parentStems.push(`${parentName.slice(0, -3)}y`);
  if (/s$/i.test(parentName)) parentStems.push(parentName.slice(0, -1));
  if (/es$/i.test(parentName)) parentStems.push(parentName.slice(0, -2));
  const self = parent.id === child.id;
  const childPkCount = primaryKey(child).length;
  for (const pkName of primaryKey(parent)) {
    const pkPattern = normalizeName(pkName);
    const prefixedPatterns = new Set(parentStems.map((stem) => normalizeName(`${stem}_${pkName}`)));
    let best: KeyColumn | undefined;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const col of child.columns) {
      if (taken(col)) continue;
      if (self && col.key === 'pk') continue;
      const value = normalizeName(col.name);
      const prefixed = prefixedPatterns.has(value);
      const same = value === pkPattern;
      if (!prefixed && !same) continue;
      let score: number;
      if (col.key === 'fk') score = prefixed ? 0 : 1;
      else if (prefixed) score = col.key === 'pk' ? 2 : 3;
      else if (col.key === 'pk') {
        if (opts.identifying || childPkCount > 1) score = 4;
        else continue;
      } else score = 5;
      if (score < bestScore) {
        best = col;
        bestScore = score;
      }
    }
    const picked = best ?? child.columns.find((col) => col.key === 'fk' && !taken(col));
    if (picked === undefined) {
      missing.push(pkName);
      continue;
    }
    selected.add(picked);
    pairs.push({ parent: pkName, child: picked.name });
  }
  return { pairs, missing };
}

/** `<parentId>_<pk>`, made unique among `takenNames` (compare case-insensitive) with `_2`, `_3`. */
export function keyColumnName(parentId: string, pkName: string, takenNames: Iterable<string>): string {
  const base = `${baseName(parentId)}_${pkName}`;
  const taken = new Set<string>();
  for (const name of takenNames) taken.add(name.toLowerCase());
  let candidate = base;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${base}_${n}`;
  return candidate;
}

/** The type a FK column takes from its pk: serial / identity / autoincrement types become smallint, integer or bigint; other types pass. */
export function keyColumnType(pkType: string | undefined): string | undefined {
  if (pkType === undefined) return undefined;
  const size = serialKind(pkType);
  if (size === undefined) return pkType;
  return size === 'big' ? 'bigint' : size === 'small' ? 'smallint' : 'integer';
}

/** Text for the reader when a bound relation names an entity or column that does not exist; undefined when it is sound or unbound. */
export function keyProblem(rel: KeyRelation, entities: ReadonlyMap<string, KeyEntity>): string | undefined {
  const { fromColumns, toColumns } = rel;
  if (fromColumns === undefined && toColumns === undefined) return undefined;
  const t = modelTexts().keys;
  const label = t.relation(rel.from, rel.to);
  if (fromColumns === undefined || toColumns === undefined) {
    return t.bothColumns(label);
  }
  if (fromColumns.length === 0 || fromColumns.length !== toColumns.length) {
    return t.sameCount(label);
  }
  if (keyRole(rel) === undefined) return t.noKeyColumns(label);
  const from = entities.get(rel.from);
  const to = entities.get(rel.to);
  if (from === undefined || to === undefined) {
    const missing = [from === undefined ? rel.from : undefined, to === undefined ? rel.to : undefined].filter(
      (id): id is string => id !== undefined,
    );
    return t.noEntity(label, missing.map((id) => `"${id}"`).join(', '));
  }
  const fromNames = new Set(from.columns.map((col) => col.name));
  const missingFrom = fromColumns.filter((name) => !fromNames.has(name));
  if (missingFrom.length > 0) {
    return t.noColumns(label, rel.from, missingFrom.map((name) => `"${name}"`).join(', '));
  }
  const toNames = new Set(to.columns.map((col) => col.name));
  const missingTo = toColumns.filter((name) => !toNames.has(name));
  if (missingTo.length > 0) {
    return t.noColumns(label, rel.to, missingTo.map((name) => `"${name}"`).join(', '));
  }
  if (new Set(fromColumns).size !== fromColumns.length || new Set(toColumns).size !== toColumns.length) {
    return t.repeated(label);
  }
  return undefined;
}
