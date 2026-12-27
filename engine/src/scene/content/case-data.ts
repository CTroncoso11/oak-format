import type { CaseData, DataPlace } from '../../model/data/scenario-rules.js';
import { HIDDEN, isPrivateName } from '../../model/data/private.js';
import type { Cell } from '../../model/data/types.js';
import type { ValueAction } from '../../model/scene/data.js';
import { lastWhere } from '../last.js';
import type { Notes } from '../notes.js';
import type { TimedAction } from '../schedule.js';
import { inTime } from './data.js';
import type { StartDatum } from './types.js';

/* What each datum of a case is during the round. */

export interface DatumPoint {
  atMs: number;
  value: Cell;
  overMs: number;
}
export interface DatumTrack {
  name: string;
  place?: DataPlace;
  /** What it was before the round, the first one of all at the start. */
  before: readonly Cell[];
  /** The first one is at 0. */
  points: readonly DatumPoint[];
}

type ValueTimed = TimedAction & { action: ValueAction };
const isValue = (timed: TimedAction): timed is ValueTimed => timed.action.do === 'value';

const startOf = ({ data = {}, seen = {} }: CaseData): StartDatum[] =>
  Object.entries(data).map(([name, value]) => {
    const place = Object.hasOwn(seen, name) ? seen[name] : undefined;
    return { name, ...(place ? { place } : {}), values: [value] };
  });

/** `start`: what another round left, for one that goes on from there. */
export function datumTracks(actions: readonly TimedAction[], given: CaseData, start: readonly StartDatum[] | undefined, notes: Notes): DatumTrack[] {
  const data = start ?? startOf(given);
  const changes = inTime(actions.filter(isValue));
  const names = data.map(({ name }) => name);
  for (const timed of changes) if (!names.includes(timed.action.data)) notes.missingCaseData(timed, timed.action.data, names);
  return data.map(({ name, place, values }) => {
    const points: DatumPoint[] = [{ atMs: 0, value: values.at(-1) ?? null, overMs: 0 }];
    for (const { action, beginMs, overMs } of changes) if (action.data === name && action.to !== points.at(-1)?.value) points.push({ atMs: beginMs, value: action.to, overMs });
    return { name, ...(place ? { place } : {}), before: values.slice(0, -1), points };
  });
}

/** What is left at an instant. */
export const dataLeftAt = (tracks: readonly DatumTrack[], atMs: number): StartDatum[] =>
  tracks.map(({ name, place, before, points }) => ({ name, ...(place ? { place } : {}), values: [...before, ...points.filter((point) => point.atMs <= atMs).map(({ value }) => value)] }));

export interface DatumLook {
  text: string;
  hasChanged: boolean;
}

const NOTHING = '—';
/** A longer value is cut: the whole one is in the note of the case. */
const VALUE_MAX = 28;
function shown(value: Cell): string {
  const letters = [...(value === null || value === '' ? NOTHING : String(value).replace(/\s+/g, ' '))];
  return letters.length > VALUE_MAX ? `${letters.slice(0, VALUE_MAX - 1).join('')}…` : letters.join('');
}

const textOf = (name: string, value: Cell): string => `${name} ${isPrivateName(name) ? HIDDEN : shown(value)}`;

/** One look for each point of the track. */
export const datumLooks = ({ name, before, points }: DatumTrack): DatumLook[] => points.map(({ value }, i) => ({ text: textOf(name, value), hasChanged: before.length + i > 0 }));

/** All that it says, so that its place does not change with it. */
export const datumTexts = ({ name, before, points }: DatumTrack): string[] => [...before, ...points.map(({ value }) => value)].map((value) => textOf(name, value));

/** The point that is seen at an instant. */
export const pointAt = ({ points }: DatumTrack, atMs: number): number => points.indexOf(lastWhere(points, (point) => point.atMs <= atMs) ?? points[0] ?? { atMs: 0, value: null, overMs: 0 });
