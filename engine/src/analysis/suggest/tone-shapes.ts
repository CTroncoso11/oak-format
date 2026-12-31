import { isArrowTok } from '../../dsl/context.js';
import { FORMAT_KEYWORD } from '../../dsl/lexer.js';
import { NOTE_SIDES, WIRE_CONTROLS, includes } from '../../dsl/vocab.js';
import { ACTION_KINDS, type ActionKind } from '../../model/kinds.js';
import type { Tone } from '../types.js';
import { boxWords, directiveKind } from './families.js';
import type { LineKind, Visit } from './outline.js';

/** What is between the head of a line and its brackets: a free text, names, values cut at the commas, columns, `key: value` or single words. After a `:`, names are followed by a text. */
export type Rest = 'text' | 'names' | 'cells' | 'columns' | 'pairs' | 'words';

export interface Shape {
  /** The tone of the first words, one by one. */
  head: readonly Tone[];
  rest: Rest;
}

const shape = (rest: Rest, ...head: Tone[]): Shape => ({ head, rest });

const NAMED = shape('text', 'keyword', 'id');
const TITLED = shape('text', 'keyword');
const PLAIN = shape('text', 'id');

const ACTIONS: Record<ActionKind, Shape> = {
  send: shape('names', 'keyword', 'id'),
  play: shape('names', 'keyword', 'id', 'keyword'),
  set: shape('names', 'keyword'),
  show: shape('names', 'keyword'),
  hide: shape('names', 'keyword'),
  count: shape('cells', 'keyword', 'id', 'number', 'arrow', 'number'),
  write: NAMED,
  camera: shape('names', 'keyword'),
  insert: shape('cells', 'keyword', 'id'),
  update: shape('cells', 'keyword', 'id'),
  delete: shape('cells', 'keyword', 'id'),
  select: shape('cells', 'keyword', 'id'),
  data: NAMED,
  value: shape('cells', 'keyword', 'id'),
  run: shape('names', 'keyword', 'id', 'keyword'),
};

const SHAPES: Partial<Record<LineKind, Shape>> = {
  pages: TITLED,
  page: NAMED,
  positions: TITLED,
  placement: shape('words', 'id'),
  set: shape('pairs', 'keyword'),
  color: shape('words', 'keyword', 'id', 'value'),
  style: NAMED,
  motion: shape('words', 'keyword', 'id'),
  point: shape('words', 'keyword', 'number'),
  packet: NAMED,
  field: shape('cells', 'key'),
  icon: NAMED,
  dataset: NAMED,
  columns: shape('columns', 'keyword'),
  row: shape('cells', 'keyword'),
  body: shape('text', 'keyword', 'id', 'value'),
  scenario: NAMED,
  case: shape('pairs', 'keyword'),
  on: shape('names', 'keyword', 'keyword'),
  trace: TITLED,
  call: shape('names'),
  heat: NAMED,
  query: NAMED,
  shape: shape('text', 'keyword', 'id', 'value'),
  comment: NAMED,
  reply: TITLED,
  animate: shape('words', 'keyword'),
  step: shape('names', 'keyword'),
  zone: NAMED,
  endpoint: shape('text', 'keyword', 'id', 'value'),
  entity: NAMED,
  column: PLAIN,
  class: NAMED,
  participant: NAMED,
  block: TITLED,
  else: TITLED,
  end: TITLED,
  divider: TITLED,
  section: TITLED,
  marker: TITLED,
  baseline: NAMED,
  task: PLAIN,
  series: shape('cells', 'keyword', 'id'),
  points: shape('cells', 'keyword'),
  screen: TITLED,
  partitions: shape('cells', 'keyword'),
  group: NAMED,
  package: shape('words', 'keyword', 'id'),
  palette: shape('words', 'keyword', 'id'),
  value: NAMED,
  template: NAMED,
  part: NAMED,
  port: NAMED,
  transition: shape('words', 'keyword', 'id'),
  effect: shape('text', 'keyword', 'id', 'keyword'),
  unknown: shape('names'),
};

type ShapeOf = (visit: Visit) => Shape;
const wordAt = ({ line }: Visit, at: number): string | undefined => (line.tokens[at]?.kind === 'word' ? line.tokens[at]?.value : undefined);

/** `decision pago "Pago"`: with the word of its kind before the id. One that is alone is the kind too. */
function boxShape(visit: Visit): Shape {
  const [first, second, third] = visit.line.tokens;
  const word = wordAt(visit, 0);
  if (word === undefined || !boxWords(visit.env.type).includes(word)) return PLAIN;
  const isPrefix = word === 'node' || word === 'state';
  if (second?.kind === 'word' || (second?.kind === 'str' && (isPrefix || third?.kind === 'str'))) return NAMED;
  return first && !isPrefix ? TITLED : PLAIN;
}

function noteShape(visit: Visit): Shape {
  const side = wordAt(visit, 1);
  if (!includes(NOTE_SIDES, side)) return shape('names', 'keyword');
  return side === 'over' ? shape('names', 'keyword', 'keyword') : shape('names', 'keyword', 'keyword', 'keyword');
}

/** `title "1" --> "*" b`: in a class diagram there can be a number at each end. */
function edgeShape({ line, env }: Visit): Shape {
  const at = isArrowTok(line.tokens[1]) ? 1 : 2;
  const hasCard = env.type === 'class' && line.tokens[at + 1]?.kind === 'str' && line.tokens[at + 2] !== undefined && line.tokens[at + 2]?.kind !== 'punct';
  return shape(env.type === 'sankey' ? 'cells' : 'text', 'id', ...(at === 2 ? (['string'] as const) : []), 'arrow', ...(hasCard ? (['string'] as const) : []), 'id');
}

function directiveShape(visit: Visit): Shape {
  const kind = directiveKind(visit.env.type, wordAt(visit, 0) ?? '');
  return shape(kind === 'str' ? 'text' : kind === 'strs' ? 'cells' : 'words', 'keyword');
}

const SPECIAL: Partial<Record<LineKind, ShapeOf>> = {
  head: (visit) => (visit.env.type === 'topic' && wordAt(visit, 1) !== FORMAT_KEYWORD ? shape('words', 'keyword', 'id') : shape('words', 'keyword')),
  directive: directiveShape,
  action: (visit) => {
    const kind = wordAt(visit, 0);
    if (!includes(ACTION_KINDS, kind)) return shape('names');
    const to = kind === 'camera' ? wordAt(visit, 1) : undefined;
    return to === 'all' || to === 'follow' ? shape('names', 'keyword', 'keyword') : ACTIONS[kind];
  },
  edge: edgeShape,
  box: boxShape,
  member: ({ line }) => (line.tokens.length === 2 && line.tokens[1]?.kind === 'str' ? TITLED : shape('text')),
  note: noteShape,
  git: (visit) => (wordAt(visit, 0) === 'commit' ? TITLED : NAMED),
  idea: (visit) => (wordAt(visit, 0) === 'root' ? TITLED : ['-', '*'].includes(wordAt(visit, 0) ?? '') ? shape('text', 'punct') : shape('text')),
  control: (visit) => (includes(WIRE_CONTROLS, wordAt(visit, 0)) ? TITLED : PLAIN),
  event: ({ line }) => (line.tokens[2] !== undefined && line.tokens[2].kind !== 'punct' ? NAMED : TITLED),
};

export const shapeOf = (visit: Visit): Shape => SPECIAL[visit.kind]?.(visit) ?? SHAPES[visit.kind] ?? shape('names');
