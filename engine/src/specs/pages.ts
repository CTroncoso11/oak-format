import { z } from 'zod';
import { DiagramSpecSchema, type DiagramRefValue } from '../types.js';
import { Id, uniqueIds } from './common.js';
import { FourDefinitionsShape } from './four.js';

/* ---------- Multi-page document ---------- */

export const FileRefSchema = z.object({ file: z.string().min(1) });
export type FileRef = z.infer<typeof FileRefSchema>;

const isFileRef = (v: unknown): boolean => typeof v === 'object' && v !== null && 'file' in v && !('type' in v);

/** A diagram written inline or `{ file }` relative to the pages file; errors come from the branch that applies. */
export const PageDiagramSchema: z.ZodType<DiagramRefValue, unknown> = z.unknown().transform((value, ctx) => {
  const parsed = isFileRef(value) ? FileRefSchema.safeParse(value) : DiagramSpecSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  for (const issue of parsed.error.issues) ctx.addIssue({ ...issue });
  return z.NEVER;
});

export const PageSchema = z.object({
  id: Id,
  name: z.string().min(1),
  diagram: PageDiagramSchema,
});
export type Page = z.infer<typeof PageSchema>;

export const PagesSpecSchema = z.object({
  type: z.literal('pages'),
  title: z.string().optional(),
  ...FourDefinitionsShape,
  pages: z.array(PageSchema).min(1).superRefine(uniqueIds('repeatedPage')),
});
export type PagesSpec = z.infer<typeof PagesSpecSchema>;
export type PagesSpecInput = z.input<typeof PagesSpecSchema>;

export const isPagesInput = (data: unknown): boolean => typeof data === 'object' && data !== null && 'type' in data && data.type === 'pages';
