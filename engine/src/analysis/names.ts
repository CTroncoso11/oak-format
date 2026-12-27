import { GRAPH_KEYS, isGraphKind } from '../model/graph-keys.js';
import { anchorIds } from '../model/comments.js';
import type { LookIssue } from '../model/look/issues.js';
import { withoutData } from '../model/look/newer.js';
import { FORMAT_DATA } from '../model/look/rules.js';
import type { Json, JsonObject } from '../model/model.js';
import { sankeyNodes } from '../model/parts/sankey.js';
import { classIssues } from './names/class.js';
import { ganttIssues, taskIds } from './names/gantt.js';
import { gitNamesAt, gitgraphIssues } from './names/gitgraph.js';
import { ENDS_OF, archIssues, erIssues, flowIssues, stateIssues } from './names/graphs.js';
import { overlayIssues, tieNames } from './names/overlay.js';
import { namesOf, piecesIn, wordsIn, type Path } from './names/pieces.js';
import { archIssuesWithRows } from './names/rows.js';
import { sankeyIssues } from './names/sankey.js';
import { participantIds, sequenceIssues } from './names/sequence.js';

const ISSUES: Readonly<Record<string, (diagram: JsonObject) => LookIssue[]>> = {
  architecture: archIssues,
  flow: flowIssues,
  er: erIssues,
  class: classIssues,
  state: stateIssues,
  sequence: sequenceIssues,
  gantt: ganttIssues,
  gitgraph: gitgraphIssues,
  sankey: sankeyIssues,
};

const typeOf = ({ type }: JsonObject): string => (typeof type === 'string' ? type : '');

const hasRows = (format: Json | undefined): boolean => typeof format === 'number' && format >= FORMAT_DATA;

/** What the drawing sees: before `format 3` a box has no rows to go to. */
const asDrawn = (diagram: JsonObject, format: Json | undefined): JsonObject => (hasRows(format) ? diagram : withoutData(diagram));

const checkOf = (type: string, format: Json | undefined): ((diagram: JsonObject) => LookIssue[]) | undefined =>
  type === 'architecture' && hasRows(format) ? archIssuesWithRows : Object.hasOwn(ISSUES, type) ? ISSUES[type] : undefined;

/** Lanes and namespaces with nothing in them are not drawn, so their names stop nothing. */
function isOnlyFrames(diagram: JsonObject): boolean {
  const type = typeOf(diagram);
  if (type !== 'flow' && type !== 'class') return false;
  const { nodes, edges } = GRAPH_KEYS[type];
  const frames = piecesIn(diagram, type === 'flow' ? 'lanes' : 'namespaces');
  return [nodes, edges].every((key) => piecesIn(diagram, key).length === 0) && frames.every(({ element }) => wordsIn(element, nodes).length === 0);
}

/**
 * Every name of a diagram that points to nothing or that is there twice, each in its field and with the message of its drawing,
 * which stops at the first one. A page takes the `format` of its file.
 */
export function referenceIssues(diagram: JsonObject, format: Json | undefined = diagram.format): LookIssue[] {
  try {
    const drawn = asDrawn(diagram, format);
    return [...overlayIssues(drawn), ...(isOnlyFrames(drawn) ? [] : (checkOf(typeOf(diagram), format)?.(drawn) ?? []))];
  } catch (err) {
    // Thousands of levels, one inside the other, do not fit in the stack: the reader tells that the file is too deep.
    if (err instanceof RangeError) return [];
    throw err;
  }
}

const isEnd = (key: Path[number] | undefined): boolean => key === 'from' || key === 'to';

function namesInType(diagram: JsonObject, path: Path): Iterable<string> | undefined {
  const type = typeOf(diagram);
  const [list, at, key] = path;
  if (isGraphKind(type)) {
    const isMember = (type === 'flow' && list === 'lanes' && key === 'nodes') || (type === 'class' && list === 'namespaces' && key === 'classes');
    return isMember || (list === GRAPH_KEYS[type].edges && isEnd(key)) ? ENDS_OF[type](diagram) : undefined;
  }
  switch (type) {
    case 'sequence':
      return list === 'steps' && (isEnd(path.at(-1)) || path.at(-2) === 'over') ? namesOf(participantIds(diagram)) : undefined;
    case 'gantt':
      return list === 'sections' && path[4] === 'after' ? taskIds(diagram) : undefined;
    case 'gitgraph':
      return list === 'actions' && typeof at === 'number' ? gitNamesAt(diagram, at, key) : undefined;
    case 'sankey':
      return list === 'links' && isEnd(key) ? sankeyNodes(diagram).map(({ id }) => id) : undefined;
    default:
      return undefined;
  }
}

/** The names that the field of a path could have; undefined when the field names nothing. A name that is in the list and is wrong is there twice. */
export function knownNames(diagram: JsonObject, path: Path, format: Json | undefined = diagram.format): readonly string[] | undefined {
  const drawn = asDrawn(diagram, format);
  const [list, , key] = path;
  if (list === 'comments') return key === 'on' ? [...anchorIds(drawn)] : undefined;
  if (list === 'shapes') return isEnd(key) ? tieNames(drawn) : undefined;
  const names = namesInType(drawn, path);
  return names && [...names];
}
