import type { ActionTarget } from '../model/scene/data.js';
import type { ScenePiece } from './types.js';

export interface FoundPiece {
  piece: ScenePiece;
  /** A connection that goes from the second end to the first one. */
  reversed: boolean;
}

export interface PieceFinder {
  edge: (from: string, to: string) => FoundPiece | undefined;
  of: (target: ActionTarget) => ScenePiece | undefined;
}

/** Which piece an action names, by the rule of `pieceIndex` (a test compares both): the pieces already come in the order in which they are looked for. */
export function pieceFinder(pieces: readonly ScenePiece[]): PieceFinder {
  const byId = new Map<string, ScenePiece>();
  const byEnds = new Map<string, ScenePiece>();
  const ends = (from: string, to: string): string => JSON.stringify([from, to]);
  for (const piece of pieces) {
    const { ref, from, to } = piece;
    if (ref.in !== 'edge') {
      if (!byId.has(ref.id)) byId.set(ref.id, piece);
    } else if (from !== undefined && to !== undefined && !byEnds.has(ends(from, to))) byEnds.set(ends(from, to), piece);
  }
  const edge = (from: string, to: string): FoundPiece | undefined => {
    const direct = byEnds.get(ends(from, to));
    if (direct) return { piece: direct, reversed: false };
    const back = byEnds.get(ends(to, from));
    return back && { piece: back, reversed: true };
  };
  return { edge, of: (target) => (typeof target === 'string' ? byId.get(target) : edge(target.from, target.to)?.piece) };
}
