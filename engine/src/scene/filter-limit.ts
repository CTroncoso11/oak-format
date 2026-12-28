import { BLURS_MAX } from '../model/four/limits.js';
import type { Curve } from './curve.js';
import { FILTER_KEYS } from './filters.js';
import type { OwnLoop } from './loops.js';
import type { ScenePiece, SceneProperty, SceneValue } from './types.js';

/* A filter is the most expensive thing that a browser draws, so only some pieces have one at the same time. */

type PieceCurves = ReadonlyMap<ScenePiece, Map<SceneProperty, Curve>>;
type Span = readonly [from: number, to: number];

const isFilter = (property: string): boolean => FILTER_KEYS.some((key) => key === property);
const isSeen = (value: SceneValue): boolean => typeof value === 'number' && value > 0;

function spansOf(curves: ReadonlyMap<SceneProperty, Curve> | undefined, loop: OwnLoop | undefined, totalMs: number): Span[] {
  return FILTER_KEYS.flatMap((key): Span[] => {
    const curve = curves?.get(key);
    if (curve) return curve.flatMap(({ from, to, start, end }): Span[] => (to > from && (isSeen(start) || isSeen(end)) ? [[from, to]] : []));
    return loop?.points.get(key)?.some((point) => 'value' in point && isSeen(point.value)) ? [[0, totalMs]] : [];
  });
}

const isIn = (at: number, spans: readonly Span[]): boolean => spans.some(([from, to]) => at >= from && at < to);

/** The pieces that would blur or glow when `BLURS_MAX` of those before them already do. */
function overFiltered(curves: PieceCurves, loops: ReadonlyMap<ScenePiece, OwnLoop>, pieces: readonly ScenePiece[], totalMs: number): ScenePiece[] {
  const seen: Span[][] = [];
  return pieces.filter((piece) => {
    const own = spansOf(curves.get(piece), loops.get(piece), totalMs);
    if (own.length === 0) return false;
    // The most of them are together when one of them starts.
    const starts = [...own, ...seen.flat()].map(([from]) => from).filter((at) => isIn(at, own));
    if (starts.some((at) => seen.filter((spans) => isIn(at, spans)).length >= BLURS_MAX)) return true;
    seen.push(own);
    return false;
  });
}

/** Takes the blur and the glow away from the pieces that are too many, and gives those pieces. */
export function leaveOverFiltered(curves: PieceCurves, loops: Map<ScenePiece, OwnLoop>, pieces: readonly ScenePiece[], totalMs: number): ScenePiece[] {
  const over = overFiltered(curves, loops, pieces, totalMs);
  for (const piece of over) {
    for (const key of FILTER_KEYS) curves.get(piece)?.delete(key);
    const loop = loops.get(piece);
    if (!loop) continue;
    const points = new Map([...loop.points].filter(([property]) => !isFilter(property)));
    if (points.size === 0) loops.delete(piece);
    else loops.set(piece, { ...loop, points, frames: loop.frames.map(({ blur: _blur, glow: _glow, ...frame }) => frame) });
  }
  return over;
}
