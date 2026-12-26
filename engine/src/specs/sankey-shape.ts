import { z } from 'zod';
import { sankeyTexts } from '../i18n/sankey.js';
import { SANKEY_LIMITS, findLoop } from '../model/parts/sankey.js';
import { QuerySchema } from './data.js';
import { Id } from './id.js';
import { PaintSchema } from './style.js';

/* What is only of a Sankey, without what every diagram has: the commands check it in the browser. */

export const SankeyNodeSchema = z.object({ id: Id, title: z.string().optional(), color: PaintSchema.optional() });
export const SankeyLinkSchema = z.object({
  from: Id,
  to: Id,
  value: z.number().positive({ error: () => sankeyTexts().valueAboveZero }),
});

export const SankeyShape = {
  nodes: z
    .array(SankeyNodeSchema)
    .max(SANKEY_LIMITS.nodes, { error: () => sankeyTexts().tooManyNodes(SANKEY_LIMITS.nodes) })
    .default([]),
  links: z
    .array(SankeyLinkSchema)
    .max(SANKEY_LIMITS.links, { error: () => sankeyTexts().tooManyLinks(SANKEY_LIMITS.links) })
    .default([]),
  data: QuerySchema.optional(),
  unit: z.string().optional(),
};
type SankeyFields = z.output<z.ZodObject<typeof SankeyShape>>;

export function checkSankey(spec: SankeyFields, ctx: z.RefinementCtx): void {
  const issue = (path: (string | number)[], message: string, code: string): void => ctx.addIssue({ code: 'custom', path, message, params: { code } });
  if (spec.data && spec.links.length > 0) issue(['links', 0], sankeyTexts().linksWithData, 'sankey-links-with-data');
  const seen = new Set<string>();
  spec.nodes.forEach(({ id }, i) => {
    if (seen.has(id)) issue(['nodes', i, 'id'], sankeyTexts().repeatedNode(id), 'sankey-repeated-node');
    seen.add(id);
  });
  if (new Set([...seen, ...spec.links.flatMap((l) => [l.from, l.to])]).size > SANKEY_LIMITS.nodes) {
    issue(['links'], sankeyTexts().tooManyNodes(SANKEY_LIMITS.nodes), 'sankey-too-many-nodes');
  }
  const found = findLoop(spec.links);
  if (found) issue(['links', found.link], sankeyTexts().loop(found.loop.join(' -> ')), 'sankey-loop');
}
