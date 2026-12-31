import { sankeyTexts } from '../../i18n/sankey.js';
import { formatText, formatWord, isNumberText, type SourceLine } from '../lexer.js';
import { isArrowTok, isPunct, writeAttrs, type Path } from '../context.js';
import type { DocParser, Family } from '../document.js';
import { addsAfter } from '../hints.js';
import { readQuery, writeQuery } from '../query.js';
import { formatAny, list, type FieldTable, type JsonObject, type JsonValue } from '../values.js';
import { asRecord, idOf, join, readDeclTail } from './shared.js';
import { listOf } from '../../model/read-json.js';

const NODE: FieldTable = { title: 'str', color: 'str' };
const LINK: FieldTable = {};
const PREFIX = 'node';
const DATA = 'data';

function readNode(doc: DocParser, line: SourceLine, nodes: JsonValue[]): void {
  const t = line.tokens;
  const from = t[0]?.kind === 'word' && t[0].value === PREFIX && t.length > 1 ? 1 : 0;
  const id = idOf(t[from]);
  if (id === undefined) {
    doc.error(line, sankeyTexts().missingNodeId, t[from]);
    return;
  }
  const path: Path = ['nodes', nodes.length];
  const node: JsonObject = { id };
  doc.mark(path, line);
  doc.mark([...path, 'id'], line, t[from]);
  readDeclTail(doc, line, from + 1, node, path, 'title', doc.dress(NODE, 'piece'), id);
  nodes.push(node);
}

function readLink(doc: DocParser, line: SourceLine, links: JsonValue[]): void {
  const t = line.tokens;
  const [first, arrow, second, colon, amount] = t;
  if (arrow && arrow.value !== '->') {
    doc.error(line, sankeyTexts().onlyArrow(arrow.value), arrow);
    return;
  }
  const from = idOf(first);
  const to = idOf(second);
  const tail = doc.tail(line, 3, false);
  if (from === undefined || to === undefined || !isPunct(colon, ':') || !amount || tail.end !== 5) {
    const lacksColon = t.length === 4 && second !== undefined && colon?.kind === 'word' && isNumberText(colon.value);
    if (lacksColon) doc.error(line, sankeyTexts().linkSyntax, colon, undefined, [], [addsAfter(second, ':', ' :')]);
    else doc.error(line, sankeyTexts().linkSyntax, first, t[t.length - 1]);
    return;
  }
  const path: Path = ['links', links.length];
  const number = amount.kind === 'word' && isNumberText(amount.value);
  if (!number) doc.error(line, sankeyTexts().notANumber(amount.value), amount, undefined, [...path, 'value']);
  const link: JsonObject = { from, to, value: number ? Number(amount.value) : amount.value };
  doc.mark(path, line);
  doc.mark([...path, 'from'], line, first);
  doc.mark([...path, 'to'], line, second);
  doc.mark([...path, 'value'], line, amount);
  doc.applyAttrs(line, tail.attrs, doc.dress(LINK, 'link'), link, path, 'link');
  links.push(link);
}

export const sankey: Family = {
  directives: { unit: 'str' },
  bodyKeys: ['nodes', 'links', 'data'],
  keywords: [PREFIX, DATA],
  parse(lines, doc) {
    const nodes = list(doc.data, 'nodes');
    const links = list(doc.data, 'links');
    for (const line of lines) {
      const head = line.tokens[0];
      if (!head) continue;
      const word = head.kind === 'word' ? head.value : undefined;
      const isLink = isArrowTok(line.tokens[1]);
      if (word === DATA && !isLink) {
        if (doc.data.data !== undefined) {
          doc.consume(line);
          doc.error(line, sankeyTexts().oneData, head);
          continue;
        }
        const query = readQuery(doc, line);
        if (query) doc.data.data = query;
        continue;
      }
      doc.consume(line);
      if (head.kind === 'punct') doc.error(line, sankeyTexts().expectedLine(head.value), head);
      else if (isLink) readLink(doc, line, links);
      else readNode(doc, line, nodes);
      const child = line.children[0];
      if (child) doc.error(child, sankeyTexts().expectedLine(child.tokens[0]?.value ?? ''), child.tokens[0]);
    }
  },
  write(w) {
    for (const raw of listOf(w.data.nodes)) {
      const n = asRecord(raw);
      const id = String(n.id);
      const title = typeof n.title === 'string' ? formatText(n.title) : undefined;
      const attrs = writeAttrs(n, w.dress(NODE, 'piece'), { skip: ['id', ...(title === undefined ? [] : ['title'])] });
      w.line(0, join(w.isReserved(id) ? PREFIX : undefined, formatWord(id), title, attrs));
    }
    for (const raw of listOf(w.data.links)) {
      const l = asRecord(raw);
      const attrs = writeAttrs(l, w.dress(LINK, 'link'), { skip: ['from', 'to', 'value'] });
      w.line(0, join(formatWord(String(l.from)), '->', formatWord(String(l.to)), ':', formatAny(l.value), attrs));
    }
    writeQuery(w, w.data.data);
  },
};
