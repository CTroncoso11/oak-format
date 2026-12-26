import {
  ARCH_KINDS,
  ARCH_VARIANTS,
  BPMN_MARKERS,
  CLASS_KINDS,
  COLUMN_KEYS,
  COMPONENT_PORTS,
  ER_KINDS,
  FLOW_KINDS,
  STATE_KINDS,
} from '../model/kinds.js';
import { isObject, type Json, type JsonObject } from '../model/model.js';
import { effectsOf } from '../render/effects.js';
import { textStyleOf } from '../render/text-style.js';
import type { NodePaint } from '../specs/common.js';
import { DashSchema, EdgeLineSchema, EdgeWeightSchema, StatusSchema, type EdgeWeight, type Effects, type Status, type TextStyle } from '../specs/style.js';
import { withTech } from '../tech.js';
import type { ArchNode, ClassItem, ErEntity, FlowNode, StateNode } from '../types.js';
import { readBoxContent } from './arch-content.js';

/*
 * The nodes of a document as written, with what their size and their look depend on filled in as the schema does. The schema itself
 * needs the icon files, so the browser cannot load it.
 */

export const str = (v: Json | undefined): string | undefined => (typeof v === 'string' ? v : undefined);
export const num = (v: Json | undefined): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
export const bool = (v: Json | undefined): boolean => v === true;
const list = (v: Json | undefined): Json[] => (Array.isArray(v) ? v : []);
const strings = (v: Json | undefined): string[] => list(v).filter((x) => typeof x === 'string');
const oneOf = <T extends string>(values: readonly T[], v: Json | undefined): T | undefined => values.find((x) => x === v);
const status = (v: Json | undefined): Status | undefined => oneOf(StatusSchema.options, v);

const weight = (v: Json | undefined): EdgeWeight | undefined => EdgeWeightSchema.safeParse(v).data;

export const border = (o: JsonObject): Pick<NodePaint, 'line' | 'weight' | 'dash'> => ({ line: oneOf(EdgeLineSchema.options, o.line), weight: weight(o.weight), dash: DashSchema.safeParse(o.dash).data });

export const textStyle = (o: JsonObject): TextStyle => textStyleOf(o);

interface Common extends TextStyle, NodePaint, Effects {
  id: string;
  status: Status | undefined;
  w: number | undefined;
  h: number | undefined;
}

const common = (o: JsonObject): Common => ({ ...textStyle(o), ...effectsOf(o), id: str(o.id) ?? '', status: status(o.status), fill: str(o.fill), fillTo: str(o.fillTo), fillAngle: num(o.fillAngle), stroke: str(o.stroke), radius: num(o.radius), ...border(o), w: num(o.w), h: num(o.h) });

export function readFlowNode(o: JsonObject): FlowNode {
  const { title, icon } = withTech({ title: str(o.label), icon: str(o.icon) }, str(o.tech));
  return { ...common(o), kind: oneOf(FLOW_KINDS, o.kind) ?? 'action', label: title, icon, sub: str(o.sub), marker: oneOf(BPMN_MARKERS, o.marker) };
}

export function readArchNode(o: JsonObject): ArchNode {
  const words = withTech({ title: str(o.title), stereotype: str(o.stereotype), icon: str(o.icon) }, str(o.tech));
  return { ...common(o), ...words, kind: oneOf(ARCH_KINDS, o.kind), lines: strings(o.lines), variant: oneOf(ARCH_VARIANTS, o.variant) ?? 'default', box3d: bool(o.box3d), width: num(o.width), ...readBoxContent(o) };
}

export function readEntity(o: JsonObject): ErEntity {
  const columns = list(o.columns).filter(isObject).map((c) => ({ name: str(c.name) ?? '', type: str(c.type), key: oneOf(COLUMN_KEYS, c.key), nullable: bool(c.nullable), note: str(c.note) }));
  return { ...common(o), kind: oneOf(ER_KINDS, o.kind), label: str(o.label), stereotype: str(o.stereotype), columns };
}

export function readClass(o: JsonObject): ClassItem {
  return {
    ...common(o),
    kind: oneOf(CLASS_KINDS, o.kind),
    label: str(o.label),
    stereotype: str(o.stereotype),
    ports: oneOf(COMPONENT_PORTS, o.ports),
    attributes: strings(o.attributes),
    methods: strings(o.methods),
  };
}

/** A state without what it holds: the size of a composite comes from the layout. */
export function readState(o: JsonObject): StateNode {
  return { ...common(o), kind: oneOf(STATE_KINDS, o.kind) ?? 'state', label: str(o.label), entry: str(o.entry), exit: str(o.exit), do: str(o.do), states: [] };
}