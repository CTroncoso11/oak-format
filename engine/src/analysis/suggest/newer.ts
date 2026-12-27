import { GRAPH_KEYS, isGraphKind } from '../../model/graph-keys.js';
import type { JsonObject, JsonValue } from '../../dsl/values.js';
import { neededFormat } from '../../model/look/format.js';
import { hasLook, type Facts } from './facts.js';

/** The list of a diagram that has the things of each kind of line. */
function listOf(type: string, area: string): string | undefined {
  if (area === 'shape') return 'shapes';
  if (!isGraphKind(type)) return undefined;
  return area === 'edge' ? GRAPH_KEYS[type].edges : GRAPH_KEYS[type].nodes;
}

/** Whether an attribute with this value came with a format that a file without `format` does not have. */
export function isTooNew({ type, format }: Facts, area: string, key: string, value: JsonValue): boolean {
  const list = listOf(type, area);
  if (hasLook({ type, format }) || list === undefined) return false;
  const element: JsonObject = { id: 'a', kind: 'rect', [key]: value };
  return neededFormat({ type, [list]: [element] }) !== undefined;
}
