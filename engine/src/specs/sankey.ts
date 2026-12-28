import { z } from 'zod';
import { Base } from './common.js';
import { TransitionsShape } from './four.js';
import { SankeyShape, checkSankey } from './sankey-shape.js';

export { SankeyLinkSchema, SankeyNodeSchema } from './sankey-shape.js';

/* ---------- Sankey ---------- */

export const SankeySpecSchema = Base.extend({ type: z.literal('sankey'), ...TransitionsShape, ...SankeyShape }).superRefine(checkSankey);
export type SankeySpec = z.infer<typeof SankeySpecSchema>;
