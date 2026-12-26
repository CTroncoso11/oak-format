import { isObject, type JsonObject } from '@engine/model/model';
import type { ResolvedDoc } from '@engine/model/look/resolve';
import { applyMotion, presetOf } from '@engine/motion/index';
import { motionOptionsOf } from '@engine/motion/options';
import type { PlayedTimeline } from '@engine/motion/types';
import { Programs, isPlayable, type Program as Played } from '@engine/player/programs';
import { heatMoments } from '@engine/render/frames';
import { sceneSourceOf, type SceneStart } from '@engine/scene/index';
import type { DiagramSpec } from '@engine/types';
import type { Bodies, DrawJob, Playable, Round, Seen } from './protocol.ts';

/* What a person can do in a drawing: touch its pieces, choose a scenario, move the moment of a heat map and open a body. */

const isResolved = (spec: unknown): spec is ResolvedDoc => isObject(spec);

/** The engine reads what plays from the plain data of a diagram that has its final look. */
function plain(spec: DiagramSpec): ResolvedDoc | undefined {
  const read: unknown = JSON.parse(JSON.stringify(spec));
  return isResolved(read) ? read : undefined;
}

export const playedOf = ({ totalMs, loop, steps }: PlayedTimeline): PlayedTimeline => ({
  totalMs,
  loop,
  steps: steps.map(({ startMs, holdMs, label }) => ({ startMs, holdMs, ...(label === undefined ? {} : { label }) })),
});

/** Undefined when there is nothing to do but look. */
export function playableOf(spec: DiagramSpec): Playable | undefined {
  const names = heatMoments(spec).map(String);
  const moments = names.length > 1 ? { column: spec.heat?.time ?? '', names } : undefined;
  const diagram = spec.scenarios || spec.taps ? plain(spec) : undefined;
  if (!diagram || !isPlayable(diagram)) return moments && { taps: [], scenarios: [], moments };
  const { taps, cases } = new Programs('', diagram);
  return { taps: taps.map(({ on, hint }) => ({ id: on, ...(hint ? { hint } : {}) })), scenarios: cases.map((scenario) => ({ ...scenario, steps: [] })), ...(moments ? { moments } : {}) };
}

/** Whether something moves when nobody asks for a preset: a movement of its own, a packet or the actions of a step. Taps and scenarios wait for a person. */
export function movesByItself(svg: string, spec: DiagramSpec): boolean {
  if (applyMotion(svg, { hover: false }) !== svg) return true;
  const { taps: _taps, scenarios: _scenarios, ...rest } = spec;
  return sceneSourceOf(rest) !== undefined;
}

function startOf(programs: Programs, spec: DiagramSpec, seen: Seen | undefined): SceneStart | undefined {
  if (!seen) return undefined;
  if ('start' in seen) return seen.start;
  if ('motion' in seen) {
    const preset = seen.motion.preset ?? presetOf(motionOptionsOf(spec, { hover: false }));
    return preset && programs.animation(preset).at(seen.ms);
  }
  const scenario = programs.cases.find(({ id }) => id === seen.scenario);
  return scenario && programs.scenario(scenario).at(seen.ms);
}

/** The drawing that plays what a person asks; undefined for a name that the file does not have. */
export function programOf(svg: string, spec: DiagramSpec, { program }: Pick<DrawJob, 'program'>): { svg: string; round: Round } | undefined {
  const diagram = program && plain(spec);
  if (!diagram) return undefined;
  const programs = new Programs(svg, diagram);
  const drawn = ({ svg: moving, timeline }: Played, more: Omit<Round, 'timeline'>): { svg: string; round: Round } => ({ svg: moving, round: { timeline, ...more } });
  if ('scenario' in program) {
    const scenario = programs.cases.find(({ id }) => id === program.scenario);
    if (!scenario) return undefined;
    const played = programs.scenario(scenario);
    return drawn(played, { result: played.result });
  }
  const tap = programs.taps.find(({ on }) => on === program.tap);
  const played = tap && programs.tap(tap, startOf(programs, spec, program.after));
  if (!played) return undefined;
  const end = played.at(played.timeline.totalMs);
  return drawn(played, end ? { end } : {});
}

const objectsIn = (value: unknown): JsonObject[] => (Array.isArray(value) ? value.filter(isObject) : []);

/** The boxes of an architecture, also the ones inside its zones. */
const boxesIn = (owner: JsonObject): JsonObject[] => [...objectsIn(owner.nodes), ...objectsIn(owner.zones).flatMap(boxesIn)];

/** The bodies of the file. A row of endpoints opens its own, unless a tap does something there. */
export function bodiesOf(spec: DiagramSpec, play: Playable | undefined): Bodies | undefined {
  const { bodies } = spec;
  if (!bodies || Object.keys(bodies).length === 0) return undefined;
  const diagram = plain(spec);
  const touched = new Set(play?.taps.map(({ id }) => id));
  const rows = (diagram ? boxesIn(diagram) : []).flatMap(({ id: box, endpoints }) =>
    objectsIn(endpoints).flatMap(({ id, body }): [string, string][] => {
      const row = `${String(box)}.${String(id)}`;
      return typeof body === 'string' && Object.hasOwn(bodies, body) && !touched.has(row) && !touched.has(String(box)) ? [[row, body]] : [];
    }),
  );
  return { byName: { ...bodies }, rows: Object.fromEntries(rows) };
}
