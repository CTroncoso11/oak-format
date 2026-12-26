import { compact } from '@engine/model/data/body/read';
import type { BodyNode, BodyToken } from '@engine/model/data/body/types';
import { make, paged } from './dom.ts';
import type { BodyTexts } from './texts.ts';

const MASK = '•••';
const LINES = 300;
const ROWS = 100;
const CHILDREN = 100;
/** The characters of one line that are drawn: a body in one line of 64 KB must not make thousands of pieces. */
const LINE_CHARS = 2000;
/** The levels that are open at the start. */
const OPEN_DEPTH = 2;

export interface Look {
  texts: BodyTexts;
  /** The person asked to see what is private. */
  isBare: boolean;
}

function mask({ texts }: Look): HTMLElement {
  const made = make('span', 'mask', MASK);
  made.title = texts.hidden;
  made.setAttribute('role', 'img');
  made.setAttribute('aria-label', texts.hidden);
  return made;
}

function lineOf(tokens: readonly BodyToken[], look: Look): Node[] {
  const pieces: Node[] = [];
  let room = LINE_CHARS;
  for (const { text, kind, private: isPrivate } of tokens) {
    if (room <= 0) return [...pieces, new Text(' …')];
    if (isPrivate && !look.isBare) pieces.push(mask(look));
    else pieces.push(kind === 'plain' || kind === 'punct' ? new Text(text.slice(0, room)) : make('span', kind, text.slice(0, room)));
    room -= text.length;
  }
  return pieces;
}

export function textView(lines: readonly (readonly BodyToken[])[], look: Look): HTMLElement {
  const place = make('div', 'lines');
  const build = (tokens: readonly BodyToken[]): Node => make('code', '', ...lineOf(tokens, look));
  paged(place, lines, LINES, build, look.texts.more);
  return place;
}

/** What goes to the clipboard is what is seen. */
export const textSeen = (lines: readonly (readonly BodyToken[])[], isBare: boolean): string =>
  lines.map((line) => line.map(({ text, private: isPrivate }) => (isPrivate && !isBare ? MASK : text)).join('')).join('\n');

export const hasPrivate = (lines: readonly (readonly BodyToken[])[]): boolean => lines.some((line) => line.some((token) => token.private === true));

const uncovered = (node: BodyNode): BodyNode => ({ ...node, private: false, ...(node.children ? { children: node.children.map(uncovered) } : {}) });

const valueOf = (node: BodyNode): string => (node.kind === 'null' ? 'null' : (node.value ?? ''));

const KINDS = { text: 'string', number: 'number', bool: 'word', null: 'word' } as const;

function leafOf(node: BodyNode, look: Look): HTMLElement {
  if (node.private && !look.isBare) return mask(look);
  return make('span', node.kind === 'object' || node.kind === 'list' ? 'count' : KINDS[node.kind], valueOf(node).slice(0, LINE_CHARS));
}

function nodeView(node: BodyNode, name: string, depth: number, look: Look): HTMLElement {
  const key = make('span', 'key', name);
  const children = node.children ?? [];
  const isCovered = node.private && !look.isBare;
  if (children.length === 0 || isCovered) return make('li', 'leaf', key, ' ', children.length === 0 && node.children && !isCovered ? make('span', 'count', node.kind === 'list' ? '[]' : '{}') : leafOf(node, look));
  const { texts } = look;
  const count = make('span', 'count', node.kind === 'list' ? texts.items(children.length) : texts.fields(children.length));
  const branch = make('details', '', make('summary', '', key, ' ', count));
  // What is inside is only made when it is opened.
  const fill = (): void => {
    if (!branch.open || branch.childElementCount > 1) return;
    const list = make('ul');
    branch.append(list);
    paged(list, children, CHILDREN, (child, i) => nodeView(child, child.key ?? String(i), depth + 1, look), texts.more, branch);
  };
  branch.open = depth < OPEN_DEPTH;
  branch.addEventListener('toggle', fill);
  fill();
  return make('li', '', branch);
}

export const treeView = (tree: BodyNode, look: Look): HTMLElement => make('ul', 'tree', nodeView(tree, look.texts.root, 0, look));

export function tableView(columns: readonly string[], tree: BodyNode, look: Look): HTMLElement {
  const cellOf = (row: BodyNode, column: string): HTMLElement => {
    const cell = row.children?.find(({ key }) => key === column);
    if (!cell) return make('td');
    if (cell.private && !look.isBare) return make('td', '', mask(look));
    const text = cell.children ? compact(look.isBare ? uncovered(cell) : cell) : valueOf(cell);
    return make('td', cell.kind === 'number' ? 'right' : '', text.slice(0, LINE_CHARS));
  };
  const heads = columns.map((column) => {
    const head = make('th', '', column);
    head.scope = 'col';
    return head;
  });
  const rows = make('tbody');
  const place = make('div', 'table', make('table', '', make('thead', '', make('tr', '', ...heads)), rows));
  paged(rows, tree.children ?? [], ROWS, (row) => make('tr', '', ...columns.map((column) => cellOf(row, column))), look.texts.more, place);
  return place;
}

