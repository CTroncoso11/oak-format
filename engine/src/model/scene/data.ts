import type { Cell, Cells, CountWith, PacketField, PacketOpen, RowChange, TapHint, WritePart, WriteWith } from '../data/types.js';
import type { BurstFigure } from '../four/limits.js';
import type { EdgeLine, EdgeWeightName, Ease, PacketShape, Shadow, ShowWith } from '../kinds.js';

/* What a file says about its movement: animations, packets, own icons and the actions of its steps. Aliases and not interfaces, so they go into a JsonObject. In the document a colour is a palette name, `#rrggbb` or a colour of the file; in the resolved one (`resolveLook`), always `#rrggbb`. */

/** What a point of an animation sets; the properties each kind of piece takes are in `frameKeys` (model/look/animated.ts). */
export type FrameLook = {
  scale?: number;
  /** Only one side, from -4 to 4; they multiply `scale`. */
  scaleX?: number;
  scaleY?: number;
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
  /** Pixels of blur, up to `BLUR_MAX` (`format 4`). */
  blur?: number;
  /** Pixels of light around the piece, in the colour of its border (`format 4`). */
  glow?: number;
};

/** What `set` changes: the same, and what changes at once. */
export type SetLook = FrameLook & { shadow?: Shadow; dash?: number[]; line?: EdgeLine; fillTo?: string };

/** `at` goes from 0 to 100; `ease` is how it arrives to this point, `smooth` when it does not say it. */
export type MotionFrame = FrameLook & { at: number; ease?: Ease };
export type MotionDefinition = { durationMs: number; frames: MotionFrame[]; /** Sparks from the centre of the piece. */ burst?: number; /** One colour for all the sparks (`format 4`). */ burstColor?: string; burstFigure?: BurstFigure; /** Rings that go out from the piece in each round. */ ripple?: number; /** A band of light that crosses the piece once in each round. */ shine?: boolean };

export type PacketDefinition = {
  label?: string;
  icon?: string;
  color?: string;
  size?: number;
  textColor?: string;
  shape?: PacketShape;
  trail?: boolean;
  fields?: PacketField[];
  open?: PacketOpen;
  headers?: boolean;
  body?: string;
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
export type SetAction = Timed & { do: 'set'; on: ActionTarget; /** Only a change of `metrics` can go without it. */ look?: SetLook; /** Values of the meters of a box. */ metrics?: Record<string, number>; ease?: Ease };
export type ShowAction = Timed & { do: 'show' | 'hide'; on: ActionTarget[]; /** One of Oak, or the name of a transition of the file (`format 4`). */ with?: ShowWith | (string & {}); ease?: Ease };
export type CountAction = Timed & { do: 'count'; on: string; from: number; to: number; before?: string; after?: string; with?: CountWith; ease?: Ease };
export type WriteAction = Timed & { do: 'write'; on: string; text: string; part?: WritePart; with?: WriteWith };
/** Without `to` and without `follow` it shows the whole diagram. */
export type CameraAction = Timed & { do: 'camera'; to?: string; follow?: string; zoom?: number; cut?: boolean; ease?: Ease };
export type RowAction = Timed & RowChange;
/** A `null` in `fields` takes the field away. */
export type DataAction = Timed & { do: 'data'; packet: string; title?: string; fields?: Cells };
/** A datum of the scenario has another value from here on. */
export type ValueAction = Timed & { do: 'value'; data: string; to: Cell };
/** Runs an effect of the file on a piece. `expandFour` changes it for its actions, so what draws never sees it. */
export type RunAction = Timed & { do: 'run'; effect: string; on: ActionTarget };
export type Action = RunAction | SendAction | PlayAction | SetAction | ShowAction | CountAction | WriteAction | CameraAction | RowAction | DataAction | ValueAction;

/** What happens when a person touches a piece. */
export type Tap = { on: string; hint?: TapHint; actions: Action[] };
