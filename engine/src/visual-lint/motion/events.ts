import { boxOfRow } from '../../model/data/endpoint-names.js';
import { legsOf } from '../../scene/find.js';
import { answerOf } from '../../scene/scenario.js';
import { arrivalsOf, type Arrival } from '../../scene/travel.js';
import type { TimedAction } from '../../scene/schedule.js';
import { pathOfAction, type Round } from './rounds.js';

/*
 * What has to be before what, by what the file says: `then`, the answer of a case, and the order of the messages of a sequence.
 * Two things of the same step without a `then` between them are parallel, and nobody asks them for an order.
 */

export interface Dependency {
  kind: 'then' | 'answer' | 'message';
  /** What must have happened, and what waits for it. */
  first: string;
  then: string;
  firstMs: number;
  thenMs: number;
  path: readonly (string | number)[];
}

export interface Window {
  least: number;
  most: number;
}

/** How far a wait is from what was asked: under 0 it comes too early, over 0 too late. `undefined` when the marks are not exact enough to know. */
export function waitFault(waitMs: number, { least, most }: Window, unsureMs = 0): number | undefined {
  if (waitMs + unsureMs < least) return waitMs - least;
  if (waitMs - unsureMs > most) return waitMs - most;
  return waitMs - unsureMs < least || waitMs + unsureMs > most ? undefined : 0;
}

const boxOf = (name: string): string => boxOfRow(name) || name;

function named({ action }: TimedAction): string {
  if (action.do === 'send') return action.packet;
  if ('on' in action) return typeof action.on === 'string' ? action.on : Array.isArray(action.on) ? action.on.map((on) => (typeof on === 'string' ? on : `${on.from} -> ${on.to}`)).join(', ') : `${action.on.from} -> ${action.on.to}`;
  return action.do;
}

function waiting(round: Round): Dependency[] {
  const byPath = new Map(round.actions.map((timed) => [`${timed.step} ${timed.path.join('.')}`, timed]));
  return round.actions.flatMap((timed): Dependency[] => {
    const parent = timed.path.length > 1 ? byPath.get(`${timed.step} ${timed.path.slice(0, -1).join('.')}`) : undefined;
    return parent ? [{ kind: 'then', first: named(parent), then: named(timed), firstMs: parent.endMs, thenMs: timed.beginMs, path: pathOfAction(round, timed.step, timed.path) }] : [];
  });
}

/** The answer of a case cannot leave a piece before the question gets there. */
function answering(round: Round, arrivals: readonly Arrival[]): Dependency[] {
  const answer = answerOf(arrivals);
  if (round.expect === undefined || !answer) return [];
  const [question] = arrivals.filter(({ piece, from }) => boxOf(piece) === boxOf(answer.from) && boxOf(from) !== boxOf(piece));
  return question ? [{ kind: 'answer', first: question.label, then: answer.label, firstMs: question.atMs, thenMs: answer.startMs, path: round.path }] : [];
}

/** In a sequence, a message that leaves a participant after another one gets there, in the file, does so too when it plays. */
function inOrder(round: Round): Dependency[] {
  const legs = legsOf(round.actions, round.finder);
  const first = new Map<number, { timed: TimedAction; from: string; to: string; label: string }>();
  for (const [timed, [leg, ...more]] of legs) {
    const piece = leg?.piece;
    // A message inside a block may never happen, or happen at the same time as another one.
    if (!piece || more.length > 0 || piece.ref.in !== 'edge' || piece.path?.[0] !== 'steps' || piece.path.length !== 2 || timed.action.do !== 'send') continue;
    const { index } = piece.ref;
    const [from = '', to = ''] = timed.action.path;
    if (!first.has(index)) first.set(index, { timed, from, to, label: timed.action.packet });
  }
  const sent = [...first].sort(([a], [b]) => a - b);
  return sent.flatMap(([index, own]): Dependency[] => {
    const before = [...sent].reverse().find(([other, { to }]) => other < index && to === own.from)?.[1];
    return before ? [{ kind: 'message', first: before.label, then: own.label, firstMs: before.timed.beginMs + before.timed.overMs, thenMs: own.timed.beginMs, path: pathOfAction(round, own.timed.step, own.timed.path) }] : [];
  });
}

export interface Causes {
  dependencies: Dependency[];
  /** The case expects an answer, and nothing comes back. */
  isMute: boolean;
}

export function causesOf(round: Round): Causes {
  const arrivals = round.scene ? arrivalsOf(round.scene.trips, round.actions) : [];
  return {
    dependencies: [...waiting(round), ...answering(round, arrivals), ...inOrder(round)],
    isMute: round.expect !== undefined && round.scene !== undefined && answerOf(arrivals) === undefined,
  };
}
