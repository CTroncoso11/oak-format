import type { Family } from '../../dsl/document.js';
import { chart } from '../../dsl/families/chart.js';
import { gantt } from '../../dsl/families/gantt.js';
import { architecture, flow, state } from '../../dsl/families/graph.js';
import { sankey } from '../../dsl/families/sankey.js';
import { sequence } from '../../dsl/families/sequence.js';
import { gitgraph } from '../../dsl/families/simple.js';
import { classDiagram, er } from '../../dsl/families/structured.js';
import { topic } from '../../dsl/families/topic.js';
import { mindmap, wireframe } from '../../dsl/families/trees.js';
import type { FieldKind, FieldTable } from '../../dsl/values.js';
import { DIAGRAM_TYPES, DIRECTIONS, FLOW_KINDS, STATE_KINDS, includes } from '../../dsl/vocab.js';
import { DRAW_LANGS } from '../../model/kinds.js';
import { ownOf } from './own.js';

export type DiagramType = (typeof DIAGRAM_TYPES)[number];

const FAMILIES: Record<DiagramType, Family> = { flow, architecture, gantt, sequence, er, class: classDiagram, state, mindmap, gitgraph, chart, wireframe, sankey, topic };

export const familyOf = (type: string): Family | undefined => (includes(DIAGRAM_TYPES, type) ? FAMILIES[type] : undefined);

/** The lines about the whole diagram that every type has. `families.test.ts` checks them against the reader, which keeps its table for itself. */
const COMMON_DIRECTIVES: FieldTable = {
  title: 'str',
  lead: 'str',
  kicker: 'str',
  legend: 'bool',
  direction: { enum: DIRECTIONS },
  lang: { enum: DRAW_LANGS },
  iconColor: { enum: ['theme', 'brand'] },
  aspect: 'num',
};

const TABLES = new Map<string, FieldTable>();

export function directivesOf(type: string): FieldTable {
  const known = TABLES.get(type);
  if (known) return known;
  const table = { ...COMMON_DIRECTIVES, ...familyOf(type)?.directives };
  TABLES.set(type, table);
  return table;
}

export const directiveKind = (type: string, word: string): FieldKind | undefined => ownOf(directivesOf(type), word);

/** The types whose first line says where the drawing goes. */
export const hasDirection = (type: string): boolean => familyOf(type)?.positions === true || type === 'sankey';

/** The types that join two things with an arrow. */
export const hasArrows = (type: string): boolean => hasDirection(type) || type === 'sequence';

/** The words that say what a box is, before its id. */
export function boxWords(type: string): readonly string[] {
  if (type === 'flow') return ['node', ...FLOW_KINDS];
  return type === 'state' ? STATE_KINDS : ['node'];
}
