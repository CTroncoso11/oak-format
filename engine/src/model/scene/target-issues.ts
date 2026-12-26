import { sceneTexts } from '../../i18n/scene.js';
import { suggest } from '../../suggest.js';
import { issueAt, type LookIssue } from '../look/issues.js';
import type { ActionTarget } from './data.js';
import type { PieceIndex } from './targets.js';

/* The pieces and the connections that something names and that the diagram does not have. */

type Path = LookIssue['path'];

export function targetIssues(at: Path, target: ActionTarget, pieces: PieceIndex): LookIssue[] {
  if (pieces.of(target)) return [];
  if (typeof target === 'string') return issueAt(at, sceneTexts().missingPiece(target, suggest(target, pieces.ids)));
  const lost = [target.from, target.to].find((id) => !pieces.piece(id));
  return issueAt(at, lost === undefined ? sceneTexts().missingEdge(target.from, target.to) : sceneTexts().missingPiece(lost, suggest(lost, pieces.ids)));
}

/** Each part of the way: the piece that is not there, or the connection that is not between two that are. */
export const wayIssues = (at: Path, way: readonly string[], pieces: PieceIndex): LookIssue[] =>
  way.flatMap((id, i) => {
    const before = way[i - 1];
    const lost = targetIssues([...at, i], id, pieces);
    return lost.length > 0 || before === undefined || !pieces.piece(before) ? lost : targetIssues([...at, i], { from: before, to: id }, pieces);
  });
