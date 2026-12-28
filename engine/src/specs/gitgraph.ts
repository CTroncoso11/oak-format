import { dslTexts } from '../i18n/dsl.js';
import { z } from 'zod';
import { Base, Id } from './common.js';
import { TransitionsShape } from './four.js';

/* ---------- Git graph ---------- */

export const CommitKindSchema = z.enum(['normal', 'highlight', 'reverse']);
export type CommitKind = z.infer<typeof CommitKindSchema>;

const Branch = z.string().min(1).regex(/^[\w./-]+$/, { error: () => dslTexts().spec.branchName });

export const GitActionSchema = z.discriminatedUnion('do', [
  z.object({ do: z.literal('commit'), id: Id.optional(), message: z.string().optional(), tag: z.string().optional(), kind: CommitKindSchema.default('normal') }),
  z.object({ do: z.literal('branch'), name: Branch }),
  z.object({ do: z.literal('checkout'), name: Branch }),
  z.object({ do: z.literal('merge'), name: Branch, id: Id.optional(), tag: z.string().optional() }),
  z.object({ do: z.literal('cherry-pick'), id: Id, tag: z.string().optional() }),
]);
export type GitAction = z.infer<typeof GitActionSchema>;

export const GitGraphSpecSchema = Base.extend({
  type: z.literal('gitgraph'),
  ...TransitionsShape,
  mainBranch: Branch.default('main'),
  actions: z.array(GitActionSchema),
});
export type GitGraphSpec = z.infer<typeof GitGraphSpecSchema>;
