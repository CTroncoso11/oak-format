import type { LookIssue } from '../../model/look/issues.js';
import type { JsonObject } from '../../model/model.js';
import { simulateGit, type GitHistory, type GitProblem } from '../../render/gitgraph-sim.js';
import type { GitAction } from '../../specs/gitgraph.js';
import { nameIn, piecesIn, type Path, type Piece } from './pieces.js';

function actionIn({ do: verb, id: written, name: named }: JsonObject): GitAction | undefined {
  const id = nameIn(written);
  const name = nameIn(named);
  switch (verb) {
    case 'commit':
      return { do: verb, id, kind: 'normal' };
    case 'branch':
    case 'checkout':
      return name === undefined ? undefined : { do: verb, name };
    case 'merge':
      return name === undefined ? undefined : { do: verb, name, id };
    case 'cherry-pick':
      return id === undefined ? undefined : { do: verb, id };
    default:
      return undefined;
  }
}

function replay(diagram: JsonObject, pieces: readonly Piece[], report: (problem: GitProblem, at: Piece | undefined) => void): GitHistory {
  const read = pieces.flatMap((piece) => {
    const action = actionIn(piece.element);
    return action ? [{ action, piece }] : [];
  });
  const spec = { mainBranch: nameIn(diagram.mainBranch) ?? 'main', actions: read.map(({ action }) => action) };
  return simulateGit(spec, (problem) => report(problem, problem.action === undefined ? undefined : read[problem.action]?.piece), read.length === pieces.length);
}

export function gitgraphIssues(diagram: JsonObject): LookIssue[] {
  const pieces = piecesIn(diagram, 'actions');
  if (pieces.length === 0) return [];
  const issues: LookIssue[] = [];
  replay(diagram, pieces, ({ field, message }, at) => {
    issues.push({ path: at ? [...at.path, ...(field === undefined ? [] : [field])] : ['actions'], message });
  });
  return issues;
}

/** What the field of an action can name when its turn comes: a branch to go to or to merge, or a commit to copy. */
export function gitNamesAt(diagram: JsonObject, action: number, field: Path[number] | undefined): string[] | undefined {
  const pieces = piecesIn(diagram, 'actions');
  const at = pieces.findIndex(({ path }) => path[1] === action);
  const verb = pieces[at]?.element.do;
  const before = pieces.slice(0, at);
  if (field === 'name' && (verb === 'checkout' || verb === 'merge')) return replay(diagram, before, () => undefined).branches.map(({ name }) => name);
  if (field === 'id' && verb === 'cherry-pick') return before.flatMap(({ element }) => (element.do === 'commit' ? (nameIn(element.id) ?? []) : []));
  return undefined;
}
