import type { Size } from '../model/edit/placement.js';
import { GRAPHS, isGraphKind, type Placement } from '../model/graph.js';
import { lookAlone, type ResolvedDoc } from '../model/look/resolve.js';
import { isObject, type JsonObject, type PaletteItem, type VisualKind } from '../model/model.js';
import { findNode } from '../model/ops.js';
import { lateSubtitles } from '../model/scene/late-subtitles.js';
import type { Definitions } from '../specs/look.js';
import { wordsIn } from '../words.js';
import type { DrawLang } from '../model/kinds.js';
import type { ArchNode, ClassItem, ErEntity, FlowNode, StateNode } from '../types.js';
import { archMetrics, worded, type ArchMetrics } from './arch.js';
import { classMetrics, type ClassMetrics } from './class.js';
import { erMetrics, type EntityMetrics } from './er.js';
import { flowMetrics, type FlowMetrics } from './flow.js';
import { readArchNode, readClass, readEntity, readFlowNode, readState } from './read.js';
import { stateMetrics, type StateMetrics } from './state.js';

/*
 * The size of a node, for whoever needs it before there is a drawing: the canvas, to show a new node at once, and the
 * commands, to centre it. The renderers measure with the same functions, so all of them say the same.
 */

const across = (doc: JsonObject): boolean => (doc.direction ?? 'right') === 'right';

function fanOf(doc: JsonObject, id: string): number {
  const transitions = Array.isArray(doc.transitions) ? doc.transitions.filter(isObject) : [];
  return Math.max(transitions.filter((t) => t.to === id).length, transitions.filter((t) => t.from === id).length);
}

/** A node as it is written, read and measured. */
export type Measured =
  | { kind: 'flow'; node: FlowNode; metrics: FlowMetrics }
  | { kind: 'architecture'; node: ArchNode; metrics: ArchMetrics }
  | { kind: 'er'; node: ErEntity; metrics: EntityMetrics }
  | { kind: 'class'; node: ClassItem; metrics: ClassMetrics }
  | { kind: 'state'; node: StateNode; metrics: StateMetrics };

export function measureNode(kind: VisualKind, doc: ResolvedDoc, obj: JsonObject): Measured {
  switch (kind) {
    case 'flow': {
      const node = readFlowNode(obj);
      return { kind, node, metrics: flowMetrics(node, across(doc)) };
    }
    case 'architecture': {
      const node = worded(readArchNode(obj));
      return { kind, node, metrics: archMetrics(node, lateSubtitles(doc).has(node.id)) };
    }
    case 'er': {
      const node = readEntity(obj);
      return { kind, node, metrics: erMetrics(node) };
    }
    case 'class': {
      const node = readClass(obj);
      return { kind, node, metrics: classMetrics(node) };
    }
    case 'state': {
      const node = readState(obj);
      return { kind, node, metrics: stateMetrics(node, across(doc), fanOf(doc, node.id)) };
    }
  }
}

export const langOf = (doc: JsonObject): DrawLang => (doc.lang === 'en' ? 'en' : 'es');

/** In whole units, as the layout gives it. */
export const sizeOf = (m: { width: number; height: number }): Size => ({ w: Math.round(m.width), h: Math.round(m.height) });

export const docKind = (doc: JsonObject): VisualKind | undefined => {
  const kind = typeof doc.type === 'string' ? doc.type : undefined;
  return isGraphKind(kind) ? kind : undefined;
};

/** Size a node of this document is drawn at; none when it does not have the node. */
export function nodeSize(doc: ResolvedDoc, id: string): Size | undefined {
  const kind = docKind(doc);
  const node = kind && findNode(doc, id);
  if (!node) return undefined;
  return wordsIn(langOf(doc), () => sizeOf(measureNode(kind, doc, node).metrics));
}

/** Size of the node that a placement will add to this document, or of the first one inside a composite; none for a zone. */
export function placedSize(doc: JsonObject, made: Placement, shared?: Definitions): Size | undefined {
  const kind = docKind(doc);
  const list = kind && (made.into === 'zone' ? GRAPHS[kind].zones : GRAPHS[kind].nodes);
  return list === undefined || made.corner ? undefined : nodeSize(lookAlone(doc, list, made.obj, shared), made.pin);
}

/** Size of the node an item of the palette would create here; none when it creates a zone, a free shape or nothing. */
export function itemSize(doc: JsonObject, item: PaletteItem, shared?: Definitions): Size | undefined {
  const kind = docKind(doc);
  const made = kind && GRAPHS[kind].place(item, new Set());
  return made?.into === 'node' && made.pin === made.obj.id ? placedSize(doc, made, shared) : undefined;
}