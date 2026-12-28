import { z } from 'zod';
import { CLASS_KINDS, COMPONENT_PORTS, type ClassKind, type ClassRelationKind } from '../model/kinds.js';
import { Base, EdgePathShape, EffectsShape, Id, NodePaintShape, NodeSizeShape, StackShape, PositionsSchema, RelationLookShape, StatusSchema, TextStyleShape } from './common.js';
import { ClassRelationKindSchema, EdgeMotionShape, EdgeRouteSchema } from './style.js';
import { AsShape, TransitionsShape } from './four.js';

/* ---------- UML class ---------- */

export const ClassKindSchema = z.enum(CLASS_KINDS);
export type { ClassKind };

export const ClassItemSchema = z.object({
  id: Id,
  kind: ClassKindSchema.optional(),
  label: z.string().optional(),
  stereotype: z.string().optional(),
  ports: z.enum(COMPONENT_PORTS).optional(),
  attributes: z.array(z.string()).default([]),
  methods: z.array(z.string()).default([]),
  status: StatusSchema.optional(),
  ...AsShape,
  ...NodePaintShape,
  ...NodeSizeShape,
  ...StackShape,
  ...EffectsShape,
  ...TextStyleShape,
});
export type ClassItem = z.infer<typeof ClassItemSchema>;

export { ClassRelationKindSchema };
export type { ClassRelationKind };

export const ClassRelationSchema = z.object({
  from: Id,
  to: Id,
  kind: ClassRelationKindSchema.default('association'),
  label: z.string().optional(),
  route: EdgeRouteSchema.optional(),
  fromCard: z.string().optional(),
  toCard: z.string().optional(),
  fromRole: z.string().optional(),
  toRole: z.string().optional(),
  ...RelationLookShape,
  ...EdgeMotionShape,
  ...EdgePathShape,
});
export type ClassRelation = z.infer<typeof ClassRelationSchema>;

export const NamespaceSchema = z.object({ id: Id, title: z.string(), classes: z.array(Id) });
export type Namespace = z.infer<typeof NamespaceSchema>;

export const ClassSpecSchema = Base.extend({
  type: z.literal('class'),
  ...TransitionsShape,
  classes: z.array(ClassItemSchema),
  relations: z.array(ClassRelationSchema).default([]),
  namespaces: z.array(NamespaceSchema).optional(),
  positions: PositionsSchema.optional(),
});
export type ClassSpec = z.infer<typeof ClassSpecSchema>;
