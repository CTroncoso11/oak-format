import { sceneTexts } from '../i18n/scene.js';
import { isGraphKind } from '../model/graph-keys.js';
import type { LookIssue } from '../model/look/issues.js';
import { FORMAT_DATA } from '../model/look/rules.js';
import { isObject, type JsonObject } from '../model/model.js';
import { sankeyNodes } from '../model/parts/sankey.js';
import { stepGroups } from '../model/scene/groups.js';
import { targetIssues } from '../model/scene/target-issues.js';
import { pieceIndex } from '../model/scene/targets.js';
import { suggest } from '../suggest.js';
import { valueAt } from './drawable.js';
import { taskIds } from './names/gantt.js';

/* What a step shows and the diagram does not have. The drawing goes on without it. */

const keyOf = (word: string): string | number => (/^\d+$/.test(word) ? Number(word) : word);

/** `steps.0`: the place of a piece without an id. */
const isPlace = (diagram: JsonObject, id: string): boolean => id.includes('.') && isObject(valueAt(diagram, id.split('.').map(keyOf)));

type Check = (path: LookIssue['path'], id: string) => LookIssue[];

const among =
  (known: readonly string[]): Check =>
  (path, id) =>
    known.includes(id) ? [] : [{ path, message: sceneTexts().missingPiece(id, suggest(id, known)) }];

const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

export function stepNameIssues(diagram: JsonObject): LookIssue[] {
  const type = typeof diagram.type === 'string' ? diagram.type : undefined;
  const pieces = isGraphKind(type) || type === 'sequence' ? pieceIndex(diagram, FORMAT_DATA) : undefined;
  const check: Check | undefined = pieces ? (path, id) => targetIssues(path, id, pieces) : type === 'gantt' ? among(taskIds(diagram)) : type === 'sankey' ? among(sankeyNodes(diagram).map(({ id }) => id)) : undefined;
  if (!check) return [];
  return stepGroups(diagram)
    .flatMap(({ kind, steps }) => (kind === 'tap' ? [] : steps))
    .flatMap(({ step, path }) => [
      ...list(step.ids).flatMap((id, i) => (typeof id === 'string' && !isPlace(diagram, id) ? check([...path, 'ids', i], id) : [])),
      ...(pieces ? list(step.edges) : []).flatMap((edge, i) => {
        if (!isObject(edge) || typeof edge.from !== 'string' || typeof edge.to !== 'string') return [];
        const { from, to } = edge;
        return pieces?.piece(from) && pieces.piece(to) ? targetIssues([...path, 'edges', i], { from, to }, pieces) : [];
      }),
    ]);
}
