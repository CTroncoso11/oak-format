import { ANIMATE_KEYWORD } from '../../dsl/animate.js';
import { isArrowTok } from '../../dsl/context.js';
import { isEndpointLine } from '../../dsl/endpoint.js';
import { buildTree, formatOfHead, isFence, type SourceLine } from '../../dsl/lexer.js';
import { FOUR_WORDS, PACKAGE_WORDS } from '../../dsl/four.js';
import { DATA_WORDS, DEFINITION_WORDS, isDefinitionLine, isSharedLine } from '../../dsl/look.js';
import { OVERLAY_KEYWORDS } from '../../dsl/overlay.js';
import { PORT_WORD } from '../../dsl/parts.js';
import { isPagesHead } from '../../dsl/pages.js';
import { DATA_WORD } from '../../dsl/query.js';
import { BLOCK_KINDS, PARTICIPANT_KINDS, includes } from '../../dsl/vocab.js';
import { FORMAT_DATA, FORMAT_STYLES } from '../../model/look/rules.js';
import { directiveKind, familyOf, hasArrows } from './families.js';
import { ownOf } from './own.js';

/* What each line of a text is, told by its first words and by the line that holds it. The reader of each family knows it too, but it only gives the data. */

export type LineKind =
  | (typeof DEFINITION_WORDS)[number]
  | (typeof DATA_WORDS)[number]
  | (typeof FOUR_WORDS)[number]
  | (typeof PACKAGE_WORDS)[number]
  | (typeof OVERLAY_KEYWORDS)[number]
  | 'pages' | 'page' | 'head' | 'directive' | 'set' | 'positions' | 'placement'
  | 'animate' | 'step' | 'action' | 'point' | 'field' | 'columns' | 'row' | 'case' | 'call' | 'reply'
  | 'edge' | 'box' | 'zone' | 'endpoint' | 'entity' | 'column' | 'class' | 'member'
  | 'participant' | 'block' | 'else' | 'end' | 'note' | 'divider'
  | 'section' | 'task' | 'marker' | 'baseline'
  | 'series' | 'points' | 'query' | 'git' | 'idea' | 'screen' | 'control'
  | 'part' | 'port'
  | 'partitions' | 'event' | 'group'
  | 'unknown';

/** The diagram that a line belongs to. */
export interface Env {
  type: string;
  /** 1 without one. */
  format: number;
  /** The place of its page in a file with several. */
  page?: number;
}

export interface Visit {
  line: SourceLine;
  kind: LineKind;
  env: Env;
  holder?: Visit;
}

const wordOf = ({ tokens: [first, next] }: SourceLine): string | undefined => (first?.kind === 'word' && !isArrowTok(next) ? first.value : undefined);

/** What goes under a line that only takes lines of its own. */
const UNDER: Partial<Record<LineKind, (word: string | undefined) => LineKind>> = {
  motion: () => 'point',
  packet: () => 'field',
  dataset: (word) => (word === 'columns' || word === 'row' ? word : 'unknown'),
  scenario: (word) => (word === DATA_WORD ? 'case' : word === 'step' ? 'step' : 'unknown'),
  animate: (word) => (word === 'step' ? 'step' : 'unknown'),
  step: () => 'action',
  on: () => 'action',
  action: () => 'action',
  trace: () => 'call',
  call: () => 'call',
  comment: () => 'reply',
  positions: () => 'placement',
  entity: () => 'column',
  column: () => 'column',
  class: () => 'member',
  member: () => 'member',
  section: () => 'task',
  task: () => 'task',
  idea: () => 'idea',
  screen: () => 'control',
  control: () => 'control',
  template: (word) => (word === PORT_WORD ? 'port' : 'part'),
  transition: () => 'point',
  effect: () => 'action',
  package: (word) => PACKAGE_WORDS.find((known) => known === word) ?? 'unknown',
};

const NAMED: Partial<Record<string, Readonly<Record<string, LineKind>>>> = {
  architecture: { zone: 'zone' },
  flow: { lane: 'zone' },
  er: { entity: 'entity' },
  class: { class: 'class', namespace: 'zone' },
  sequence: { note: 'note', divider: 'divider', else: 'else', end: 'end' },
  gantt: { section: 'section', marker: 'marker', baseline: 'baseline' },
  chart: { series: 'series', points: 'points', data: 'query' },
  wireframe: { screen: 'screen' },
  sankey: { data: 'query' },
  topic: { partitions: 'partitions', event: 'event', group: 'group' },
};
/** What a line is when its first word says nothing. */
const PLAIN: Partial<Record<string, LineKind>> = { architecture: 'box', flow: 'box', state: 'box', sankey: 'box', gantt: 'task', gitgraph: 'git', mindmap: 'idea' };

function bodyKind(line: SourceLine, { type, format }: Env): LineKind {
  const [, second, third] = line.tokens;
  if (hasArrows(type) && (isArrowTok(second) || (type === 'class' && isArrowTok(third)))) return 'edge';
  if (type === 'architecture' && format >= FORMAT_DATA && isEndpointLine(line)) return 'endpoint';
  const word = wordOf(line);
  if (type === 'sequence' && includes(PARTICIPANT_KINDS, word)) return 'participant';
  if (type === 'sequence' && includes(BLOCK_KINDS, word)) return 'block';
  return ownOf(ownOf(NAMED, type), word) ?? ownOf(PLAIN, type) ?? 'unknown';
}

const TOP_WORDS = [...DEFINITION_WORDS, ...DATA_WORDS, ...FOUR_WORDS];

function topKind(line: SourceLine, env: Env): LineKind {
  const word = wordOf(line);
  if (env.type === 'class' && isArrowTok(line.tokens[2])) return 'edge';
  if (isDefinitionLine(line, env.format, env.type)) return TOP_WORDS.find((known) => known === word) ?? 'unknown';
  if (word === 'set') return 'set';
  if (word === 'positions' && familyOf(env.type)?.positions) return 'positions';
  if (word === ANIMATE_KEYWORD) return 'animate';
  if (includes(OVERLAY_KEYWORDS, word)) return word;
  return word !== undefined && directiveKind(env.type, word) !== undefined ? 'directive' : bodyKind(line, env);
}

export const isTop = (holder: Visit | undefined): boolean => holder === undefined || holder.kind === 'page';

/** Whether a line of this kind holds another one, near or far. */
export const isUnder = (holder: Visit | undefined, kind: LineKind): boolean => holder !== undefined && (holder.kind === kind || isUnder(holder.holder, kind));

export function kindOf(line: SourceLine, env: Env, holder: Visit | undefined): LineKind {
  if (holder === undefined || isTop(holder)) return topKind(line, env);
  const under = UNDER[holder.kind];
  return under ? under(wordOf(line)) : bodyKind(line, env);
}

const isFormatWord = ({ value }: { value: string }): boolean => value === 'format';

/** The diagram that starts with these lines. */
export function envOf(head: SourceLine, inherited?: number, page?: number): Env {
  const format = inherited ?? formatOfHead(head.tokens) ?? (head.tokens.some(isFormatWord) ? FORMAT_STYLES : 1);
  return { type: head.tokens[0]?.value ?? '', format, ...(page === undefined ? {} : { page }) };
}

function visitLine(line: SourceLine, env: Env, out: Visit[], holder?: Visit): void {
  const made: Visit = { line, kind: kindOf(line, env, holder), env, ...(holder ? { holder } : {}) };
  out.push(made);
  for (const child of line.children) visitLine(child, env, out, made);
}

function visitDiagram(roots: readonly SourceLine[], out: Visit[], holder?: Visit): void {
  const [head, ...rest] = roots;
  if (!head) return;
  const env = envOf(head, holder?.env.format, holder?.env.page);
  out.push({ line: head, kind: 'head', env, ...(holder ? { holder } : {}) });
  for (const line of [...head.children, ...rest]) visitLine(line, env, out, holder);
}

function visitPages([head, ...rest]: readonly SourceLine[], out: Visit[]): void {
  if (!head) return;
  const env: Env = { type: 'pages', format: formatOfHead(head.tokens) ?? 1 };
  out.push({ line: head, kind: 'pages', env });
  let pages = 0;
  for (const line of [...head.children, ...rest]) {
    if (isSharedLine(line, env.format)) {
      visitLine(line, env, out);
      continue;
    }
    const isPage = wordOf(line) === 'page' && line.tokens.length > 1;
    const page: Visit = { line, kind: isPage ? 'page' : 'unknown', env: { ...env, page: pages } };
    out.push(page);
    if (isPage) {
      visitDiagram(line.children, out, page);
      pages += 1;
    }
  }
}

/** Every line that says something, in the order of the text. Empty for one that nests more than the reader takes. */
export function outlineOf(text: string): Visit[] {
  const out: Visit[] = [];
  try {
    const roots = buildTree(text);
    if (isPagesHead(roots)) visitPages(roots, out);
    else visitDiagram(roots, out);
  } catch {
    return [];
  }
  return out;
}

/** The place of the last line of the block that `line` opens: its closing quotes, or the end of the text. */
export function blockEnd({ no }: SourceLine, lines: readonly string[]): number {
  const close = lines.findIndex((raw, i) => i >= no && isFence(raw));
  return close < 0 ? lines.length - 1 : close;
}
