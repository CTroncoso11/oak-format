import { dslTexts } from '../../i18n/dsl.js';
import { formatText, formatWord, type SourceLine } from '../lexer.js';
import { writeAttrs, type Path } from '../context.js';
import type { DocParser, DocWriter, Family } from '../document.js';
import { list, type FieldTable, type JsonObject } from '../values.js';
import { MINDMAP_LAYOUTS, STATUSES, WIRE_CONTROLS, WIRE_DEVICES, WIRE_VARIANTS } from '../vocab.js';
import { asRecord, declLine, join, readDeclTail } from './shared.js';
import { listOf } from '../../model/read-json.js';

/* ---------- mindmap ---------- */

const MIND_NODE: FieldTable = { label: 'str', tech: 'str', icon: 'str', note: 'str', status: { enum: STATUSES }, w: 'num', h: 'num', children: 'any' };

/** `- ` and `* ` bullets are accepted and dropped. */
function bulletEnd(line: SourceLine): number {
  const first = line.tokens[0];
  return first?.kind === 'word' && (first.value === '-' || first.value === '*') ? 1 : 0;
}

function readMindNode(doc: DocParser, line: SourceLine, from: number, path: Path): JsonObject {
  doc.consume(line);
  const node: JsonObject = {};
  doc.mark(path, line);
  readDeclTail(doc, line, from, node, path, 'label', doc.dress(MIND_NODE, 'piece'), dslTexts().what.node);
  for (const child of line.children) {
    const children = list(node, 'children');
    children.push(readMindNode(doc, child, bulletEnd(child), [...path, 'children', children.length]));
  }
  return node;
}

function writeMindNode(w: DocWriter, n: Record<string, unknown>, depth: number, root: boolean): void {
  const label = typeof n.label === 'string' ? formatText(n.label) : undefined;
  const attrs = writeAttrs(n, w.dress(MIND_NODE, 'piece'), { skip: label ? ['label'] : [], structural: ['children'] });
  w.line(depth, join(root ? 'root' : undefined, label, attrs) || '[]');
  for (const c of listOf(n.children)) writeMindNode(w, asRecord(c), depth + 1, false);
}

export const mindmap: Family = {
  directives: { layout: { enum: MINDMAP_LAYOUTS } },
  bodyKeys: ['root'],
  keywords: ['root'],
  parse(lines, doc) {
    for (const line of lines) {
      const isRoot = line.tokens[0]?.kind === 'word' && line.tokens[0].value === 'root';
      if (doc.data.root !== undefined) {
        doc.consume(line);
        doc.error(line, dslTexts().trees.oneRoot, line.tokens[0]);
        continue;
      }
      doc.data.root = readMindNode(doc, line, isRoot ? 1 : bulletEnd(line), ['root']);
    }
  },
  write(w) {
    if (w.data.root !== undefined) writeMindNode(w, asRecord(w.data.root), 0, true);
  },
};

/* ---------- wireframe ---------- */

const SCREEN: FieldTable = { title: 'str', device: { enum: WIRE_DEVICES }, elements: 'any' };
const ELEMENT: FieldTable = {
  text: 'str',
  items: 'strs',
  icon: 'str',
  variant: { enum: WIRE_VARIANTS },
  width: 'numOrStr',
  height: 'num',
  checked: 'bool',
  value: 'num',
  note: 'str',
  children: 'any',
};

function readElement(doc: DocParser, line: SourceLine, path: Path): JsonObject {
  doc.consume(line);
  const kind = line.tokens[0];
  const el: JsonObject = { kind: kind?.value ?? '' };
  doc.mark(path, line);
  doc.mark([...path, 'kind'], line, kind);
  if (!kind || kind.kind === 'punct') doc.error(line, dslTexts().trees.expectedControl(WIRE_CONTROLS.slice(0, 8).join(', ')), kind);
  readDeclTail(doc, line, 1, el, path, 'text', doc.dress(ELEMENT, 'piece'), dslTexts().what.control(kind?.value ?? ''));
  for (const child of line.children) {
    const children = list(el, 'children');
    children.push(readElement(doc, child, [...path, 'children', children.length]));
  }
  return el;
}

function writeElement(w: DocWriter, el: Record<string, unknown>, depth: number): void {
  const text = typeof el.text === 'string' ? formatText(el.text) : undefined;
  const attrs = writeAttrs(el, w.dress(ELEMENT, 'piece'), { skip: ['kind', ...(text ? ['text'] : [])], structural: ['children'] });
  w.line(depth, join(formatWord(String(el.kind)), text, attrs));
  for (const c of listOf(el.children)) writeElement(w, asRecord(c), depth + 1);
}

export const wireframe: Family = {
  directives: { device: { enum: WIRE_DEVICES } },
  bodyKeys: ['screens'],
  keywords: ['screen'],
  parse(lines, doc) {
    const screens = list(doc.data, 'screens');
    for (const line of lines) {
      doc.consume(line);
      if (!(line.tokens[0]?.kind === 'word' && line.tokens[0].value === 'screen')) {
        doc.error(line, dslTexts().trees.controlOutsideScreen, line.tokens[0]);
        continue;
      }
      const path: Path = ['screens', screens.length];
      const screen: JsonObject = { elements: [] };
      doc.mark(path, line);
      readDeclTail(doc, line, 1, screen, path, 'title', doc.dress(SCREEN, 'zone'), dslTexts().what.screen);
      screens.push(screen);
      const elements = list(screen, 'elements');
      for (const child of line.children) elements.push(readElement(doc, child, [...path, 'elements', elements.length]));
    }
  },
  write(w) {
    for (const raw of listOf(w.data.screens)) {
      const s = asRecord(raw);
      w.line(0, declLine(['screen'], s.title, s, w.dress(SCREEN, 'zone'), { labelKey: 'title', structural: ['elements'] }));
      for (const el of listOf(s.elements)) writeElement(w, asRecord(el), 1);
    }
  },
};
