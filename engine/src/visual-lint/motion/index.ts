import type { DiagramSpec, RenderedDiagram } from '../../types.js';
import { sceneSourceOf } from '../../scene/index.js';
import { Check } from '../check.js';
import type { Indexing } from '../indexing.js';
import type { Limits } from '../policy.js';
import type { Profile, RuleId, Snapshot } from '../types.js';
import { coloursIn } from './paint.js';
import { packetsOf, roundsOf } from './rounds.js';
import { animationCollision, eventSynchronization, flashRisk, motionControls, motionReadability, packetVisibility, paintsOf, type Played } from './rules.js';

export interface MotionCheckOptions {
  profile: Profile;
  rules: readonly RuleId[];
  indexing?: Indexing;
  limits?: Partial<Limits>;
  /** The only rounds to look at: the id of a case, `initial` for the animation of the diagram, `tap:<piece>` for a tap. */
  scenarios?: readonly string[];
  /** Who sees it can stop it, as in the editor and in the page of a diagram with cases or taps. An animated file alone has nothing for that. */
  hasControls?: boolean;
  /** `false` for the other themes: only what has colours changes there. */
  isFirstTheme?: boolean;
}

const MOTION_RULES: readonly { id: RuleId; run: (check: Check, played: Played) => void; isByTheme?: true }[] = [
  { id: 'M01', run: animationCollision },
  { id: 'M02', run: motionReadability },
  { id: 'M03', run: packetVisibility, isByTheme: true },
  { id: 'M04', run: eventSynchronization },
  { id: 'M05', run: motionControls },
  { id: 'M06', run: flashRisk, isByTheme: true },
];

/** What the rules of time say of all that a diagram plays: one check for each round, and one that says `na` when nothing moves. */
export function checkMotion(spec: DiagramSpec, drawn: RenderedDiagram, still: Snapshot, { profile, rules, indexing, limits, scenarios, hasControls = true, isFirstTheme = true }: MotionCheckOptions): Check[] {
  const asked = MOTION_RULES.filter(({ id, isByTheme }) => rules.includes(id) && (isFirstTheme || isByTheme));
  if (asked.length === 0) return [];
  const rounds = roundsOf(spec, drawn, scenarios);
  if (rounds.length === 0) {
    const check = new Check(still, profile, indexing, limits);
    for (const { id } of asked) check.run(id, () => check.na());
    return [check];
  }
  const played = rounds.map((round) => ({ round, packets: packetsOf(round, still.nodes) }));
  const colours = coloursIn(drawn, still, played.flatMap(({ round, packets }) => [...paintsOf(round, packets)]), sceneSourceOf(spec)?.definitions.palette);
  return played.map(({ round, packets }) => {
    // Its own context: each fault says its instant there.
    const snapshot: Snapshot = { ...still, context: { ...still.context, ...(round.scenario === undefined ? {} : { scenario: round.scenario }) } };
    const check = new Check(snapshot, profile, indexing, limits);
    for (const { id, run } of asked) check.run(id, (own) => run(own, { round, packets, colours, hasControls }));
    return check;
  });
}
