import type { Ease, ShowWith } from '../model/kinds.js';
import { SHOW_WITHS } from '../model/kinds.js';
import type { TransitionDefinition } from '../model/four/types.js';
import { isLineRole, pointsTaken, roleProblem } from '../model/look/animated.js';
import { SLIDE_PX } from '../model/limits.js';
import type { ActionTarget, CountAction, PlayAction, SetAction, ShowAction } from '../model/scene/data.js';
import type { SceneDefinitions } from '../specs/look.js';
import { changedKeys, movedKeys } from './keys.js';
import { turned } from './easing.js';
import type { PieceFinder } from './find.js';
import { pointsFor, type Change, type Passage, type PassagePoint } from './layers.js';
import { framesFor, setGoals, startState, type PieceState } from './looks.js';
import { HOP_AT } from './timing.js';
import type { TimedAction } from './schedule.js';
import type { SceneStart } from './content/types.js';
import type { SceneOwnDefinitions, ScenePiece, SceneProperty, SceneValue } from './types.js';
import type { Notes } from './notes.js';
import type { Axis } from '../render/geometry.js';

/* What the actions of a round ask of each piece, one property at a time. */

export interface Claims {
  changes: Change[];
  passages: Passage[];
}
export type PieceClaims = Map<SceneProperty, Claims>;

const USUAL: Ease = 'smooth';
/** How big a piece gets when its number jumps. */
const HOP_SCALE = 1.28;

type Entrance = { property: SceneProperty; far: PassagePoint };

/** Where a piece comes from with each transition, and where it goes to; a `fade` only changes the opacity. */
function entranceOf(kind: ShowWith, isShow: boolean, { role }: ScenePiece): Entrance | undefined {
  const at = isShow ? 0 : 1;
  const slide = (property: Axis, way: 1 | -1): Entrance => ({ property, far: { at, shift: (isShow ? -way : way) * SLIDE_PX } });
  const isLine = isLineRole(role);
  if (kind === 'draw') return isLine ? { property: 'drawn', far: { at, value: 0 } } : undefined;
  if (isLine || role === 'zone') return undefined;
  switch (kind) {
    case 'grow':
      return { property: 'scale', far: { at, value: 0 } };
    case 'slide-left':
      return slide('x', -1);
    case 'slide-right':
      return slide('x', 1);
    case 'slide-up':
      return slide('y', -1);
    case 'slide-down':
      return slide('y', 1);
    default:
      return undefined;
  }
}

/** Each stretch of a transition keeps its curve, seen from its other end. */
function backwards(points: readonly PassagePoint[], ease: Ease): PassagePoint[] {
  const back = [...points].reverse();
  return back.map((point, i) => ({ ...point, at: 1 - point.at, ease: turned(back[i - 1]?.ease ?? ease) }));
}

/** The actions in the order in which they start; those that start together, in the one of the file. */
const inTime = (actions: readonly TimedAction[]): TimedAction[] => [...actions].sort((a, b) => a.beginMs - b.beginMs);

class ClaimReader {
  readonly claims = new Map<ScenePiece, PieceClaims>();
  private readonly states = new Map<ScenePiece, PieceState>();
  private readonly touched = new Set<ScenePiece>();

  constructor(
    private readonly finder: PieceFinder,
    private readonly motions: NonNullable<SceneDefinitions['motions']>,
    private readonly transitions: NonNullable<SceneOwnDefinitions['transitions']>,
    private readonly notes: Notes,
  ) {}

  /** The piece that an action names, with a note when it is not there. */
  private piece(target: ActionTarget, timed: TimedAction, field: readonly (string | number)[]): ScenePiece | undefined {
    const piece = this.finder.of(target);
    if (!piece) this.notes.lost(timed, field, target);
    return piece;
  }

  private stateOf(piece: ScenePiece): PieceState {
    const known = this.states.get(piece) ?? startState(piece);
    this.states.set(piece, known);
    return known;
  }

  private claim(piece: ScenePiece, property: SceneProperty): Claims {
    const own = this.claims.get(piece) ?? new Map<SceneProperty, Claims>();
    this.claims.set(piece, own);
    const claims = own.get(property) ?? { changes: [], passages: [] };
    own.set(property, claims);
    return claims;
  }

  /** What was there before the first action. */
  begin(piece: ScenePiece, property: SceneProperty, value: SceneValue): void {
    this.claim(piece, property).changes.push({ startMs: 0, endMs: 0, value, how: 'sudden', ease: USUAL });
    const state = this.stateOf(piece);
    if (property === 'opacity') state.opacity = value;
    if (property === 'dash') state.isDashed = Array.isArray(value) && value.length > 0;
    if (property === 'shadowOpacity') state.shadow = true;
  }

  /** The first action of a piece says how it starts. */
  private touch(piece: ScenePiece, isShow: boolean): void {
    if (this.touched.has(piece)) return;
    this.touched.add(piece);
    if (!this.claims.has(piece)) this.claims.set(piece, new Map());
    if (isShow) this.claim(piece, 'opacity').changes.push({ startMs: 0, endMs: 0, value: 0, how: 'sudden', ease: USUAL });
  }

  play(action: PlayAction, timed: TimedAction): void {
    const motion = Object.hasOwn(this.motions, action.motion) ? this.motions[action.motion] : undefined;
    if (!motion) this.notes.missingMotion(timed, action.motion);
    const piece = this.piece(action.on, timed, ['on']);
    if (!piece || !motion) return;
    this.touch(piece, false);
    const frames = framesFor(piece, motion.frames, this.stateOf(piece));
    const { beginMs: startMs, overMs } = timed;
    const moved = movedKeys(piece.role).flatMap((property) => {
      const points = pointsFor(frames, property);
      return points.length > 0 ? [{ property, points }] : [];
    });
    const times = this.notes.timesFor(timed, action.times ?? 1, moved.reduce((sum, { property, points }) => sum + points.length * pointsTaken(property), 0));
    for (const { property, points } of moved) this.claim(piece, property).passages.push({ startMs, overMs, times, points, ease: USUAL });
  }

  /** The piece grows a moment when its number gets to the end. */
  hop({ on }: CountAction, { beginMs, overMs }: TimedAction): void {
    const piece = this.finder.of(on);
    if (!piece || piece.rest.scale === undefined) return;
    this.touch(piece, false);
    const points: PassagePoint[] = [{ at: 0, value: 1 }, { at: 0.4, value: HOP_SCALE, ease: 'out' }, { at: 1, value: 1, ease: USUAL }];
    this.claim(piece, 'scale').passages.push({ startMs: beginMs + overMs * HOP_AT, overMs: overMs * (1 - HOP_AT), times: 1, points, ease: USUAL });
  }

  set({ on, look = {}, ease = USUAL }: SetAction, timed: TimedAction): void {
    const piece = this.piece(on, timed, ['on']);
    if (!piece) return;
    this.touch(piece, false);
    const known: readonly string[] = changedKeys(piece.role);
    for (const key of Object.keys(look)) if (!known.includes(key)) this.notes.add(timed, ['look', key], roleProblem(piece.role, key));
    const { beginMs: startMs, overMs } = timed;
    for (const { property, value, sudden } of setGoals(piece, look, this.stateOf(piece)))
      this.claim(piece, property).changes.push({ startMs, endMs: startMs + overMs, value, how: sudden ? 'sudden' : 'gradual', ease });
  }

  /** A transition of the file: its points and, at its end, the look of the piece. To hide it, the same backwards. */
  private pass(piece: ScenePiece, { frames }: TransitionDefinition, isShow: boolean, timed: TimedAction, ease: Ease): void {
    const seen = framesFor(piece, frames, this.stateOf(piece));
    for (const property of movedKeys(piece.role)) {
      const points = pointsFor(seen, property);
      const [first] = points;
      if (!first) continue;
      const way = isShow ? { points: points.map((point) => ({ ...point, ease: point.ease ?? ease })), ease } : { points: backwards(points, ease), ease: turned(first.ease ?? ease) };
      const times = this.notes.timesFor(timed, 1, points.length * pointsTaken(property));
      if (times > 0) this.claim(piece, property).passages.push({ startMs: timed.beginMs, overMs: timed.overMs, times, ...way });
    }
  }

  show({ do: kind, on, with: transition = 'fade', ease = USUAL }: ShowAction, timed: TimedAction): void {
    const isShow = kind === 'show';
    const { beginMs: startMs, overMs } = timed;
    const builtIn = SHOW_WITHS.find((name) => name === transition);
    const own = builtIn === undefined && Object.hasOwn(this.transitions, transition) ? this.transitions[transition] : undefined;
    if (builtIn === undefined && own === undefined) this.notes.missingTransition(timed, transition);
    on.forEach((target, i) => {
      const piece = this.piece(target, timed, ['on', i]);
      if (!piece) return;
      this.touch(piece, isShow);
      if (own) this.pass(piece, own, isShow, timed, ease);
      const entrance = entranceOf(builtIn ?? 'fade', isShow, piece);
      const fades = entrance === undefined || entrance.property === 'x' || entrance.property === 'y';
      const how = fades ? 'gradual' : isShow ? 'sudden' : 'late';
      this.claim(piece, 'opacity').changes.push({ startMs, endMs: startMs + overMs, value: isShow ? this.stateOf(piece).opacity : 0, how, ease });
      if (entrance) this.claim(piece, entrance.property).passages.push({ startMs, overMs, times: 1, points: [{ ...entrance.far, ease }], ease });
    });
  }
}

export function claimsOf(actions: readonly TimedAction[], finder: PieceFinder, { motions = {}, transitions = {} }: SceneOwnDefinitions, notes: Notes, start?: SceneStart): ReadonlyMap<ScenePiece, PieceClaims> {
  const reader = new ClaimReader(finder, motions, transitions, notes);
  for (const { piece: index, property, value } of start?.looks ?? []) {
    const piece = finder.at(index);
    if (piece) reader.begin(piece, property, value);
  }
  for (const timed of inTime(actions)) {
    const { action } = timed;
    if (action.do === 'play') reader.play(action, timed);
    else if (action.do === 'set') reader.set(action, timed);
    else if (action.do === 'show' || action.do === 'hide') reader.show(action, timed);
    else if (action.do === 'count' && action.with === 'jump') reader.hop(action, timed);
  }
  return reader.claims;
}
