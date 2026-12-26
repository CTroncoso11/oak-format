import type { JsonObject } from '../../model/model.js';
import { LINE_POINTS, drawMeter, passingDecimals, type MeterLook } from '../../render/nodes/meter.js';
import { METER_SLOT } from '../../render/nodes/content.js';
import { langOf } from '../../size/node.js';
import { wordsIn } from '../../words.js';
import { contentBoxes } from './boxes-in.js';
import { historyAt, metricMoments, stateAt } from './data.js';
import type { ContentFrame, ContentSource, DataState, SceneData } from './types.js';

/* The meters during a scene. The line has the last values of the round, so it needs all of it; the others only need the value of now. */

function lineFrames(piece: string, look: MeterLook, name: string, width: number, data: SceneData, still: DataState): ContentFrame[] {
  const state = stateAt(data, piece, 0);
  const valueAt = (atMs: number): number | undefined => stateAt(data, piece, atMs).metric(name) ?? look.value;
  const written = state.written(name);
  const first = valueAt(0);
  const history = historyAt(data, piece, name, -1);
  const seen = history.slice(0, -1);
  const isAsDrawn = first === (still.metric(name) ?? look.value) && seen.length === 0;
  const start: ContentFrame[] = isAsDrawn ? [] : [{ atMs: 0, content: { svg: drawMeter(look, width, first, seen.length > 0 ? { history: seen } : {}) } }];
  return [
    ...start,
    ...metricMoments(data, piece, name).flatMap(({ atMs, calmAtMs }): ContentFrame[] => {
      const value = valueAt(atMs);
      if (value === undefined) return [];
      const svg = drawMeter(look, width, value, { history: history.slice(-LINE_POINTS), decimals: passingDecimals(written, value) });
      history.push(value);
      return [{ atMs, content: { svg }, ...(calmAtMs === undefined ? { isPassing: true } : { calmAtMs }) }];
    }),
  ];
}

const drawNow = (look: MeterLook, width: number, value: number | undefined, written: readonly number[]): string => drawMeter(look, width, value, { decimals: passingDecimals(written, value) });

export function meterSources(diagram: JsonObject): ContentSource[] {
  const lang = langOf(diagram);
  return contentBoxes(diagram).flatMap(({ node, width }): ContentSource[] => {
    const { id, meter } = node;
    if (meter === undefined) return [];
    const source: ContentSource = { piece: id, slot: METER_SLOT, reads: { metrics: [meter] }, draw: (state) => wordsIn(lang, () => drawNow(node, width, state.metric(meter) ?? node.value, state.written(meter))) };
    return [node.meterAs === 'line' ? { ...source, frames: (data, still) => wordsIn(lang, () => lineFrames(id, node, meter, width, data, still)) } : source];
  });
}
