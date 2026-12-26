import { sceneTexts } from '../../i18n/scene.js';
import type { AnimateStep, MotionGraph } from '../../motion/types.js';
import { draftSteps } from '../../scene/draft-steps.js';
import { actionMs, actionsMs, overMsOf, presetIn, sendEveryMs } from '../../scene/timing.js';
import type { Definitions, SceneDefinitions } from '../../specs/look.js';
import { suggest } from '../../suggest.js';
import { isGraphKind } from '../graph-keys.js';
import { iconHolders } from '../icons/holders.js';
import { ownIconKey } from '../icons/own.js';
import { readOwnIcon } from '../icons/own-svg.js';
import { ARROW_MOTIONS, MOTION_PRESETS, type MotionPreset } from '../kinds.js';
import { ACTIONS_MAX, PACKETS_ON_SCREEN_MAX, ROUND_POINTS_MAX, SCENE_MAX_MS, TRIP_POINTS } from '../limits.js';
import { frameKeys, isSeenIn, pointsTaken, roleProblem, type AnimatedRole } from '../look/animated.js';
import { definitionsIn } from '../look/definitions.js';
import { lookElements } from '../look/elements.js';
import { issueAt, paintIssues, type LookIssue } from '../look/issues.js';
import { lookOrigins } from '../look/resolve.js';
import { togetherProblems } from '../look/rules.js';
import { isOwnMotion, takesLook } from '../look/table.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import type { Action, ActionTarget } from './data.js';
import { actionListProblems, actionProblems, countActions, stepKeyProblems } from './rules.js';
import { pieceIndex, type PieceIndex, type PieceTarget } from './targets.js';
import { actionKeys, walkActions, walkJsonActions } from './walk.js';

/* What a diagram says about its movement that does not exist or does not fit: names, pieces, connections and the limits of a round. None of it stops the drawing. */

type Path = LookIssue['path'];
type Missing = (name: string, hint: string) => string;

const missingIn = (at: Path, found: object | undefined, name: string, text: Missing, more: readonly string[] = []): LookIssue[] =>
  found !== undefined && Object.hasOwn(found, name) ? [] : issueAt(at, text(name, suggest(name, [...Object.keys(found ?? {}), ...more])));

const packetIssues = (at: Path, name: Json | undefined, { packets }: SceneDefinitions): LookIssue[] => (typeof name === 'string' ? missingIn(at, packets, name, sceneTexts().missingPacket) : []);

function iconIssues(at: Path, icon: Json | undefined, { icons }: SceneDefinitions): LookIssue[] {
  const name = ownIconKey(icon);
  return name === undefined ? [] : missingIn(at, icons, name, sceneTexts().missingIcon);
}

/** An animation of the file by its name; Oak's own movements always exist. */
const motionIssues = (at: Path, name: Json | undefined, { motions }: SceneDefinitions, more?: readonly string[]): LookIssue[] =>
  isOwnMotion(name) ? missingIn(at, motions, name, sceneTexts().missingMotion, more) : [];

/** An animation can be for boxes and for lines, and each piece takes its own part; it is wrong only when it changes nothing in this one. */
function motionFit(role: AnimatedRole, name: string, { motions = {} }: SceneDefinitions): string | undefined {
  const frames = Object.hasOwn(motions, name) ? (motions[name]?.frames ?? []) : [];
  const [first] = frames.flatMap(({ at: _at, ease: _ease, ...look }) => Object.keys(look));
  return first === undefined || isSeenIn(role, frames) ? undefined : roleProblem(role, first);
}

/** The names that the styles, the animations and the packets written on `owner` use, and its icons that cannot be drawn. */
export function definitionIssues(owner: JsonObject, definitions: Definitions): LookIssue[] {
  const { styles, motions = {}, packets = {}, icons = {} } = definitionsIn(owner);
  return [
    ...Object.entries(styles).flatMap(([selector, { motion, carry }]) => [
      ...motionIssues(['styles', selector, 'motion'], motion, definitions, ARROW_MOTIONS),
      ...packetIssues(['styles', selector, 'carry'], carry, definitions),
    ]),
    ...Object.entries(motions).flatMap(([name, { frames }]) => frames.flatMap((frame, i) => paintIssues(['motions', name, 'frames', i], frame, definitions.colors))),
    ...Object.entries(packets).flatMap(([name, packet]) => [...paintIssues(['packets', name], packet, definitions.colors), ...iconIssues(['packets', name, 'icon'], packet.icon, definitions)]),
    ...Object.entries(icons).flatMap(([name, svg]) => {
      const reading = readOwnIcon(svg);
      return reading.ok ? [] : issueAt(['icons', name], reading.reason);
    }),
  ];
}

function elementIssues(diagram: JsonObject, definitions: Definitions): LookIssue[] {
  return lookElements(diagram).flatMap(({ role, element, path }) => {
    const { motion, carry } = element;
    const takes = (key: string, value: Json | undefined): value is Json => value !== undefined && takesLook(role, key, value);
    const alone = togetherProblems(element);
    // The packet can come from a style, and then `speed` moves it.
    const carried = alone.length === 0 ? undefined : lookOrigins(diagram, element, role, definitions).carry?.value;
    const clashes = carried === undefined ? alone : togetherProblems({ ...element, carry: carried });
    const missing = takes('motion', motion) ? motionIssues([...path, 'motion'], motion, definitions, role === 'node' || role === 'shape' ? ['none'] : ARROW_MOTIONS) : [];
    return [
      ...missing,
      ...(missing.length === 0 && takes('motion', motion) && typeof motion === 'string' ? issueAt([...path, 'motion'], motionFit(role, motion, definitions)) : []),
      ...(takes('carry', carry) ? packetIssues([...path, 'carry'], carry, definitions) : []),
      ...clashes.map((problem) => ({ ...problem, path: [...path, ...problem.path] })),
    ];
  });
}

/** The pieces of any type of diagram with an icon that the file does not have. */
const pieceIconIssues = (diagram: JsonObject, definitions: Definitions): LookIssue[] =>
  iconHolders(diagram).flatMap(({ holder, path }) => iconIssues([...path, 'icon'], holder.icon, definitions));

/* ---------- actions ---------- */

function targetIssues(at: Path, target: ActionTarget, pieces: PieceIndex): LookIssue[] {
  if (pieces.of(target)) return [];
  if (typeof target === 'string') return issueAt(at, sceneTexts().missingPiece(target, suggest(target, pieces.ids)));
  const lost = [target.from, target.to].find((id) => !pieces.piece(id));
  return issueAt(at, lost === undefined ? sceneTexts().missingEdge(target.from, target.to) : sceneTexts().missingPiece(lost, suggest(lost, pieces.ids)));
}

/** Each part of the way: the piece that is not there, or the connection that is not between two that are. */
const wayIssues = (at: Path, way: readonly string[], pieces: PieceIndex): LookIssue[] =>
  way.flatMap((id, i) => {
    const before = way[i - 1];
    const lost = targetIssues([...at, i], id, pieces);
    return lost.length > 0 || before === undefined || !pieces.piece(before) ? lost : targetIssues([...at, i], { from: before, to: id }, pieces);
  });

const isLine = (piece: PieceTarget | undefined): boolean => piece === undefined || piece.role === 'edge' || piece.role === 'relation' || piece.role === 'arrow';

function actionIssues(action: Action, at: Path, kind: string, pieces: PieceIndex, definitions: Definitions): LookIssue[] {
  switch (action.do) {
    case 'send':
      if (!isGraphKind(kind)) return issueAt([...at, 'do'], sceneTexts().noSend(kind));
      return [...packetIssues([...at, 'packet'], action.packet, definitions), ...wayIssues([...at, 'path'], action.path, pieces)];
    case 'play': {
      const role = pieces.of(action.on)?.role;
      return [
        ...motionIssues([...at, 'motion'], action.motion, definitions),
        ...targetIssues([...at, 'on'], action.on, pieces),
        ...(role ? issueAt([...at, 'motion'], motionFit(role, action.motion, definitions)) : []),
      ];
    }
    case 'set': {
      const role = pieces.of(action.on)?.role;
      const keys = Object.keys(action.look);
      return [
        ...targetIssues([...at, 'on'], action.on, pieces),
        ...issueAt([...at, 'look'], keys.length === 0 ? sceneTexts().look : undefined),
        ...(role ? keys.flatMap((key) => issueAt([...at, 'look', key], roleProblem(role, key))) : []),
        ...paintIssues([...at, 'look'], action.look, definitions.colors),
      ];
    }
    default:
      return [
        ...action.on.flatMap((target, i) => targetIssues([...at, 'on', i], target, pieces)),
        ...issueAt([...at, 'with'], action.with === 'draw' && !action.on.some((target) => isLine(pieces.of(target))) ? sceneTexts().drawLines : undefined),
      ];
  }
}

const isAction = (v: unknown): v is Action => actionProblems(v).length === 0;

/* ---------- limits of a round ---------- */

/** A step whose times can be added up; the schema says what is wrong with the others. */
const isTimed = (v: unknown): v is AnimateStep =>
  isObject(v) && (v.ids === undefined || Array.isArray(v.ids)) && (v.edges === undefined || (Array.isArray(v.edges) && v.edges.every(isObject))) && (v.holdMs === undefined || typeof v.holdMs === 'number') && (v.actions === undefined || actionListProblems(v.actions).length === 0);

interface Trip {
  startMs: number;
  endMs: number;
  at: Path;
}

function tripsOf(actions: readonly Action[], atMs: number, path: Path, motions: SceneDefinitions['motions']): Trip[] {
  return actions.flatMap((action, i) => {
    const at = [...path, i];
    const first = atMs + (action.delayMs ?? 0);
    const every = action.do === 'send' ? sendEveryMs(action) : 0;
    const own = action.do === 'send' ? Array.from({ length: action.count ?? 1 }, (_, n) => ({ startMs: first + n * every, endMs: first + n * every + overMsOf(action, motions), at })) : [];
    return [...own, ...tripsOf(action.then ?? [], atMs + actionMs(action, motions), [...at, 'then'], motions)];
  });
}

/** Where the action is whose packet is one too many at the same time. */
function crowdedAt(trips: readonly Trip[]): Path | undefined {
  const ends = trips.map(({ endMs }) => endMs).sort((a, b) => a - b);
  let gone = 0;
  return [...trips]
    .sort((a, b) => a.startMs - b.startMs)
    .find(({ startMs }, i) => {
      while ((ends[gone] ?? Infinity) <= startMs) gone++;
      return i + 1 - gone > PACKETS_ON_SCREEN_MAX;
    })?.at;
}

/** The points of all the repetitions of an action, as the compiler counts them. */
function pointsIn(action: Action, { motions = {} }: SceneDefinitions, pieces: PieceIndex): number {
  if (action.do === 'send') return (action.count ?? 1) * TRIP_POINTS;
  const role = action.do === 'play' ? pieces.of(action.on)?.role : undefined;
  if (action.do !== 'play' || role === undefined || !Object.hasOwn(motions, action.motion)) return 0;
  const keys = frameKeys(role);
  return (action.times ?? 1) * (motions[action.motion]?.frames ?? []).reduce((sum, frame) => sum + keys.reduce((taken, key) => taken + (frame[key] === undefined ? 0 : pointsTaken(key)), 0), 0);
}

/** The first action whose repetitions do not all fit in what a round can hold. */
function repeatIssues(steps: readonly AnimateStep[], definitions: SceneDefinitions, pieces: PieceIndex): LookIssue[] {
  let sum = 0;
  const over = steps
    .flatMap(({ actions }, i) => walkActions(actions).map(({ action, path }) => ({ action, at: ['animate', 'steps', i, ...actionKeys(path)] })))
    .find(({ action }) => (sum += pointsIn(action, definitions, pieces)) > ROUND_POINTS_MAX);
  return over ? issueAt([...over.at, over.action.do === 'send' ? 'count' : 'times'], sceneTexts().tooManyRepeats) : [];
}

/** The boxes and the connections of a diagram without their places: what its steps show does not depend on them. */
function graphIn(diagram: JsonObject): MotionGraph {
  const nodes: MotionGraph['nodes'] = [];
  const edges: MotionGraph['edges'] = [];
  for (const { role, element, path } of lookElements(diagram)) {
    const index = path.at(-1);
    if (role === 'node' && typeof element.id === 'string') nodes.push({ key: element.id, box: { x: 0, y: 0, width: 0, height: 0 } });
    else if ((role === 'edge' || role === 'relation') && typeof index === 'number') edges.push({ index, both: false, ...(typeof element.from === 'string' ? { from: element.from } : {}), ...(typeof element.to === 'string' ? { to: element.to } : {}) });
  }
  return { nodes, edges, width: 0, height: 0 };
}

function edgeIndex(pieces: PieceIndex, from: string, to: string): number | undefined {
  const index = pieces.edge(from, to)?.path.at(-1);
  return typeof index === 'number' ? index : undefined;
}

interface Round {
  preset: MotionPreset;
  durationMs?: number;
  steps: readonly AnimateStep[];
}

function roundIssues({ preset, durationMs, steps }: Round, diagram: JsonObject, definitions: SceneDefinitions, pieces: PieceIndex): LookIssue[] {
  const { motions } = definitions;
  const count = steps.reduce((sum, { actions }) => sum + countActions(actions), 0);
  if (count === 0 || count > ACTIONS_MAX || preset === 'pulse') return [];
  const crowded = steps.flatMap(({ actions = [] }, i) => (actionsMs(actions, motions) === 0 ? [] : [crowdedAt(tripsOf(actions, 0, ['animate', 'steps', i, 'actions'], motions))])).find((path) => path !== undefined);
  const screen = [...(crowded ? issueAt(crowded, sceneTexts().tooManyOnScreen(PACKETS_ON_SCREEN_MAX)) : []), ...repeatIssues(steps, definitions, pieces)];
  const tooLong = sceneTexts().roundTooLong(SCENE_MAX_MS / 1000);
  if (durationMs !== undefined) return [...screen, ...(durationMs > SCENE_MAX_MS ? issueAt(['animate', 'durationMs'], tooLong) : [])];
  let total = 0;
  const over = draftSteps(steps, motions, preset, graphIn(diagram), (from, to) => edgeIndex(pieces, from, to)).findIndex(({ naturalMs }) => (total += naturalMs) > SCENE_MAX_MS);
  // After the steps of the file, `build` shows by itself what none of them names.
  return [...screen, ...(over < 0 ? [] : issueAt(['animate', 'steps', Math.min(over, steps.length - 1)], tooLong))];
}

function animateIssues(diagram: JsonObject, definitions: Definitions): LookIssue[] {
  const { animate, type } = diagram;
  if (!isObject(animate) || !Array.isArray(animate.steps)) return [];
  const { steps } = animate;
  const placed = steps.flatMap((step, i) => (isObject(step) ? walkJsonActions(step).map(({ action, path }) => ({ action, at: ['animate', 'steps', i, ...actionKeys(path)] })) : []));
  const unknown = steps.flatMap((step, i) => (isObject(step) ? stepKeyProblems(step).map(({ path, message }) => ({ path: ['animate', 'steps', i, ...path], message })) : []));
  if (placed.length === 0) return unknown;
  const pieces = pieceIndex(diagram);
  const kind = typeof type === 'string' ? type : '';
  const list: unknown[] = steps;
  const limits = list.every(isTimed)
    ? roundIssues({ preset: MOTION_PRESETS.find((name) => name === animate.preset) ?? presetIn({ steps: list }) ?? 'scene', ...(typeof animate.durationMs === 'number' ? { durationMs: animate.durationMs } : {}), steps: list }, diagram, definitions, pieces)
    : [];
  return [...unknown, ...placed.flatMap(({ action, at }: { action: unknown; at: Path }) => (isAction(action) ? actionIssues(action, at, kind, pieces, definitions) : [])), ...limits];
}

/** All of it in one diagram, with the definitions that it sees: its own ones and those of its file. */
export const sceneIssues = (diagram: JsonObject, definitions: Definitions): LookIssue[] => [
  ...definitionIssues(diagram, definitions),
  ...pieceIconIssues(diagram, definitions),
  ...elementIssues(diagram, definitions),
  ...animateIssues(diagram, definitions),
];
