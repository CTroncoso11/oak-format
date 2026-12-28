import { dslTexts } from '../i18n/dsl.js';
import { z } from 'zod';
import { COLUMN_KEYS, ER_CARDINALITIES, ER_KINDS } from '../model/kinds.js';
import { DEFAULT_FROM_CARD, DEFAULT_TO_CARD } from '../model/er/keys.js';
import { Base, EdgePathShape, EffectsShape, Id, NodePaintShape, NodeSizeShape, StackShape, PositionsSchema, RelationLookShape, StatusSchema, TextStyleShape } from './common.js';
import { EdgeMotionShape, EdgeRouteSchema } from './style.js';
import { AsShape, TransitionsShape } from './four.js';

/* ---------- Entity–relationship ---------- */

export const ColumnKeySchema = z.enum(COLUMN_KEYS);
export type { ColumnKey } from '../model/kinds.js';

export const ErColumnSchema = z.object({
  name: z.string().min(1),
  type: z.string().optional(),
  key: ColumnKeySchema.optional(),
  nullable: z.boolean().optional(),
  note: z.string().optional(),
});
export type ErColumn = z.infer<typeof ErColumnSchema>;

export const ErKindSchema = z.enum(ER_KINDS);
export type { ErKind } from '../model/kinds.js';

export const ErEntitySchema = z.object({
  id: Id,
  kind: ErKindSchema.optional(),
  label: z.string().optional(),
  /** What a view or a routine says it is; its kind when absent. */
  stereotype: z.string().optional(),
  columns: z.array(ErColumnSchema).default([]),
  status: StatusSchema.optional(),
  ...AsShape,
  ...NodePaintShape,
  ...NodeSizeShape,
  ...StackShape,
  ...EffectsShape,
  ...TextStyleShape,
});
export type ErEntity = z.infer<typeof ErEntitySchema>;

/** Crow's-foot ends: exactly one, zero or one, one or many, zero or many, none. */
export const CardinalitySchema = z.enum(ER_CARDINALITIES);
export type { Cardinality } from '../model/kinds.js';

export const ErRelationSchema = z
  .object({
    from: Id,
    to: Id,
    label: z.string().optional(),
    route: EdgeRouteSchema.optional(),
    fromCard: CardinalitySchema.default(DEFAULT_FROM_CARD),
    toCard: CardinalitySchema.default(DEFAULT_TO_CARD),
    identifying: z.boolean().default(false),
    fromColumns: z.array(z.string()).optional(),
    toColumns: z.array(z.string()).optional(),
    status: StatusSchema.optional(),
    ...RelationLookShape,
    ...EdgeMotionShape,
    ...EdgePathShape,
  })
  .refine(
    (rel) => {
      if (rel.fromColumns === undefined && rel.toColumns === undefined) return true;
      if (rel.fromColumns === undefined || rel.toColumns === undefined) return false;
      return rel.fromColumns.length > 0 && rel.fromColumns.length === rel.toColumns.length;
    },
    { error: () => dslTexts().spec.erColumns },
  );
export type ErRelation = z.infer<typeof ErRelationSchema>;

export const ErSpecSchema = Base.extend({
  type: z.literal('er'),
  ...TransitionsShape,
  entities: z.array(ErEntitySchema),
  relations: z.array(ErRelationSchema).default([]),
  positions: PositionsSchema.optional(),
});
export type ErSpec = z.infer<typeof ErSpecSchema>;
