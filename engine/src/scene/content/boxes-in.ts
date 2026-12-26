import { isObject, type JsonObject } from '../../model/model.js';
import { lateSubtitles } from '../../model/scene/late-subtitles.js';
import { archMetrics, worded } from '../../size/arch.js';
import { langOf } from '../../size/node.js';
import { readArchNode } from '../../size/read.js';
import type { ArchNode } from '../../types.js';
import { wordsIn } from '../../words.js';

const objects = (list: unknown): JsonObject[] => (Array.isArray(list) ? list.filter(isObject) : []);
/** Those of its zones too. */
export const nodesIn = (owner: JsonObject): JsonObject[] => [...objects(owner.nodes), ...objects(owner.zones).flatMap(nodesIn)];

export interface ContentBox {
  node: ArchNode;
  /** The room of its content. */
  width: number;
}

/** The boxes of an architecture with a table or a meter, as they are measured in their drawing. */
export function contentBoxes(diagram: JsonObject): ContentBox[] {
  if (diagram.type !== 'architecture') return [];
  return wordsIn(langOf(diagram), () =>
    nodesIn(diagram).flatMap((o) => {
      const node = readArchNode(o);
      if (typeof o.id !== 'string' || (node.table === undefined && node.meter === undefined)) return [];
      const shown = worded(node);
      const { content } = archMetrics(shown, lateSubtitles(diagram).has(shown.id));
      return content ? [{ node: shown, width: content.width }] : [];
    }),
  );
}
