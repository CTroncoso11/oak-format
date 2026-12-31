import type { ActionKind, ArrowSpeed, Ease, MotionPreset, Travel } from '../model/kinds.js';
import type { BoxSide } from './keys.js';
import type { DatumTrack } from './content/case-data.js';
import type { SceneContent, SceneData, SceneStart, StartData } from './content/types.js';
import type { AnimatedRole, SetKey } from '../model/look/animated.js';
import type { LookIssue } from '../model/look/names.js';
import type { Json } from '../model/model.js';
import type { BurstFigure } from '../model/four/limits.js';
import type { FrameLook, PacketDefinition } from '../model/scene/data.js';
import type { ActionPath } from '../model/scene/walk.js';
import type { AnimateSpec, MotionBox, MotionGraph, Timeline, TimelineStep } from '../motion/types.js';
import type { PieceLook } from '../specs/dress.js';
import type { Definitions, SceneDefinitions } from '../specs/look.js';

/** How a piece of data stands beside the last time that it was seen. */
export type DataMark = 'new' | 'other' | 'gone';

/*
 * What goes between the parts of a scene.
 *
 *   resolved document --sceneSourceOf--> SceneSource --readScene(svg)--> SceneInput --compileScene--> Scene --applyScene(svg)--> SVG that moves
 *
 * All of it is plain data, so it can go to a worker. Times are in milliseconds from the start of the round, lengths in the
 * units of the drawing, and colours are `#rrggbb` or, for a colour that comes from the theme, `var(--name)`.
 */

export interface ScenePoint {
  x: number;
  y: number;
}

/** Where a piece is in the drawing: the group with this `data-id`, or the connection with this `data-index`. */
export type PieceRef = { in: 'node' | 'zone' | 'shape'; id: string } | { in: 'edge'; index: number };

/** A piece as the resolved document gives it, before it is drawn. */
export interface SourcePiece {
  ref: PieceRef;
  role: AnimatedRole;
  /** The ends of a connection. */
  from?: string;
  to?: string;
  /** The properties of its final look that it has, by their names in the file; the usual look of its kind is not here. */
  look: Readonly<Record<string, Json>>;
  /** Its own animation: a name of `definitions.motions`, never one of Oak's movements. */
  motion?: string;
  /** The packet that always passes through a connection, a name of `definitions.packets`. */
  carry?: string;
  everyMs?: number;
  speed?: ArrowSpeed;
  travel?: Travel;
  /** What its look moves and grows after it is drawn. */
  placed?: Pick<PieceLook, 'scale' | 'shiftX' | 'shiftY'>;
  /** The keys of its element in the diagram, for the messages. */
  path?: readonly (string | number)[];
}

/** The definitions that a scene reads, with the transitions of a format 4 file and the palette of its packages. */
export type SceneOwnDefinitions = SceneDefinitions & Pick<Definitions, 'transitions' | 'palette'>;

/** What a scene needs of a resolved diagram. There is none for a diagram without own animations, packets or actions. */
export interface SceneSource {
  pieces: readonly SourcePiece[];
  animate: AnimateSpec;
  definitions: SceneOwnDefinitions;
  /** The content type of each body, by its name. */
  bodyTypes?: ReadonlyMap<string, string>;
  /** What only `format 3` has: its datasets, its metrics and what is drawn with them. */
  data?: StartData;
}

export type SceneValue = string | number | readonly number[];
/** What is seen of each property that a piece can change. */
export type SceneValues = Partial<Record<SetKey, SceneValue>>;

/** The piece as what is inside the layer of its look sees it. */
export const inLayer = (piece: ScenePiece): ScenePiece => (piece.base ? { ...piece, box: piece.base } : piece);

/** A piece with its place in the drawing. */
export interface ScenePiece extends SourcePiece {
  /** Its number in the scene: it is what the SVG and the CSS say, never its id or a name of the file. */
  index: number;
  /** The box without its turn, where it is seen. */
  box: MotionBox;
  /** Where it was laid out, when its look takes it to another place: what is inside its `oak-dress` is there. */
  base?: MotionBox;
  /** The drawn line of a connection or a free arrow, from its origin to its target. */
  line?: readonly ScenePoint[];
  /** What is seen before anything moves, with the usual look of its kind. */
  rest: SceneValues;
  /** The colour of its light, when its border has none that is seen: a bar has that of its series. */
  light?: string;
  /** The dashes that it has without a `line` of its own end flat. */
  flat?: true;
  /** Its colour fills only the band of its title, as in the tables of er and class: a text colour is for the texts of that band. */
  band?: true;
  /** Its texts are not on its colour, as in a state with others inside: they keep theirs when it changes. */
  fixedInk?: true;
  /** The base line of its lowest text, when it goes near its lower edge or under it. */
  lowText?: number;
  /** The texts that an action of the diagram writes over, as they are drawn. */
  texts?: Readonly<Record<string, string>>;
}

export interface SceneInput {
  /** The drawing as it is without a scene. */
  frame: MotionBox;
  pieces: readonly ScenePiece[];
  animate: AnimateSpec;
  definitions: SceneOwnDefinitions;
  bodyTypes?: ReadonlyMap<string, string>;
  /** Missing when nothing plays: only what moves always is seen. */
  preset?: MotionPreset;
  /** What the presets play in this drawing, whatever its type; without it, the boxes and the connections of `pieces`. */
  graph?: MotionGraph;
  data?: StartData;
  /** What is already there when it starts: a tap goes on from what is seen. */
  start?: SceneStart;
}

/** `jump`: the value changes at once at that instant. */
export type SceneEase = Ease | 'jump';

export interface TrackPoint {
  atMs: number;
  value: SceneValue;
  /** How it arrives to this point; the first point of a track has none. */
  ease?: SceneEase;
}

/** `drawn` goes from 0 to 1 while a line is drawn by `show … [with: draw]`. */
export type SceneProperty = SetKey | BoxSide | 'drawn';

/**
 * What one property of one piece does during the whole round, with the layers of 4.8 already solved. It starts at 0 and ends at the
 * total; two points at the same instant are a change at once. A `shadow` by name is already in the five numbers of its details, a
 * width by name is in pixels, an empty `fillTo` is no gradient, an empty `dash` leaves the dashes to `line`, and a `line` that nobody
 * wrote may be the pattern of its class (`5 3`).
 */
export interface SceneTrack {
  piece: number;
  property: SceneProperty;
  points: readonly TrackPoint[];
}

/** An animation that never stops. It keeps its own `@keyframes`, shared by the pieces that use it. */
export interface SceneLoop {
  motion: string;
  pieces: readonly number[];
  /** Fitted to the round, so the last frame meets the first. */
  periodMs: number;
  frames: readonly (FrameLook & { at: number; ease?: Ease })[];
  /** What an action also touches in these pieces: it goes in their tracks and not here. */
  inTracks: readonly (SetKey | BoxSide)[];
}

/** From this instant of the round the packet is this one. */
export interface PacketChange {
  atMs: number;
  packet: PacketDefinition;
}

/** One line of the card of a packet. A private value never gets here. */
export interface CardLine {
  text: string;
  kind: 'header' | 'brace' | 'field';
  /** What the last `data` did with it. */
  mark?: DataMark;
}
export interface CardLook {
  title: string;
  color?: string;
  lines: readonly CardLine[];
}
/** The data that a packet shows next to it. Its place is counted from the centre of the packet. */
export interface SceneCard extends ScenePoint {
  width: number;
  height: number;
  openMs: number;
  closeMs: number;
  /** Each one until the next one. */
  looks: readonly { atMs: number; look: CardLook }[];
}

/** A datum of a case on a box, as it is at the first instant; what it changes to is in the contents of its slot. */
export interface SceneTag {
  piece: number;
  slot: string;
  box: MotionBox;
  svg: string;
}
/** A datum that goes with a packet. Its place is counted from the centre of the packet. */
export interface TripTag {
  box: MotionBox;
  /** Each one until the next one. */
  looks: readonly { atMs: number; svg: string }[];
}

/** One packet that goes once through its connections. */
export interface SceneTrip {
  packet: PacketDefinition;
  /** What `data` changes while it is on its way. */
  changes?: readonly PacketChange[];
  card?: SceneCard;
  tags?: readonly TripTag[];
  startMs: number;
  durationMs: number;
  ease: Ease;
  /** The whole way, through the boxes in the middle too; `at` is the part of the trip, from 0 to 1, by length. */
  way: readonly (ScenePoint & { at: number })[];
  step: number;
  action: ActionPath;
}

/** The packets that always pass through a connection. */
export interface SceneCargo {
  piece: number;
  packet: PacketDefinition;
  changes?: readonly PacketChange[];
  way: readonly (ScenePoint & { at: number })[];
  travelMs: number;
  everyMs: number;
  travel: Travel;
}

/** Where the drawing goes so that a part of it fills the view: it grows `scale` times from 0,0 and then moves. */
export interface CameraView extends ScenePoint {
  scale: number;
}
export interface CameraPoint {
  atMs: number;
  view: CameraView;
  ease?: SceneEase;
}
export interface SceneCamera {
  /** The part of the drawing that is seen whole. */
  frame: MotionBox;
  points: readonly CameraPoint[];
  /** For who asks for less motion: the same views, one at once after another. */
  cuts: readonly CameraPoint[];
}

/** Sparkles from a piece: sparks, rings and a band of light. */
export interface SceneBurst {
  box: MotionBox;
  startMs: number;
  overMs: number;
  sparks: number;
  /** One colour for all the sparks; missing means the fixed colours. */
  color?: string;
  figure?: BurstFigure;
  /** Rings that go out from the piece in each round. */
  ripple?: number;
  /** A band of light that crosses the piece once in each round. */
  shine?: true;
  /** The piece that throws it, for the rings and the band. */
  piece?: number;
  /** It comes back each `overMs`, as the animation that never stops which has it. */
  always?: true;
}

/** One bar of the timeline. */
export interface SceneActionTime {
  path: ActionPath;
  kind: ActionKind;
  /** When its `delay` starts. */
  startMs: number;
  /** When what is under it starts. */
  endMs: number;
}

export interface SceneStep extends TimelineStep {
  actions: readonly SceneActionTime[];
}

/** A round, ready to draw. It is also a `Timeline`, so what plays today's steps plays it. */
export interface Scene extends Timeline {
  steps: SceneStep[];
  tracks: readonly SceneTrack[];
  loops: readonly SceneLoop[];
  trips: readonly SceneTrip[];
  cargo: readonly SceneCargo[];
  pieces: readonly ScenePiece[];
  camera?: SceneCamera;
  bursts?: readonly SceneBurst[];
  /** What changes inside the pieces: numbers, texts and drawings. */
  contents?: readonly SceneContent[];
  /** The rows and the metrics during the round; `rowsAt` and `metricAt` read them. */
  data?: SceneData;
  /** What each datum of a case is during the round. */
  caseData?: readonly DatumTrack[];
  /** The data that are seen on a box. */
  tags?: readonly SceneTag[];
  /** The frame that holds the drawing and everything that moves out of it. */
  bounds: MotionBox;
  /** What the drawing leaves out, with the path of its field in the diagram. */
  warnings: readonly LookIssue[];
}
