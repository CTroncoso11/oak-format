import { z } from 'zod';
import { STATE_KINDS, type StateKind } from '../model/kinds.js';
import { Base, EdgeKindSchema, EdgePathShape, EdgeStyleShape, EffectsShape, Id, NodePaintShape, NodeSizeShape, StackShape, PositionsSchema, StatusSchema, TextStyleShape, type Effects, type NodePaint, type NodeSize, type Stack, type TextStyle } from './common.js';
import type { Parts } from '../model/four/parts.js';
import { LineDataShape } from './data.js';
import { AsShape, StateTransitionsShape } from './four.js';

/* ---------- State machine ---------- */

export const StateKindSchema = z.enum(STATE_KINDS);
export type { StateKind };

export interface StateNode extends NodePaint, TextStyle, Stack, Effects, NodeSize {
  id: string;
  label?: string;
  kind: StateKind;
  entry?: string;
  exit?: string;
  do?: string;
  note?: string;
  status?: z.infer<typeof StatusSchema>;
  drawnParts?: Parts;
  states: StateNode[];
}
type StateNodeInput = Omit<StateNode, 'kind' | 'states'> & { kind?: StateKind; states?: StateNodeInput[] };

export const StateNodeSchema: z.ZodType<StateNode, StateNodeInput> = z.lazy(() =>
  z.object({
    id: Id,
    label: z.string().optional(),
    kind: StateKindSchema.default('state'),
    entry: z.string().optional(),
    exit: z.string().optional(),
    do: z.string().optional(),
    note: z.string().optional(),
    status: StatusSchema.optional(),
    ...AsShape,
    ...NodePaintShape,
    ...NodeSizeShape,
    ...StackShape,
    ...EffectsShape,
    ...TextStyleShape,
    states: z.array(StateNodeSchema).default([]),
  }),
);

export const TransitionSchema = z.object({
  from: Id,
  to: Id,
  label: z.string().optional(),
  kind: EdgeKindSchema.default('flow'),
  ...EdgeStyleShape,
  ...EdgePathShape,
  ...LineDataShape,
});
export type Transition = z.infer<typeof TransitionSchema>;

export const StateSpecSchema = Base.extend({
  type: z.literal('state'),
  ...StateTransitionsShape,
  states: z.array(StateNodeSchema),
  transitions: z.array(TransitionSchema).default([]),
  positions: PositionsSchema.optional(),
});
export type StateSpec = z.infer<typeof StateSpecSchema>;
