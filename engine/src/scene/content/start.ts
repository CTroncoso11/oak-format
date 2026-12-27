import type { PacketDefinition } from '../../model/scene/data.js';
import { cameraAt } from '../camera.js';
import type { Compiled } from '../compile.js';
import { lastWhere } from '../last.js';
import { LINE_POINTS } from '../../render/nodes/meter.js';
import { dataLeftAt } from './case-data.js';
import { historyAt, metricAt, pointsAt, rowsAt } from './data.js';
import type { Content, SceneContent, SceneStart } from './types.js';

const textOnly = (content: Content): Content => ('text' in content ? { text: content.text } : content);

function lastContent({ piece, slot, frames }: SceneContent, atMs: number): SceneStart['contents'] {
  const last = lastWhere(frames, (frame) => frame.atMs <= atMs);
  return last ? [{ piece, slot, content: textOnly(last.content) }] : [];
}

/** What is left at an instant of a round, for a tap that goes on from there. */
export function startAt({ scene, packets }: Compiled, definitions: { packets?: Readonly<Record<string, PacketDefinition>> }, atMs: number): SceneStart {
  const { tracks, contents = [], caseData, data = { rows: [], metrics: [] }, camera } = scene;
  return {
    looks: tracks.flatMap(({ piece, property, points }) => {
      const value = pointsAt(points, atMs);
      return value === undefined ? [] : [{ piece, property, value }];
    }),
    sets: new Map(data.rows.flatMap(({ data: name }) => {
      const rows = rowsAt(scene, name, atMs);
      return rows ? [[name, rows.set] as const] : [];
    })),
    metrics: data.metrics.flatMap(({ piece, name }) => {
      const value = metricAt(scene, piece, name, atMs);
      return value === undefined ? [] : [{ piece, name, value, history: historyAt(data, piece, name, atMs).slice(-LINE_POINTS) }];
    }),
    packets: new Map(Object.keys(definitions.packets ?? {}).flatMap((name) => {
      const state = packets.at(name, atMs);
      return state ? [[name, { packet: state.packet, marks: new Map() }] as const] : [];
    })),
    ...(caseData ? { data: dataLeftAt(caseData, atMs) } : {}),
    contents: contents.flatMap((content) => lastContent(content, atMs)),
    ...(camera ? { camera: cameraAt(camera, atMs) } : {}),
  };
}
