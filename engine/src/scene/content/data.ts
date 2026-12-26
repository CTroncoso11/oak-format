import type { Cells, Dataset } from '../../model/data/types.js';
import { applyChange, matches } from '../../model/data/rows.js';
import type { RowAction, SetAction } from '../../model/scene/data.js';
import { curveFrom } from '../join.js';
import { pointsOf, valueAt } from '../curve.js';
import { lastWhere } from '../last.js';
import { layered, type Change } from '../layers.js';
import type { Notes } from '../notes.js';
import type { TimedAction } from '../schedule.js';
import type { Scene, SceneStep, TrackPoint } from '../types.js';
import type { DataState, MetricTrack, RowsTrack, SceneData, SeenRows, StartMetric } from './types.js';

/* The rows of the datasets and the metrics of the boxes during a round. */

const isRow = (timed: TimedAction): timed is TimedAction & { action: RowAction } => ['insert', 'update', 'delete', 'select'].includes(timed.action.do);
export const inTime = <T extends Pick<TimedAction, 'beginMs'>>(actions: readonly T[]): T[] => [...actions].sort((a, b) => a.beginMs - b.beginMs);

function seenRows(set: Dataset, where: Cells | undefined): SeenRows {
  return where ? { set, marked: set.rows.flatMap((row, i) => (matches(set, row, where) ? [i] : [])) } : { set };
}

const endOf = (steps: readonly SceneStep[], step: number): number => (steps[step]?.startMs ?? 0) + (steps[step]?.holdMs ?? 0);

/** One dataset: what each change leaves, and the end of each `select`, which is the one of its step. */
function trackOf(data: string, set: Dataset, actions: readonly (TimedAction & { action: RowAction })[], steps: readonly SceneStep[], totalMs: number, notes: Notes): RowsTrack {
  const points: RowsTrack['points'][number][] = [{ atMs: 0, rows: { set }, overMs: 0 }];
  let now = set;
  let selected: { where: Cells; untilMs: number } | undefined;
  const release = (atMs: number): void => {
    if (!selected || selected.untilMs > atMs || selected.untilMs >= totalMs) return;
    points.push({ atMs: selected.untilMs, rows: { set: now }, overMs: 0 });
    selected = undefined;
  };
  for (const timed of actions) {
    const { action, beginMs, overMs, step } = timed;
    release(beginMs);
    if (action.do === 'select') selected = { where: action.where, untilMs: endOf(steps, step) };
    else {
      const next = applyChange(now, action);
      if (next === now) notes.rowRefused(timed, data);
      now = next;
    }
    points.push({ atMs: beginMs, rows: seenRows(now, selected?.where), overMs });
  }
  release(totalMs);
  return { data, points };
}

export function rowTracks(actions: readonly TimedAction[], sets: ReadonlyMap<string, Dataset>, steps: readonly SceneStep[], totalMs: number, notes: Notes): RowsTrack[] {
  const asked = inTime(actions.filter(isRow));
  for (const timed of asked) if (!sets.has(timed.action.data)) notes.missingDataset(timed, timed.action.data, [...sets.keys()]);
  return [...sets].map(([data, set]) => trackOf(data, set, asked.filter(({ action }) => action.data === data), steps, totalMs, notes));
}

const isMetricSet = (timed: TimedAction): timed is TimedAction & { action: SetAction & { on: string } } => timed.action.do === 'set' && typeof timed.action.on === 'string' && timed.action.metrics !== undefined;

/** Each metric goes from what it has to its new value, as any other property; one that nobody gave starts at 0. */
export function metricTracks(actions: readonly TimedAction[], start: readonly StartMetric[], totalMs: number): MetricTrack[] {
  const asked = new Map<string, StartMetric & { changes: Change[] }>();
  const find = (piece: string, name: string): StartMetric & { changes: Change[] } => {
    const key = JSON.stringify([piece, name]);
    const known = asked.get(key) ?? { piece, name, value: 0, changes: [] };
    asked.set(key, known);
    return known;
  };
  for (const { piece, name, value, history } of start) Object.assign(find(piece, name), { value, history });
  for (const { action, beginMs, overMs } of inTime(actions.filter(isMetricSet))) {
    for (const [name, value] of Object.entries(action.metrics ?? {})) find(action.on, name).changes.push({ startMs: beginMs, endMs: beginMs + overMs, value, how: 'gradual', ease: action.ease ?? 'smooth' });
  }
  return [...asked.values()].map(({ piece, name, value, changes, history }) => ({ piece, name, points: pointsOf(layered({ rest: value }, changes, [], totalMs)), ...(history ? { history } : {}) }));
}

/** What the points of a track show at an instant; the last one stays. */
export function pointsAt(points: readonly TrackPoint[], atMs: number): TrackPoint['value'] | undefined {
  const last = points.at(-1);
  if (!last || atMs >= last.atMs) return last?.value;
  const curve = curveFrom(points);
  return curve.length === 0 ? last.value : valueAt(curve, atMs);
}

const lastUntil = <T extends { atMs: number }>(points: readonly T[], atMs: number): T | undefined => lastWhere(points, (point) => point.atMs <= atMs) ?? points[0];

/** The rows of a dataset at an instant of the round. */
export const rowsAt = ({ data }: Pick<Scene, 'data'>, name: string, atMs: number): SeenRows | undefined => {
  const track = data?.rows.find((one) => one.data === name);
  return track && lastUntil(track.points, atMs)?.rows;
};

const metricTrack = ({ metrics }: Pick<SceneData, 'metrics'>, piece: string, name: string): MetricTrack | undefined => metrics.find((one) => one.piece === piece && one.name === name);

const SAMPLE_MS = 80;
/** The most that one change draws. */
const SAMPLES_MAX = 24;

export interface MetricMoment {
  atMs: number;
  /** At the end of a change, where it starts; missing while it is on its way. */
  calmAtMs?: number;
}

/** The moments in which a metric moves. */
export function metricMoments(data: Pick<SceneData, 'metrics'>, piece: string, name: string, everyMs = SAMPLE_MS, most = SAMPLES_MAX): MetricMoment[] {
  const points = metricTrack(data, piece, name)?.points ?? [];
  const moments = points.slice(1).flatMap(({ atMs, value, ease }, i) => {
    const before = points[i];
    if (!before || before.value === value) return [];
    const many = ease === 'jump' ? 1 : Math.min(most, Math.max(1, Math.ceil((atMs - before.atMs) / everyMs)));
    return Array.from({ length: many }, (_, k): MetricMoment => ({ atMs: before.atMs + ((atMs - before.atMs) * (k + 1)) / many, ...(k + 1 < many ? {} : { calmAtMs: ease === 'jump' ? atMs : before.atMs }) }));
  });
  return [...new Map(moments.map((moment) => [moment.atMs, moment])).values()].sort((a, b) => a.atMs - b.atMs);
}

/** The values that a metric has had until an instant, also before the round. */
export function historyAt(data: Pick<SceneData, 'metrics'>, piece: string, name: string, atMs: number): number[] {
  const track = metricTrack(data, piece, name);
  if (!track) return [];
  const valueOf = (at: number): number[] => {
    const value = pointsAt(track.points, at);
    return typeof value === 'number' ? [value] : [];
  };
  return [...(track.history ?? valueOf(0)), ...metricMoments(data, piece, name).flatMap((moment) => (moment.atMs <= atMs ? valueOf(moment.atMs) : []))];
}

/** The value of a metric of a piece at an instant of the round; undefined for one that nobody gives. */
export function metricAt({ data }: Pick<Scene, 'data'>, piece: string, name: string, atMs: number): number | undefined {
  const track = data && metricTrack(data, piece, name);
  const value = track && pointsAt(track.points, atMs);
  return typeof value === 'number' ? value : undefined;
}

/** Everything that the drawing of a piece can read at an instant. */
export const stateAt = (data: SceneData, piece: string, atMs: number): DataState => ({
  rows: (name) => rowsAt({ data }, name, atMs),
  metric: (name) => metricAt({ data }, piece, name, atMs),
  written: (name) => (metricTrack(data, piece, name)?.points ?? []).flatMap(({ value }) => (typeof value === 'number' ? [value] : [])),
});

/** The same, without the changes of its rows that start at that instant. */
export const stateBefore = (data: SceneData, piece: string, atMs: number): DataState =>
  stateAt({ ...data, rows: data.rows.map(({ data: name, points }) => ({ data: name, points: points.filter((point, i) => i === 0 || point.atMs < atMs) })) }, piece, atMs);
