import { z } from 'zod';
import { dslTexts } from '../i18n/dsl.js';
import { Base, IconSchema, NodeSizeShape, StatusSchema, TECH, TechKeySchema } from './common.js';
import { TransitionsShape } from './four.js';

/* ---------- Mind map ---------- */

export interface MindNode {
  label: string;
  icon?: string;
  note?: string;
  status?: z.infer<typeof StatusSchema>;
  w?: number;
  h?: number;
  children: MindNode[];
}
export type MindNodeInput = {
  label?: string;
  tech?: string;
  icon?: string;
  note?: string;
  status?: MindNode['status'];
  w?: number;
  h?: number;
  children?: MindNodeInput[];
};

export const MindNodeSchema: z.ZodType<MindNode, MindNodeInput> = z.lazy(() =>
  z
    .object(
      {
        label: z.string().optional(),
        tech: TechKeySchema.optional(),
        icon: IconSchema.optional(),
        note: z.string().optional(),
        status: StatusSchema.optional(),
        ...NodeSizeShape,
        children: z.array(MindNodeSchema).default([]),
      },
      { error: ({ input }) => (input === undefined ? dslTexts().spec.missingRoot : undefined) },
    )
    .transform(({ tech, ...n }) => {
      const t = tech ? TECH.get(tech) : undefined;
      return { ...n, label: n.label ?? t?.title ?? '', icon: n.icon ?? t?.icon };
    }),
);

export const MindmapLayoutSchema = z.enum(['both', 'right']);

export const MindmapSpecSchema = Base.extend({
  type: z.literal('mindmap'),
  ...TransitionsShape,
  root: MindNodeSchema,
  layout: MindmapLayoutSchema.default('both'),
});
export type MindmapSpec = z.infer<typeof MindmapSpecSchema>;
