import { isObject, type Json, type JsonObject } from '../model.js';
import { jsonList } from '../read-json.js';

export interface PlacedMessage {
  element: JsonObject;
  path: (string | number)[];
}

/** The messages of a sequence, also those inside its blocks, in the order of the file. */
export function messagesIn(owner: JsonObject, path: PlacedMessage['path'] = []): PlacedMessage[] {
  return jsonList(owner.steps).flatMap((step, i): PlacedMessage[] => {
    if (!isObject(step)) return [];
    const at = [...path, 'steps', i];
    if (typeof step.from === 'string' && typeof step.to === 'string') return [{ element: step, path: at }];
    return [...messagesIn(step, at), ...jsonList(step.else).flatMap((other, k) => (isObject(other) ? messagesIn(other, [...at, 'else', k]) : []))];
  });
}
