import { boxKeys, endsKey } from '../model/data/endpoint-names.js';
import type { ActionTarget } from '../model/scene/data.js';
import type { TimedAction } from './schedule.js';
import type { ScenePiece } from './types.js';

export interface FoundPiece {
  piece: ScenePiece;
  /** A connection that goes from the second end to the first one. */
  reversed: boolean;
}

export interface PieceFinder {
  edge: (from: string, to: string) => FoundPiece | undefined;
  /** All the messages of a sequence that `edge` can give for these two, in the order of the file; of other connections, only that one. */
  edges: (from: string, to: string) => readonly FoundPiece[];
  of: (target: ActionTarget) => ScenePiece | undefined;
  /** By its number in the scene. */
  at: (index: number) => ScenePiece | undefined;
}

const isMessage = ({ path }: ScenePiece): boolean => path?.[0] === 'steps';

/** Which piece an action names, by the rule of `pieceIndex` (a test compares both): the pieces already come in the order in which they are looked for. */
export function pieceFinder(pieces: readonly ScenePiece[]): PieceFinder {
  const byId = new Map<string, ScenePiece>();
  const byEnds = new Map<string, ScenePiece[]>();
  const byBoxes = new Map<string, ScenePiece>();
  const isRow = (id: string): boolean => byId.get(id)?.path?.includes('endpoints') === true;
  for (const piece of pieces) {
    const { ref, from, to } = piece;
    if (ref.in !== 'edge') {
      if (!byId.has(ref.id)) byId.set(ref.id, piece);
    } else if (from !== undefined && to !== undefined) {
      const same = byEnds.get(endsKey(from, to));
      if (same) same.push(piece);
      else byEnds.set(endsKey(from, to), [piece]);
      for (const boxes of boxKeys(from, to, isRow)) if (!byBoxes.has(boxes)) byBoxes.set(boxes, piece);
    }
  }
  const edges = (from: string, to: string): FoundPiece[] => {
    const linesOf = (ends: string): readonly ScenePiece[] | undefined => {
      const joined = byBoxes.get(ends);
      return byEnds.get(ends) ?? (joined && [joined]);
    };
    const direct = linesOf(endsKey(from, to));
    const found = direct ?? linesOf(endsKey(to, from)) ?? [];
    return (found.every(isMessage) ? found : found.slice(0, 1)).map((piece) => ({ piece, reversed: direct === undefined }));
  };
  const edge = (from: string, to: string): FoundPiece | undefined => edges(from, to)[0];
  const byIndex = new Map(pieces.map((piece) => [piece.index, piece]));
  return { edge, edges, at: (index) => byIndex.get(index), of: (target) => (typeof target === 'string' ? byId.get(target) : edge(target.from, target.to)?.piece) };
}

/**
 * The connection of each leg of every `send`. In a sequence the first one that starts takes the first message between its two ends, and
 * the next one takes the next message, or the first one again when there is no more. Those that start together go in the order of the file.
 */
export function legsOf(actions: readonly TimedAction[], finder: PieceFinder): ReadonlyMap<TimedAction, readonly (FoundPiece | undefined)[]> {
  const sent = new Map<string, number>();
  const legs = new Map<TimedAction, (FoundPiece | undefined)[]>();
  for (const timed of [...actions].sort((a, b) => a.beginMs - b.beginMs)) {
    const { action } = timed;
    if (action.do !== 'send') continue;
    legs.set(
      timed,
      action.path.slice(1).map((to, i) => {
        const from = action.path[i] ?? to;
        const key = JSON.stringify([from, to]);
        const many = finder.edges(from, to);
        const before = sent.get(key) ?? 0;
        sent.set(key, before + 1);
        return many[before % many.length];
      }),
    );
  }
  return legs;
}
