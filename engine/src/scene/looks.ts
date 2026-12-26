import type { EdgeWeight } from '../specs/style.js';
import { setKeys, type FrameKey, type SetKey, type SuddenKey } from '../model/look/animated.js';
import { SHADOW_DETAILS } from '../model/look/table.js';
import type { FrameLook, SetLook } from '../model/scene/data.js';
import { movedKeys, stillOf, type BoxSide } from './keys.js';
import { shadowValues, softOpacity } from './shadows.js';
import type { ScenePiece, SceneValue } from './types.js';
import { widthOf } from './usual-look.js';

/* What an animation or a `set` changes in one piece: only what it takes, with its widths in pixels and its shadows in numbers. */

const isShadow = (key: string): boolean => SHADOW_DETAILS.some((detail) => detail === key);
const isWidthName = (value: SceneValue): value is Exclude<EdgeWeight, number> => value === 'thin' || value === 'normal' || value === 'thick';

/** What the actions that came before left in a piece. */
export interface PieceState {
  opacity: SceneValue;
  /** It says something of its shadow, so a detail of one does not bring the soft one. */
  shadow: boolean;
  isDashed: boolean;
}

export const startState = ({ rest, look }: ScenePiece): PieceState => ({
  opacity: rest.opacity ?? 1,
  shadow: look.shadow !== undefined || SHADOW_DETAILS.some((key) => look[key] !== undefined),
  isDashed: Array.isArray(rest.dash) && rest.dash.length > 0,
});

const inPixels = ({ role }: ScenePiece, key: SetKey | BoxSide, value: SceneValue): SceneValue => (key === 'weight' && isWidthName(value) ? widthOf(role, value) : value);

const takes = ({ rest }: ScenePiece, key: SetKey | BoxSide): boolean => stillOf(rest, key) !== undefined;

export interface Goal {
  property: Exclude<SetKey, 'shadow'> | BoxSide;
  value: SceneValue;
  /** It changes at once when the action starts. */
  sudden: boolean;
}

const SUDDEN: readonly Exclude<SuddenKey, 'shadow'>[] = ['dash', 'line', 'fillTo'];

/** What a `set` leaves in a piece; it writes it in the state too, for what comes later. */
export function setGoals(piece: ScenePiece, look: SetLook, state: PieceState): Goal[] {
  const known = setKeys(piece.role);
  const goals = new Map<Goal['property'], Goal>();
  const add = (property: Goal['property'], value: SceneValue, sudden: boolean): void => {
    if (takes(piece, property)) goals.set(property, { property, value: inPixels(piece, property, value), sudden });
  };
  if (look.shadow !== undefined && known.includes('shadow')) {
    const shadow = shadowValues({ shadow: look.shadow });
    for (const key of SHADOW_DETAILS) add(key, shadow[key], true);
    state.shadow = true;
  }
  for (const key of SUDDEN) {
    const value = look[key];
    if (value !== undefined && known.includes(key)) add(key, value, true);
  }
  for (const key of movedKeys(piece.role)) {
    const value = look[key];
    if (value !== undefined) add(key, value, false);
  }
  if (!state.shadow && SHADOW_DETAILS.some((key) => goals.has(key))) {
    if (!goals.has('shadowOpacity')) add('shadowOpacity', softOpacity(), false);
    state.shadow = true;
  }
  // Its own pattern would hide the new kind of line.
  if (goals.has('line') && !goals.has('dash') && state.isDashed) add('dash', [], true);
  const dash = goals.get('dash')?.value;
  if (Array.isArray(dash)) state.isDashed = dash.length > 0;
  state.opacity = goals.get('opacity')?.value ?? state.opacity;
  return [...goals.values()];
}

/** The points of an animation as this piece plays them. */
export function framesFor<T extends FrameLook>(piece: ScenePiece, frames: readonly T[], { shadow }: Readonly<PieceState>): T[] {
  const keys = movedKeys(piece.role).filter((key) => takes(piece, key));
  const says = (key: FrameKey): boolean => frames.some((frame) => frame[key] !== undefined);
  const bringsShadow = !shadow && keys.includes('shadowOpacity') && !says('shadowOpacity');
  return frames.map((frame) => {
    const own: T = { ...frame };
    for (const key of Object.keys(own)) if (key !== 'at' && key !== 'ease' && !keys.some((known) => known === key)) Reflect.deleteProperty(own, key);
    if (own.weight !== undefined) own.weight = widthOf(piece.role, own.weight);
    if (bringsShadow && Object.keys(own).some(isShadow)) own.shadowOpacity = softOpacity();
    return own;
  });
}
