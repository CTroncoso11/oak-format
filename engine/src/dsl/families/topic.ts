import { topicTexts } from '../../i18n/topic.js';
import { formatWord, isNumberText, quote, type SourceLine } from '../lexer.js';
import { isArrowTok, writeAttrs, type Path } from '../context.js';
import type { DocParser, DocWriter, Family } from '../document.js';
import { formatAny, list, type FieldTable, type JsonObject, type JsonValue } from '../values.js';
import { asRecord, idOf, join, readDeclTail } from './shared.js';
import { listOf } from '../../model/read-json.js';

const PARTITIONS: FieldTable = { key: 'str' };
const EVENT: FieldTable = { partition: 'num', offset: 'num' };
const GROUP: FieldTable = { pace: 'ms', stop: 'ms', back: 'ms', committed: 'any' };
/** The times have their unit in the JSON and not in the language. */
const TIMES = { pace: 'paceMs', stop: 'stopMs', back: 'backMs' } as const;

function readPartitions(doc: DocParser, line: SourceLine): void {
  const texts = topicTexts();
  const [head, amount] = line.tokens;
  if (doc.data.partitions !== undefined) {
    doc.error(line, texts.onePartitions, head);
    return;
  }
  const tail = doc.tail(line, 1, false);
  if (!amount || tail.end !== 2 || amount.kind === 'punct') {
    doc.error(line, texts.partitionsSyntax, head, line.tokens.at(-1));
    return;
  }
  const isNumber = amount.kind === 'word' && isNumberText(amount.value);
  if (!isNumber) doc.error(line, texts.notWhole(amount.value), amount, undefined, ['partitions']);
  doc.data.partitions = isNumber ? Number(amount.value) : amount.value;
  doc.mark(['partitions'], line, amount);
  const given: JsonObject = {};
  doc.applyAttrs(line, tail.attrs, PARTITIONS, given, ['partitions'], texts.what.partitions);
  if (given.key === undefined) return;
  doc.data.keyName = given.key;
  doc.markAs(['keyName'], ['partitions', 'key']);
}

function readEvent(doc: DocParser, line: SourceLine, events: JsonValue[]): void {
  const texts = topicTexts();
  const { tokens } = line;
  const tail = doc.tail(line, 1, false);
  const [first, second] = tokens.slice(1, tail.end);
  const isOne = tail.end === 2;
  if (!first || tail.end > 3 || first.kind === 'punct' || second?.kind === 'punct') {
    doc.error(line, texts.eventSyntax, tokens[0], tokens.at(-1));
    return;
  }
  const path: Path = ['events', events.length];
  const label = isOne ? first : (second ?? first);
  const event: JsonObject = { ...(isOne ? {} : { key: first.value }), label: label.value };
  doc.mark(path, line);
  if (!isOne) doc.mark([...path, 'key'], line, first);
  doc.mark([...path, 'label'], line, label);
  doc.applyAttrs(line, tail.attrs, doc.dress(EVENT, 'piece'), event, path, texts.what.event);
  events.push(event);
}

function readGroup(doc: DocParser, line: SourceLine, groups: JsonValue[]): void {
  const texts = topicTexts();
  const id = idOf(line.tokens[1]);
  if (id === undefined) {
    doc.error(line, texts.groupSyntax, line.tokens[0]);
    return;
  }
  const path: Path = ['groups', groups.length];
  const read: JsonObject = { id };
  doc.mark(path, line);
  doc.mark([...path, 'id'], line, line.tokens[1]);
  readDeclTail(doc, line, 2, read, path, 'title', doc.dress(GROUP, 'piece'), texts.what.group);
  for (const [word, field] of Object.entries(TIMES)) {
    const value = read[word];
    if (value === undefined) continue;
    delete read[word];
    read[field] = value;
    doc.markAs([...path, field], [...path, word]);
  }
  groups.push(read);
}

const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

function writeGroup(w: DocWriter, raw: unknown): void {
  const { id, title, ...rest } = asRecord(raw);
  const fields: Record<string, unknown> = {};
  for (const [word, field] of Object.entries(TIMES)) if (isTime(rest[field])) fields[word] = rest[field];
  for (const [key, value] of Object.entries(rest)) if (!Object.values(TIMES).some((field) => field === key && isTime(value))) fields[key] = value;
  const isText = typeof title === 'string';
  const attrs = writeAttrs({ ...fields, ...(isText ? {} : { title }) }, w.dress(GROUP, 'piece'));
  w.line(0, join('group', formatWord(String(id)), isText ? quote(title) : undefined, attrs));
}

export const topic: Family = {
  directives: {},
  named: () => topicTexts().missingId,
  bodyKeys: ['partitions', 'keyName', 'events', 'groups'],
  keywords: ['partitions', 'event', 'group'],
  parse(lines, doc) {
    const events = list(doc.data, 'events');
    const groups = list(doc.data, 'groups');
    for (const line of lines) {
      const [head, next] = line.tokens;
      if (!head) continue;
      doc.consume(line);
      const texts = topicTexts();
      const word = head.kind === 'word' ? head.value : undefined;
      if (isArrowTok(next)) doc.error(line, texts.noArrows, next);
      else if (word === 'partitions') readPartitions(doc, line);
      else if (word === 'event') readEvent(doc, line, events);
      else if (word === 'group') readGroup(doc, line, groups);
      else doc.error(line, texts.expectedLine(head.value), head);
      const child = line.children[0];
      if (child) doc.error(child, texts.noChildren, child.tokens[0]);
    }
  },
  write(w) {
    const { partitions, keyName } = w.data;
    if (partitions !== undefined || keyName !== undefined) w.line(0, join('partitions', formatAny(partitions ?? 1), writeAttrs({ key: keyName }, PARTITIONS)));
    const events = listOf(w.data.events);
    const groups = listOf(w.data.groups);
    if (events.length > 0) w.blank();
    for (const raw of events) {
      const { key, label, ...rest } = asRecord(raw);
      w.line(0, join('event', key === undefined ? undefined : formatWord(String(key)), quote(String(label)), writeAttrs(rest, w.dress(EVENT, 'piece'))));
    }
    if (groups.length > 0) w.blank();
    for (const raw of groups) writeGroup(w, raw);
  },
};
