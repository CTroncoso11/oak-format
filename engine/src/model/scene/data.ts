import type { EdgeLine, EdgeWeightName, Ease, PacketShape, Shadow, ShowWith } from '../kinds.js';

/* What a file says about its movement: animations, packets, own icons and the actions of its steps. Aliases and not interfaces, so they go into a JsonObject. In the document a colour is a palette name, `#rrggbb` or a colour of the file; in the resolved one (`resolveLook`), always `#rrggbb`. */

/** What a point of an animation sets; the properties each kind of piece takes are in `frameKeys` (model/look/animated.ts). */
export type FrameLook = {
  scale?: number;
  /** Degrees added to the fixed turn. */
  rotate?: number;
  /** Pixels from its place. */
  x?: number;
  y?: number;
  opacity?: number;
  fill?: string;
  stroke?: string;
  textColor?: string;
  color?: string;
  weight?: number | EdgeWeightName;
  shadowColor?: string;
  shadowX?: number;
  shadowY?: number;
  shadowBlur?: number;
  shadowOpacity?: number;
  radius?: number;
};

/** What `set` changes: the same, and what changes at once. */
export type SetLook = FrameLook & { shadow?: Shadow; dash?: number[]; line?: EdgeLine; fillTo?: string };

/** `at` goes from 0 to 100; `ease` is how it arrives to this point, `smooth` when it does not say it. */
export type MotionFrame = FrameLook & { at: number; ease?: Ease };
export type MotionDefinition = { durationMs: number; frames: MotionFrame[] };

export type PacketDefinition = {
  label?: string;
  icon?: string;
  color?: string;
  size?: number;
  textColor?: string;
  shape?: PacketShape;
  trail?: boolean;
};

/** A connection by its ends. */
export type ActionEdge = { from: string; to: string };
/** A piece by its id, or a connection. */
export type ActionTarget = string | ActionEdge;

/** `then` starts when this action ends. */
type Timed = { overMs?: number; delayMs?: number; then?: Action[] };
export type SendAction = Timed & { do: 'send'; packet: string; path: string[]; count?: number; everyMs?: number; ease?: Ease };
/** `overMs` is one repetition. */
export type PlayAction = Timed & { do: 'play'; motion: string; on: ActionTarget; times?: number };
export type SetAction = Timed & { do: 'set'; on: ActionTarget; look: SetLook; ease?: Ease };
export type ShowAction = Timed & { do: 'show' | 'hide'; on: ActionTarget[]; with?: ShowWith; ease?: Ease };
export type Action = SendAction | PlayAction | SetAction | ShowAction;
