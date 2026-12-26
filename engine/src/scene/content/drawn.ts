import type { ScenePiece } from '../types.js';
import { metricMoments, stateAt, stateBefore } from './data.js';
import { slowing } from './moments.js';
import type { ContentFrame, ContentSource, SceneContent, SceneData, SceneStart, StartData } from './types.js';

/* The drawings that follow the data, called only at the moments when what they read changes. */

/** From one drawing of something that moves to the next one, and the most of one change. */
const DRAW_EVERY_MS = 40;
const DRAWS_MAX = 60;
/** The longest that a new row takes to come in. */
const COVER_MS = 400;

interface Moment {
  atMs: number;
  overMs: number;
  /** Undefined while something is on its way. */
  calmAtMs: number | undefined;
}

function rowMoments({ rows }: SceneData, { data: names = [] }: ContentSource['reads']): Moment[] {
  return rows.flatMap(({ data, points }) => (names.includes(data) ? points.map(({ atMs, overMs }) => ({ atMs, overMs, calmAtMs: atMs })) : []));
}

/** How many drawings a change that takes this long has. */
const drawsIn = (ms: number): number => Math.min(DRAWS_MAX, Math.max(1, Math.ceil(ms / DRAW_EVERY_MS)));

function framesOf(source: ContentSource, data: SceneData, still: SceneData): ContentFrame[] {
  const { piece, reads, draw, between } = source;
  if (source.frames) return [...source.frames(data, stateAt(still, piece, 0))];
  const moments = new Map<number, Moment>([[0, { atMs: 0, overMs: 0, calmAtMs: 0 }]]);
  const metrics = (reads.metrics ?? []).flatMap((name) => metricMoments(data, piece, name, DRAW_EVERY_MS, DRAWS_MAX));
  for (const { atMs, overMs = 0, calmAtMs } of [...rowMoments(data, reads), ...metrics.map((moment): Partial<Moment> & { atMs: number } => moment)]) {
    const known = moments.get(atMs);
    moments.set(atMs, { atMs, overMs: Math.max(overMs, known?.overMs ?? 0), calmAtMs: calmAtMs ?? known?.calmAtMs });
  }
  let seen = draw(stateAt(still, piece, 0));
  let isOnWay = false;
  const show = (svg: string, frame: Omit<ContentFrame, 'content'>): ContentFrame[] => {
    if (svg === seen && (frame.isPassing || !isOnWay)) return [];
    [seen, isOnWay] = [svg, frame.isPassing === true];
    return [{ ...frame, content: { svg } }];
  };
  const asSeen = (calmAtMs: number | undefined): Pick<ContentFrame, 'isPassing' | 'calmAtMs'> => (calmAtMs === undefined ? { isPassing: true } : { calmAtMs });
  const inOrder = [...moments.values()].sort((a, b) => a.atMs - b.atMs);
  return inOrder.flatMap(({ atMs, overMs, calmAtMs }, i): ContentFrame[] => {
    const now = stateAt(data, piece, atMs);
    if (!between || overMs === 0) return show(draw(now), { atMs, ...asSeen(calmAtMs), ...(overMs > 0 && atMs > 0 ? { enter: 'over', overMs: Math.min(COVER_MS, overMs) } : {}) });
    const before = stateBefore(data, piece, atMs);
    const many = drawsIn(overMs);
    // What another change cuts is not seen.
    const untilMs = inOrder[i + 1]?.atMs ?? Number.POSITIVE_INFINITY;
    return [
      ...(atMs === 0 ? show(draw(before), { atMs }) : []),
      ...Array.from({ length: many }, (_, k) => k + 1).flatMap((k) => {
        const at = atMs + (overMs * k) / many;
        return at < untilMs ? show(k === many ? draw(now) : between(before, now, slowing(k / many)), { atMs: at, ...asSeen(k === many ? atMs : undefined) }) : [];
      }),
    ];
  });
}

const stillData = ({ sets = new Map(), metrics = [] }: StartData): SceneData => ({
  rows: [...sets].map(([data, set]) => ({ data, points: [{ atMs: 0, rows: { set }, overMs: 0 }] })),
  metrics: metrics.map(({ piece, name, value }) => ({ piece, name, points: [{ atMs: 0, value }] })),
});

/** `start`: the drawing may not be of the same data as the first instant. */
export function drawnContents(given: StartData, data: SceneData, pieceOf: (id: string) => ScenePiece | undefined, start: SceneStart | undefined): SceneContent[] {
  const still = start ? stillData(given) : { rows: data.rows.map(({ data: name, points }) => ({ data: name, points: points.slice(0, 1) })), metrics: data.metrics };
  return (given.sources ?? []).flatMap((source) => {
    const piece = pieceOf(source.piece);
    const frames = piece ? framesOf(source, data, still) : [];
    return piece && frames.length > 0 ? [{ piece: piece.index, slot: source.slot, frames, ...(source.isStillWhenCalm ? { isStillWhenCalm: true as const } : {}) }] : [];
  });
}
