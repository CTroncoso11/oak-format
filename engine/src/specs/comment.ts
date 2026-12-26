import { z } from 'zod';
import { dslTexts } from '../i18n/dsl.js';
import { Id } from './id.js';

const DateTime = z.string().datetime({ offset: true, local: true, error: () => dslTexts().spec.dateTime });

export const CommentReplySchema = z.object({
  by: z.string().optional(),
  at: DateTime.optional(),
  text: z.string(),
});
export type CommentReply = z.infer<typeof CommentReplySchema>;

export const CommentSchema = z.object({
  id: Id,
  x: z.number(),
  y: z.number(),
  on: Id.optional(),
  by: z.string().optional(),
  at: DateTime.optional(),
  text: z.string(),
  resolved: z.boolean().default(false),
  replies: z.array(CommentReplySchema).default([]),
});
export type Comment = z.infer<typeof CommentSchema>;
