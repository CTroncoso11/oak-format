import { catalogEntryOf, catalogFor, fallbackEntry, type CatalogEntry } from '../model/catalog.js';
import type { ClassKind, GeometryParams, ShapeGeometry } from '../model/kinds.js';
import type { JsonObject } from '../model/model.js';
import { ROWS_RADIUS } from '../render/geometry/paths.js';
import { geometryParams } from '../render/shape-geometry.js';
import { layoutLabelStack, type FittedLabel, type LabelBlock } from '../render/text-fit.js';
import { SHAPE_TEXT, headerInk, lineHeight, textLook, type TextLook } from '../render/text-style.js';
import { measure, snap, wrap } from '../text.js';
import type { ClassItem } from '../types.js';
import { cornersField, fitEntry, labelBlock, roundedAs, roundedFigure, type Rounded } from './fit.js';
import { showTag, tagWidth } from './tag.js';

export const PAD = 10;
const MIN_W = 160;
export const LINE = 15;
const VIS_W = 11;
export const NAME = { size: 12.5, weight: 700 } as const;
export const STEREO = { size: 11 } as const;
export const MEMBER = { size: 10 } as const;

export type BoxKind = 'class' | 'abstract' | 'interface' | 'enum';
export type Visibility = '+' | '-' | '#' | '~';

const isVisibility = (c: string | undefined): c is Visibility => c === '+' || c === '-' || c === '#' || c === '~';

export interface Member {
  vis?: Visibility;
  name: string;
  rest: string;
  isStatic: boolean;
  isAbstract: boolean;
}

/** Accepts Mermaid-style suffixes: `$` static (underlined), `*` abstract (italic). */
export function parseMember(raw: string): Member {
  let s = raw.trim();
  const isStatic = s.endsWith('$');
  const isAbstract = s.endsWith('*');
  if (isStatic || isAbstract) s = s.slice(0, -1).trimEnd();
  const first = s[0];
  const vis = isVisibility(first) ? first : undefined;
  if (vis) s = s.slice(1).trimStart();
  const cut = s.search(/[(:]/);
  return cut <= 0 ? { vis, name: s, rest: '', isStatic, isAbstract } : { vis, name: s.slice(0, cut), rest: s.slice(cut), isStatic, isAbstract };
}

export function classKind(stereotype: string | undefined): BoxKind {
  const s = (stereotype ?? '').replace(/[«»<>]/g, '').trim().toLowerCase();
  if (/^(interface|interfaz)$/.test(s)) return 'interface';
  if (/^(abstract|abstracta|abstracto)$/.test(s)) return 'abstract';
  if (/^(enum|enumeration|enumeración|enumeracion)$/.test(s)) return 'enum';
  return 'class';
}

type LabelShape = Exclude<ClassKind, 'class' | 'object'>;
const isLabelShape = (kind: ClassItem['kind']): kind is LabelShape => kind !== undefined && kind !== 'class' && kind !== 'object';

const CLASS_ENTRIES = new Map<string, CatalogEntry>();
for (const entry of catalogFor('class')) {
  if (typeof entry.match.kind === 'string') CLASS_ENTRIES.set(entry.match.kind, entry);
}

function labelEntry(kind: LabelShape): CatalogEntry {
  return CLASS_ENTRIES.get(kind) ?? fallbackEntry('class', kind);
}

const STACKED_LABEL_KINDS: ReadonlySet<string> = new Set(['artifact', 'device', 'execution-environment']);

const formatStereotype = (raw: string | undefined): string | undefined => {
  const s = (raw ?? '').trim();
  if (!s) return undefined;
  const inner = s.replace(/^[«<]+/, '').replace(/[»>]+$/, '').trim();
  return inner ? `«${inner}»` : undefined;
};

const stereotypeOf = (c: ClassItem, entry?: CatalogEntry): string | undefined =>
  formatStereotype(c.stereotype) ?? formatStereotype(entry?.text?.stereotype ?? (CLASS_ENTRIES.get(String(c.kind ?? ''))?.text?.stereotype));

interface LabelMetrics extends Rounded {
  geom: ShapeGeometry;
  params: GeometryParams;
  blocks: LabelBlock[];
  fit: FittedLabel;
}

export interface ClassMetrics extends Rounded {
  width: number;
  height: number;
  head: number;
  attrH: number;
  methH: number;
  kind: BoxKind;
  title: string;
  stereo?: string;
  titleLines: string[];
  stereoLines: string[];
  attrs: Member[];
  meths: Member[];
  indent: number;
  object?: boolean;
  label?: LabelMetrics;
}

const compartment = (n: number): number => (n > 0 ? 10 + n * LINE : 12);
const memberWidth = (m: Member): number => measure(m.name + m.rest, MEMBER);

export const classLook = (c: ClassItem): TextLook => textLook(c, NAME.size, headerInk(c));

const widest = (lines: readonly string[], style: Parameters<typeof measure>[1]): number => Math.max(0, ...lines.map((l) => measure(l, style)));

export function classMetrics(c: ClassItem): ClassMetrics {
  const title = c.label ?? c.id;
  if (isLabelShape(c.kind)) {
    const matchObj: JsonObject = { id: c.id, kind: c.kind };
    if (c.stereotype !== undefined) matchObj.stereotype = c.stereotype;
    if (c.ports !== undefined) matchObj.ports = c.ports;
    const entry = catalogEntryOf('class', matchObj) ?? labelEntry(c.kind);
    const geom = entry.geometry;
    const params = geometryParams(entry, { ...cornersField(c), ...(c.ports !== undefined ? { ports: c.ports } : {}) });
    const stereo = stereotypeOf(c, entry);
    const tl = textLook(c, SHAPE_TEXT.size);
    const stacked = STACKED_LABEL_KINDS.has(c.kind) || stereo !== undefined;
    let blocks: LabelBlock[];
    if (stacked) {
      blocks = layoutLabelStack('uml', { stereotype: stereo, title, italic: entry.text?.italic }, tl);
    } else {
      blocks = [labelBlock(title, tl, `t-lbl${entry.text?.italic ? ' cls-italic' : ''}${entry.text?.underline ? ' cls-static' : ''}`)];
    }
    const fit = fitEntry(entry, params, blocks, c);
    return {
      width: fit.size.w,
      height: fit.size.h,
      head: 0,
      attrH: 0,
      methH: 0,
      kind: 'class',
      title,
      stereo,
      titleLines: [],
      stereoLines: [],
      attrs: [],
      meths: [],
      indent: 0,
      label: { geom, params, blocks, fit, ...roundedFigure(c, geom, fit) },
    };
  }
  const tl = classLook(c);
  const name = tl.measure(NAME);
  const stereoStyle = tl.measure(STEREO);
  const k = tl.k;
  const boxEntry = catalogEntryOf('class', c);
  const floor = { w: Math.max(MIN_W, boxEntry?.size.w ?? 0), h: boxEntry?.size.h ?? 0 };
  const stereo = stereotypeOf(c, boxEntry);
  const object = c.kind === 'object';
  const attrs = c.attributes.map(parseMember);
  const meths = object ? [] : c.methods.map(parseMember);
  const indent = [...attrs, ...meths].some((m) => m.vis) ? VIS_W : 0;
  const tagW = showTag(c.status) ? tagWidth(c.status) + 8 : 0;
  let titleLines: string[];
  let stereoLines: string[];
  let width: number;
  if (c.w !== undefined) {
    const avail = Math.max(1, Math.max(c.w, floor.w) - PAD * 2 - 2 * tagW);
    titleLines = wrap(title, avail, name);
    stereoLines = stereo ? wrap(stereo, avail, stereoStyle) : [];
    const natural = Math.max(
      widest(titleLines, name) + 2 * tagW,
      widest(stereoLines, stereoStyle) + 2 * tagW,
      ...[...attrs, ...meths].map((m) => indent + memberWidth(m)),
    );
    width = Math.max(floor.w, c.w, snap(natural + PAD * 2));
  } else {
    const natural = Math.max(
      measure(title, name) + 2 * tagW,
      stereo ? measure(stereo, stereoStyle) + 2 * tagW : 0,
      ...[...attrs, ...meths].map((m) => indent + memberWidth(m)),
    );
    width = Math.max(floor.w, snap(natural + PAD * 2));
    titleLines = [title];
    stereoLines = stereo ? [stereo] : [];
  }
  const head = 8 + stereoLines.length * lineHeight(STEREO.size * k) + titleLines.length * lineHeight(NAME.size * k) + 7;
  const attrH = compartment(attrs.length);
  const methH = object ? 0 : compartment(meths.length);
  const height = Math.max(head + attrH + methH, c.h ?? 0);
  return {
    width,
    height,
    head,
    attrH,
    methH,
    kind: object ? 'class' : classKind(c.stereotype),
    title,
    stereo,
    titleLines,
    stereoLines,
    attrs,
    meths,
    indent,
    ...(object ? { object: true } : {}),
    ...roundedAs(c, { width, height }, ROWS_RADIUS),
  };
}
