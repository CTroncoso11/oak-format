import { partsTexts } from '../../i18n/parts.js';
import { isHexColor, LOOK_NAME } from '../../specs/color.js';
import { suggest } from '../../suggest.js';
import { boxOfRow } from '../data/endpoint-names.js';
import { problem, type LookProblem } from '../look/rules.js';
import { isBetween, isPackageRef } from '../look/table.js';
import { isObject, type Json, type JsonObject } from '../model.js';

/*
 * What came with `format 6`: a template says what is inside its boxes, and where. A part sticks to one of nine places of the box, so
 * it keeps it when the box grows. A port is a part on the border, where a connection ends: `payments.sql -> db`.
 */

export const PART_KINDS = ['text', 'icon', 'figure', 'line', 'status', 'port'] as const;
export type TemplatePartKind = (typeof PART_KINDS)[number];
export const PART_PLACES = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const;
export type PartPlace = (typeof PART_PLACES)[number];
export const PORT_SIDES = ['left', 'right', 'top', 'bottom'] as const;
export type PortSide = (typeof PORT_SIDES)[number];
export const PART_STATES = ['ok', 'warn', 'error', 'off'] as const;
export type PartState = (typeof PART_STATES)[number];
export const PART_FIGURES = ['rect', 'pill', 'circle'] as const;

export const PARTS_MAX = 24;
export const PORTS_MAX = 16;
const TEXT_MAX = 500;
const FAR = 2000;

/** Without a field of its own, the part `title` writes the name of the box, `sub` its second line, and `icon` draws its icon. */
export const OWN_PARTS = ['title', 'sub', 'icon'] as const;

export type Part = {
  kind: TemplatePartKind;
  at?: PartPlace;
  /** From the place to the part, always inwards; from the middle, to the right and down. */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  color?: string;
  fill?: string;
  stroke?: string;
  radius?: number;
  /** The text of a box that says none. */
  label?: string;
  /** What is seen only while the element is designed. */
  sample?: string;
  size?: number;
  bold?: boolean;
  maxLines?: number;
  icon?: string;
  figure?: (typeof PART_FIGURES)[number];
  vertical?: boolean;
  state?: PartState;
  side?: PortSide;
  /** Along the side, from 0 to 1. */
  along?: number;
  /** Parts with the same one move together in the editor. */
  group?: string;
};
export type Parts = Record<string, Part>;

type Check = (key: string, value: unknown) => string | undefined;
const oneOf = (values: readonly string[]): Check => (key, v) => (typeof v === 'string' && values.includes(v) ? undefined : partsTexts().oneOf(key, values));
const number = (min: number, max: number): Check => (key, v) => (typeof v === 'number' && isBetween(min, max, v) ? undefined : partsTexts().number(key, min, max));
const words: Check = (key, v) => (typeof v === 'string' && v.length <= TEXT_MAX ? undefined : partsTexts().text(key, TEXT_MAX));
const paint: Check = (key, v) => (typeof v === 'string' && (isHexColor(v) || LOOK_NAME.test(v) || isPackageRef(v)) ? undefined : partsTexts().color(key));
const yesNo: Check = (key, v) => (typeof v === 'boolean' ? undefined : partsTexts().oneOf(key, ['true', 'false']));

const LENGTH = number(1, FAR);
const label: Check = (key, v) => (typeof v === 'string' && LOOK_NAME.test(v) ? undefined : partsTexts().group(key));
const PLACE = { group: label, at: oneOf(PART_PLACES), x: number(-FAR, FAR), y: number(-FAR, FAR) };

/** The fields of each kind, in the order in which they are written. */
export const PART_FIELDS: Readonly<Record<TemplatePartKind, Readonly<Record<string, Check>>>> = {
  text: { ...PLACE, w: LENGTH, size: number(6, 96), bold: yesNo, maxLines: number(1, 8), color: paint, fill: paint, radius: number(0, 999), label: words, sample: words },
  icon: { ...PLACE, size: number(6, 256), icon: words, color: paint, fill: paint, radius: number(0, 999) },
  figure: { ...PLACE, w: LENGTH, h: LENGTH, figure: oneOf(PART_FIGURES), fill: paint, stroke: paint, radius: number(0, 999) },
  line: { ...PLACE, w: LENGTH, h: LENGTH, vertical: yesNo, color: paint, size: number(0.5, 12) },
  status: { ...PLACE, size: number(4, 64), state: oneOf(PART_STATES) },
  port: { side: oneOf(PORT_SIDES), along: number(0, 1), color: paint, label: words },
};
export const PART_PAINTS = ['color', 'fill', 'stroke'] as const;

const isKind = (v: unknown): v is TemplatePartKind => PART_KINDS.some((kind) => kind === v);

function partProblems(part: unknown, isWhole: boolean): LookProblem[] {
  if (!isObject(part)) return problem([], partsTexts().notRecord);
  const { kind, ...fields } = part;
  if (kind === undefined && !isWhole) return [];
  if (!isKind(kind)) return problem(['kind'], partsTexts().oneOf('kind', PART_KINDS));
  const checks = PART_FIELDS[kind];
  return Object.entries(fields).flatMap(([key, value]) => (value === undefined ? [] : problem([key], Object.hasOwn(checks, key) ? checks[key]?.(key, value) : partsTexts().unknownField(key, kind, suggest(key, Object.keys(checks))))));
}

/** The parts of a template (`isWhole`), or those that a box fills. */
export function partsProblems(parts: unknown, isWhole = true): LookProblem[] {
  if (!isObject(parts)) return problem([], partsTexts().notRecord);
  const entries = Object.entries(parts);
  const ports = entries.filter(([, part]) => isObject(part) && part.kind === 'port').length;
  return [
    ...problem([], entries.length - ports > PARTS_MAX ? partsTexts().tooManyParts(PARTS_MAX) : ports > PORTS_MAX ? partsTexts().tooManyPorts(PORTS_MAX) : undefined),
    ...entries.flatMap(([name, part]) => {
      if (!LOOK_NAME.test(name)) return problem([name], partsTexts().badName(name));
      if (!isWhole && !isObject(part)) return problem([name], (typeof part === 'string' && part.length <= TEXT_MAX) || Number.isFinite(part) ? undefined : partsTexts().boxValue);
      return partProblems(part, isWhole).map(({ path, message }) => ({ path: [name, ...path], message }));
    }),
  ];
}

export const isParts = (v: unknown): v is Parts => isObject(v) && partsProblems(v).length === 0;

/** The names of the parts that a box can fill. */
export const fillable = (parts: Json | undefined): string[] => (isObject(parts) ? Object.entries(parts).flatMap(([name, part]) => (isObject(part) && (part.kind === 'text' || part.kind === 'icon' || part.kind === 'status') ? [name] : [])) : []);

const FILLED: Readonly<Partial<Record<string, 'label' | 'icon' | 'state'>>> = { text: 'label', icon: 'icon', status: 'state' };

function filled(part: JsonObject, value: Json): JsonObject {
  if (isObject(value)) return { ...part, ...value };
  const key = typeof part.kind === 'string' ? FILLED[part.kind] : undefined;
  if (key === undefined || (typeof value !== 'string' && typeof value !== 'number')) return part;
  // A state that nobody knows leaves the one of the template.
  if (key === 'state' && !PART_STATES.some((state) => state === value)) return part;
  return { ...part, [key]: String(value) };
}

/** The parts under others: those of a template over the one that it is based on, or what a box writes over its template. */
export function overParts(under: Json | undefined, own: Json | undefined): JsonObject | undefined {
  const base = isObject(under) ? under : {};
  if (!isObject(own)) return isObject(under) ? under : undefined;
  const out: JsonObject = { ...base };
  for (const [name, value] of Object.entries(own)) {
    const part = Object.hasOwn(base, name) ? base[name] : undefined;
    if (isObject(part)) out[name] = filled(part, value);
    else if (isObject(value) && value.kind !== undefined) out[name] = value;
  }
  return out;
}

/** Each port with its place along its side: those that say none share it evenly. */
export function portsOf(parts: Json | undefined): Map<string, { side: PortSide; along: number }> {
  if (!isObject(parts)) return new Map();
  const ports = Object.entries(parts).flatMap(([name, part]) => {
    if (!isObject(part) || part.kind !== 'port') return [];
    const side = PORT_SIDES.find((one) => one === part.side) ?? 'right';
    return [{ name, side, along: typeof part.along === 'number' ? Math.min(1, Math.max(0, part.along)) : undefined }];
  });
  return new Map(
    ports.map(({ name, side, along }) => {
      const free = ports.filter((port) => port.side === side && port.along === undefined);
      return [name, { side, along: along ?? (free.findIndex((port) => port.name === name) + 1) / (free.length + 1) }];
    }),
  );
}

/** The box and the port that the end of a connection names. The id of a box can have dots, so a box with that whole name wins. */
export function portEnd(end: Json | undefined, partsOf: (box: string) => Json | undefined, isBox: (id: string) => boolean): { box: string; name: string; port?: { side: PortSide; along: number } } | undefined {
  if (typeof end !== 'string' || isBox(end)) return undefined;
  const box = boxOfRow(end);
  if (box === '' || !isBox(box)) return undefined;
  const name = end.slice(box.length + 1);
  const port = portsOf(partsOf(box)).get(name);
  return { box, name, ...(port ? { port } : {}) };
}
