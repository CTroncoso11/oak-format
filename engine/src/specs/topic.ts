import { z } from 'zod';
import { AnimateSchema } from '../motion/types.js';
import { Base } from './common.js';
import { TransitionsShape } from './four.js';
import { TopicShape, checkTopic } from './topic-shape.js';

export { TopicEventSchema, TopicGroupSchema } from './topic-shape.js';

/* ---------- Topic ---------- */

export const TopicSpecSchema = Base.safeExtend({
  type: z.literal('topic'),
  ...TransitionsShape,
  ...TopicShape,
  /** Its events are what moves, so an `animate` alone plays them. */
  animate: AnimateSchema.overwrite((animate) => ({ preset: 'scene' as const, ...animate })).optional(),
}).superRefine(checkTopic);
export type TopicSpec = z.infer<typeof TopicSpecSchema>;
