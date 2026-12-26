import type { EdgeLine } from '../model/kinds.js';
import { ownDash } from '../render/dash.js';
import { BORDER_DASH, isWide, wideDash } from '../render/paint.js';
import { dashArray } from '../render/shape-geometry.js';
import { pointsBetween } from './join.js';
import type { Move, Moves } from './moves.js';
import type { ScenePiece, SceneValue } from './types.js';
import { THICK_DASH, isNamedWidth, widthOf } from './usual-look.js';

/* The dashes of a border or of a line, as the drawing has them: its own numbers, else its kind of line by name or the pattern of its class, and longer ones on a wide line. */

const isLineName = (value: unknown): value is EdgeLine => value === 'solid' || value === 'dashed' || value === 'dotted';

function pattern(piece: ScenePiece, dash: SceneValue | undefined, line: SceneValue | undefined, weight: SceneValue | undefined): string {
  const { role, flat, rest, look } = piece;
  const isConnection = role === 'edge' || role === 'relation';
  // The drawing measures the dashes of a border that has no width of its own with the usual one of its role.
  const isMeasured = isConnection || look.weight !== undefined || weight !== rest.weight;
  const width = typeof weight === 'number' && isMeasured ? weight : widthOf(role, 'normal');
  const declared = (array: string, cap: 'round' | 'butt'): string => `stroke-dasharray:${array};stroke-linecap:${cap}`;
  if (Array.isArray(dash) && dash.length > 0) {
    const { array, cap } = ownDash(dash, width);
    return declared(array, cap);
  }
  const usualCap = flat && !(role === 'node' && isLineName(line)) ? 'butt' : 'round';
  if (line === undefined || line === 'solid') return declared('none', usualCap);
  const name = line === 'dotted' ? line : 'dashed';
  if (isWide(width) && !isNamedWidth(piece, width)) return declared(wideDash(name, width), 'round');
  if (!isLineName(line)) return declared(String(line), usualCap);
  const isFree = role === 'shape' || role === 'arrow';
  const array = isFree ? dashArray(name) : isWide(width) && isConnection ? THICK_DASH[name] : BORDER_DASH[name];
  return declared(array, name === 'dotted' ? 'round' : usualCap);
}

/** The dashes in time, or undefined when nothing changes them; `value` is a whole declaration. */
export function dashMove(piece: ScenePiece, moves: Moves): Move | undefined {
  const { rest } = piece;
  const isPlain = rest.line === 'solid' && !(Array.isArray(rest.dash) && rest.dash.length > 0);
  // A solid line stays solid whatever its width is.
  if (!moves.has('dash') && !moves.has('line') && (isPlain || !moves.has('weight'))) return undefined;
  return pointsBetween([moves.get('dash'), moves.get('line'), moves.get('weight')], [rest.dash, rest.line, rest.weight], ([dash, line, weight]) => pattern(piece, dash, line, weight));
}
