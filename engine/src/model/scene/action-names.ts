import { sceneTexts } from '../../i18n/scene.js';
import type { Definitions } from '../../specs/look.js';
import { suggest } from '../../suggest.js';
import type { LiveRows } from '../data/row-names.js';
import { isGraphKind } from '../graph-keys.js';
import { isLineRole, roleProblem, setKeys } from '../look/animated.js';
import { issueAt, paintIssues, type LookIssue } from '../look/issues.js';
import { FORMAT_DATA } from '../look/rules.js';
import type { Action, SetAction } from './data.js';
import { motionFit, motionIssues, packetIssues } from './definition-names.js';
import { targetIssues, wayIssues } from './target-issues.js';
import type { PieceIndex, PieceTarget } from './targets.js';

/* The names of an action that do not exist, or that do not fit in what it names. */

export interface ActionContext {
  /** The type of the diagram. */
  kind: string;
  pieces: PieceIndex;
  definitions: Definitions;
  /** The packets that the steps send. */
  sent: ReadonlySet<string>;
  rows: LiveRows;
  /** The data that the scenario has at this moment, or those of all the scenarios for a tap. */
  data: readonly string[];
}
type Path = LookIssue['path'];

const isLine = (piece: PieceTarget | undefined): boolean => piece === undefined || isLineRole(piece.role);

const canSend = ({ kind, definitions: { format = 1 } }: ActionContext): boolean => isGraphKind(kind) || (kind === 'sequence' && format >= FORMAT_DATA);

function metricIssues({ metrics = {} }: SetAction, at: Path, piece: PieceTarget): LookIssue[] {
  const { meter } = piece.element;
  return Object.keys(metrics).flatMap((name) =>
    name === meter ? [] : issueAt([...at, 'metrics', name], sceneTexts().data.noMeter(name, suggest(name, [...(typeof meter === 'string' ? [meter] : []), ...setKeys(piece.role)]))),
  );
}

function setIssues(action: SetAction, at: Path, { pieces, definitions }: ActionContext): LookIssue[] {
  const piece = pieces.of(action.on);
  const { look = {} } = action;
  const keys = Object.keys(look);
  return [
    ...targetIssues([...at, 'on'], action.on, pieces),
    ...issueAt([...at, 'look'], keys.length === 0 && action.metrics === undefined ? sceneTexts().look : undefined),
    ...(piece ? keys.flatMap((key) => issueAt([...at, 'look', key], roleProblem(piece.role, key))) : []),
    ...paintIssues([...at, 'look'], look, definitions.colors),
    ...(piece ? metricIssues(action, at, piece) : []),
  ];
}

/** Only a box and a free shape have a text to change: not a connection, a group or a row of a box. */
function textIssues(on: string, at: Path, { pieces }: ActionContext): LookIssue[] {
  const piece = pieces.of(on);
  if (!piece) return targetIssues([...at, 'on'], on, pieces);
  const hasText = piece.role !== 'zone' && !piece.path.includes('endpoints') && piece.element.kind !== 'chart';
  return issueAt([...at, 'on'], hasText ? undefined : sceneTexts().data.noText);
}

export const caseDataIssues = (at: Path, name: string, known: readonly string[]): LookIssue[] => issueAt(at, known.includes(name) ? undefined : sceneTexts().data.missingCaseData(name, known, suggest(name, known)));

export function actionIssues(action: Action, at: Path, context: ActionContext): LookIssue[] {
  const { kind, pieces, definitions, sent, rows } = context;
  switch (action.do) {
    case 'send':
      if (!canSend(context)) return issueAt([...at, 'do'], sceneTexts().noSend(kind));
      return [...packetIssues([...at, 'packet'], action.packet, definitions), ...wayIssues([...at, 'path'], action.path, pieces)];
    case 'play': {
      const role = pieces.of(action.on)?.role;
      return [
        ...motionIssues([...at, 'motion'], action.motion, definitions),
        ...targetIssues([...at, 'on'], action.on, pieces),
        ...(role ? issueAt([...at, 'motion'], motionFit(role, action.motion, definitions)) : []),
      ];
    }
    case 'set':
      return setIssues(action, at, context);
    case 'show':
    case 'hide':
      return [
        ...action.on.flatMap((target, i) => targetIssues([...at, 'on', i], target, pieces)),
        ...issueAt([...at, 'with'], action.with === 'draw' && !action.on.some((target) => isLine(pieces.of(target))) ? sceneTexts().drawLines : undefined),
      ];
    case 'run':
      return targetIssues([...at, 'on'], action.on, pieces);
    case 'count':
    case 'write':
      return textIssues(action.on, at, context);
    case 'camera': {
      const { to, follow } = action;
      if (to !== undefined) return targetIssues([...at, 'to'], to, pieces);
      if (follow === undefined) return [];
      const lost = packetIssues([...at, 'follow'], follow, definitions);
      return lost.length > 0 || sent.has(follow) ? lost : issueAt([...at, 'follow'], sceneTexts().data.neverSent(follow));
    }
    case 'value':
      return caseDataIssues([...at, 'data'], action.data, context.data);
    case 'data':
      return packetIssues([...at, 'packet'], action.packet, definitions);
    default:
      return rows.change(action, at);
  }
}
