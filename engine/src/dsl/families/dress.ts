import { BACK_MOTIONS, FIGURES, FONTS, PATTERNS, TITLE_CASES, TITLE_PLACES } from '../../model/kinds.js';
import { isNewLookKey, lookKeys, type DressRole } from '../../model/look/table.js';
import { FORMAT_FIVE } from '../../model/look/rules.js';
import type { FieldKind, FieldTable } from '../values.js';
import { MOTION_FIELDS, PAINT_FIELDS, STROKE_FIELDS, TEXT_FIELDS } from './shared.js';

/* How the look of a piece is written since `format 5`, in the brackets of any line that draws something. */

/** What came with `format 5`, in the order it is written. */
export const NEW_LOOK_FIELDS: FieldTable = {
  figure: { enum: FIGURES, yields: true },
  iconColor: 'str',
  iconFill: 'str',
  subColor: 'str',
  titleFill: 'str',
  titleCase: { enum: TITLE_CASES, yields: true },
  titlePlace: { enum: TITLE_PLACES, yields: true },
  glow: 'num',
  glowColor: 'str',
  rotate: 'num',
  scale: 'num',
  shiftX: 'num',
  shiftY: 'num',
  corner: 'num',
  labelFill: 'str',
  labelStroke: 'str',
  labelColor: 'str',
  labelFont: { enum: FONTS, yields: true },
  labelSize: 'num',
  pattern: { enum: PATTERNS, yields: true },
  patternColor: 'str',
  patternSize: 'num',
  patternMotion: { enum: BACK_MOTIONS, yields: true },
  aura: 'str',
  auraTo: 'str',
  auraMotion: { enum: BACK_MOTIONS, yields: true },
  pad: 'num',
  accent: 'str',
  surface: 'str',
  series: 'strs',
};

/** A bare word belongs first to the fields that the type already had: `note [left]` says its side. */
const yielding = (kind: FieldKind): FieldKind => (typeof kind === 'object' ? { ...kind, yields: true } : kind);
const FIELDS: FieldTable = Object.fromEntries(Object.entries({ ...PAINT_FIELDS, color: 'str', ...TEXT_FIELDS, ...STROKE_FIELDS, ...MOTION_FIELDS, ...NEW_LOOK_FIELDS } satisfies FieldTable).map(([key, kind]) => [key, yielding(kind)]));

const known = new WeakMap<FieldTable, Map<DressRole, FieldTable>>();

/** The table of a line with the look that its element takes; its own fields go first and win. */
function dressed(table: FieldTable, role: DressRole): FieldTable {
  const byRole = known.get(table) ?? new Map<DressRole, FieldTable>();
  known.set(table, byRole);
  const found = byRole.get(role);
  if (found) return found;
  const isWhole = role === 'zone' || role === 'piece' || role === 'link';
  const keys = isWhole ? ['class', ...lookKeys(role)] : lookKeys(role).filter(isNewLookKey);
  const added = Object.entries(FIELDS).filter(([key]) => keys.includes(key) && !Object.hasOwn(table, key));
  const whole = { ...table, ...Object.fromEntries(added) };
  byRole.set(role, whole);
  return whole;
}

export const withLook = (table: FieldTable, role: DressRole, format: number): FieldTable => (format >= FORMAT_FIVE ? dressed(table, role) : table);
/** What a line would take with `format 5`. */
export const isLookOf = (table: FieldTable, role: DressRole, key: string): boolean => !Object.hasOwn(table, key) && Object.hasOwn(dressed(table, role), key);
