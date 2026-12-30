import { z } from 'zod';
import { Base, IconSchema, Id, LabelAtSchema, StatusSchema, TECH, TechKeySchema } from './common.js';
import { MessageDataShape } from './data.js';
import { AsShape, TransitionsShape } from './four.js';

/* ---------- Sequence ---------- */

export const ParticipantKindSchema = z.enum(['participant', 'actor', 'service', 'database', 'queue', 'external']);
export type ParticipantKind = z.infer<typeof ParticipantKindSchema>;

export const ParticipantSchema = z
  .object({
    id: Id,
    label: z.string().optional(),
    kind: ParticipantKindSchema.default('participant'),
    tech: TechKeySchema.optional(),
    icon: IconSchema.optional(),
    status: StatusSchema.optional(),
    ...AsShape,
  })
  .transform(({ tech, ...p }) => {
    const t = tech ? TECH.get(tech) : undefined;
    return { ...p, label: p.label ?? t?.title ?? p.id, icon: p.icon ?? t?.icon };
  });
export type Participant = z.infer<typeof ParticipantSchema>;

export const MessageKindSchema = z.enum(['sync', 'async', 'reply', 'create', 'destroy']);
export type MessageKind = z.infer<typeof MessageKindSchema>;

export const SeqBlockKindSchema = z.enum(['loop', 'alt', 'opt', 'par', 'critical', 'break']);
export type SeqBlockKind = z.infer<typeof SeqBlockKindSchema>;

export interface SeqMessage {
  from: string;
  to: string;
  label?: string;
  kind: MessageKind;
  activate?: boolean;
  deactivate?: boolean;
  status?: z.infer<typeof StatusSchema>;
  /** Where its label goes along the line, from its start (0) to its end (1); in the middle without it. */
  labelAt?: number;
  /** What it carries: the name of a body of the file. */
  body?: string;
}
export interface SeqNote {
  note: string;
  over: string[];
  side: 'over' | 'left' | 'right';
}
export interface SeqDivider {
  divider: string;
}
export interface SeqBlock {
  block: SeqBlockKind;
  label?: string;
  steps: SeqStep[];
  else: { label?: string; steps: SeqStep[] }[];
}
export type SeqStep = SeqMessage | SeqNote | SeqDivider | SeqBlock;

type SeqBlockInput = Omit<SeqBlock, 'steps' | 'else'> & { steps: SeqStepInput[]; else?: { label?: string; steps: SeqStepInput[] }[] };
type SeqStepInput = (Omit<SeqMessage, 'kind'> & { kind?: MessageKind }) | (Omit<SeqNote, 'side'> & { side?: SeqNote['side'] }) | SeqDivider | SeqBlockInput;

const MessageSchema = z.object({
  from: Id,
  to: Id,
  label: z.string().optional(),
  kind: MessageKindSchema.default('sync'),
  activate: z.boolean().optional(),
  deactivate: z.boolean().optional(),
  status: StatusSchema.optional(),
  labelAt: LabelAtSchema.optional(),
  ...MessageDataShape,
});
const NoteSchema = z.object({ note: z.string(), over: z.array(Id).min(1).max(2), side: z.enum(['over', 'left', 'right']).default('over') });
const DividerSchema = z.object({ divider: z.string() });

export const SeqStepSchema: z.ZodType<SeqStep, SeqStepInput> = z.lazy(() =>
  z.union([
    MessageSchema,
    NoteSchema,
    DividerSchema,
    z.object({
      block: SeqBlockKindSchema,
      label: z.string().optional(),
      steps: z.array(SeqStepSchema),
      else: z.array(z.object({ label: z.string().optional(), steps: z.array(SeqStepSchema) })).default([]),
    }),
  ]),
);

export const SequenceSpecSchema = Base.extend({
  type: z.literal('sequence'),
  ...TransitionsShape,
  participants: z.array(ParticipantSchema),
  steps: z.array(SeqStepSchema),
  autonumber: z.boolean().default(false),
});
export type SequenceSpec = z.infer<typeof SequenceSpecSchema>;
