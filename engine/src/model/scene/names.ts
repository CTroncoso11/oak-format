import type { Definitions } from '../../specs/look.js';
import { presetIn } from '../../scene/timing.js';
import { LiveRows } from '../data/row-names.js';
import { bodyIssues, dataIssues } from '../data/names.js';
import { seenProblems } from '../data/scenario-rules.js';
import { iconHolders } from '../icons/holders.js';
import { readOwnIcon } from '../icons/own-svg.js';
import { ARROW_MOTIONS, MOTION_PRESETS } from '../kinds.js';
import { definitionsIn } from '../look/definitions.js';
import type { AnimatedRole } from '../look/animated.js';
import { lookElements } from '../look/elements.js';
import { issueAt, paintIssue, paintIssues, type LookIssue } from '../look/issues.js';
import { lookOrigins } from '../look/resolve.js';
import { dressPieces } from '../look/pieces.js';
import { FORMAT_DATA, FORMAT_FIVE, togetherProblems } from '../look/rules.js';
import { takesLook } from '../look/table.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { actionIssues, caseDataIssues, type ActionContext } from './action-names.js';
import type { Action, RowAction } from './data.js';
import { iconIssues, motionFit, motionIssues, packetIssues } from './definition-names.js';
import { stepGroups, type StepGroup } from './groups.js';
import { isTimed, roundIssues } from './round-limits.js';
import { actionProblems, stepKeyProblems } from './rules.js';
import { targetIssues } from './target-issues.js';
import { pieceIndex, type PieceIndex } from './targets.js';
import { actionKeys, walkJsonActions } from './walk.js';

/* What a diagram says about its movement and its data that does not exist or does not fit: names, pieces, connections and the limits of a round. None of it stops the drawing. */

type Path = LookIssue['path'];

/** The names that the styles, the animations and the packets written on `owner` use, and its icons that cannot be drawn. */
export function definitionIssues(owner: JsonObject, definitions: Definitions): LookIssue[] {
  const { styles, motions = {}, packets = {}, icons = {}, transitions = {} } = definitionsIn(owner);
  return [
    ...Object.entries(styles).flatMap(([selector, { motion, carry }]) => [
      ...motionIssues(['styles', selector, 'motion'], motion, definitions, ARROW_MOTIONS),
      ...packetIssues(['styles', selector, 'carry'], carry, definitions),
    ]),
    ...Object.entries(motions).flatMap(([name, { frames, burstColor }]) => [
      ...frames.flatMap((frame, i) => paintIssues(['motions', name, 'frames', i], frame, definitions.colors)),
      ...(typeof burstColor === 'string' ? issueAt(['motions', name, 'burstColor'], paintIssue('burstColor', burstColor, definitions.colors)) : []),
    ]),
    ...Object.entries(transitions).flatMap(([name, { frames }]) => frames.flatMap((frame, i) => paintIssues(['transitions', name, 'frames', i], frame, definitions.colors))),
    ...Object.entries(packets).flatMap(([name, packet]) => [...paintIssues(['packets', name], packet, definitions.colors), ...iconIssues(['packets', name, 'icon'], packet.icon, definitions), ...bodyIssues(['packets', name, 'body'], packet.body, definitions)]),
    ...Object.entries(icons).flatMap(([name, svg]) => {
      const reading = readOwnIcon(svg);
      return reading.ok ? [] : issueAt(['icons', name], reading.reason);
    }),
  ];
}

function elementIssues(diagram: JsonObject, definitions: Definitions): LookIssue[] {
  // A piece of a type without boxes moves as a box does, and a zone in its own way.
  const pieces = (definitions.format ?? 1) < FORMAT_FIVE ? [] : dressPieces(diagram).flatMap(({ role, element, path }): { role: AnimatedRole; element: JsonObject; path: (string | number)[] }[] => (role === 'piece' ? [{ role: 'node', element, path }] : role === 'zone' ? [{ role, element, path }] : []));
  return [...lookElements(diagram), ...pieces].flatMap(({ role, element, path }) => {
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

/* ---------- steps ---------- */

export const isAction = (v: unknown): v is Action => actionProblems(v).length === 0;
const isRowAction = (action: Action): action is RowAction => action.do === 'insert' || action.do === 'update' || action.do === 'delete' || action.do === 'select';

const placedIn = ({ steps }: StepGroup): { action: unknown; at: Path }[] => steps.flatMap(({ step, path: place }) => walkJsonActions(step).map(({ action, path }) => ({ action, at: [...place, ...actionKeys(path)] })));

/** The actions of a group that are well written, in the order of the file. */
const actionsOf = (group: StepGroup): { action: Action; at: Path }[] => placedIn(group).flatMap(({ action, at }) => (isAction(action) ? [{ action, at }] : []));

const dataNamesOf = ({ data }: JsonObject): string[] => (isObject(data) ? Object.keys(data) : []);

/** The places of the data of a scenario: the piece or the datum that is not there. */
function seenIssues({ kind, owner, path }: StepGroup, pieces: PieceIndex): LookIssue[] {
  if (kind !== 'scenario' || !isObject(owner.seen) || seenProblems(owner.seen).length > 0) return [];
  const known = dataNamesOf(owner);
  // The data of a line share their place: one message says it.
  let said: Json | undefined;
  return Object.entries(owner.seen).flatMap(([name, place]) => {
    const on = isObject(place) ? place.on : undefined;
    const isSaid = on === said;
    said = on;
    return [
      ...caseDataIssues([...path, 'seen', name], name, known),
      ...(typeof on === 'string' && !isSaid ? targetIssues([...path, 'seen', name, 'on'], on, pieces) : []),
    ];
  });
}

function groupIssues(group: StepGroup, rows: LiveRows, data: readonly string[], diagram: JsonObject, definitions: Definitions, pieces: PieceIndex): LookIssue[] {
  const { kind, owner, steps } = group;
  const unknown = kind === 'tap' ? [] : steps.flatMap(({ step, path }) => stepKeyProblems(step).map((found) => ({ path: [...path, ...found.path], message: found.message })));
  if (placedIn(group).length === 0) return unknown;
  const actions = actionsOf(group);
  const context: ActionContext = {
    kind: typeof diagram.type === 'string' ? diagram.type : '',
    pieces,
    definitions,
    sent: new Set(actions.flatMap(({ action }) => (action.do === 'send' ? [action.packet] : []))),
    rows,
    data,
  };
  const list: unknown[] = steps.map(({ step }) => (kind === 'tap' ? { actions: step.actions } : step));
  const isWhole = kind === 'tap' || (Array.isArray(owner.steps) && owner.steps.length === list.length);
  const own = kind === 'animate' ? owner : {};
  const durationMs = typeof own.durationMs === 'number' ? { durationMs: own.durationMs } : {};
  const limits = isWhole && list.every(isTimed) ? roundIssues({ ...durationMs, preset: MOTION_PRESETS.find((name) => name === own.preset) ?? presetIn({ steps: list }) ?? 'scene', steps: list, isTap: kind === 'tap', pathOf: (i) => steps[i]?.path ?? group.path }, diagram, definitions, pieces) : [];
  return [...unknown, ...actions.flatMap(({ action, at }) => actionIssues(action, at, context)), ...limits];
}

function stepIssues(diagram: JsonObject, definitions: Definitions, pieces: PieceIndex): LookIssue[] {
  const hasData = (definitions.format ?? 1) >= FORMAT_DATA;
  const groups = stepGroups(diagram).filter(({ kind }) => hasData || kind === 'animate');
  const atStart = new LiveRows(definitions.datasets);
  // A tap plays when a person wants, so it can find the rows of any moment of the steps.
  const atAnyTime = groups.some(({ kind }) => kind === 'tap') ? atStart.withAll(groups.flatMap(actionsOf).flatMap(({ action }) => (isRowAction(action) ? [action] : []))) : atStart;
  const anyData = [...new Set(groups.flatMap(({ kind, owner }) => (kind === 'scenario' ? dataNamesOf(owner) : [])))];
  return groups.flatMap((group) => [
    ...seenIssues(group, pieces),
    ...(group.kind === 'tap' && typeof group.owner.on === 'string' ? targetIssues([...group.path, 'on'], group.owner.on, pieces) : []),
    ...groupIssues(group, (group.kind === 'tap' ? atAnyTime : atStart).copy(), group.kind === 'tap' ? anyData : group.kind === 'scenario' ? dataNamesOf(group.owner) : [], diagram, definitions, pieces),
  ]);
}

/** All of it in one diagram, with the definitions that it sees: its own ones and those of its file. */
export function sceneIssues(diagram: JsonObject, definitions: Definitions): LookIssue[] {
  const { format = 1 } = definitions;
  const pieces = pieceIndex(diagram, format);
  return [
    ...definitionIssues(diagram, definitions),
    ...pieceIconIssues(diagram, definitions),
    ...elementIssues(diagram, definitions),
    ...stepIssues(diagram, definitions, pieces),
    ...(format >= FORMAT_DATA ? dataIssues(diagram, definitions, pieces) : []),
  ];
}
