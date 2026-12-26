import type { Dataset } from '../../model/data/types.js';
import { partOf, type PlacedContent } from '../../size/arch-content.js';
import { isC4Kind } from '../../size/arch.js';
import type { ArchNode } from '../../types.js';
import { r, type Box } from '../geometry.js';
import { inkOn } from '../gradient.js';
import { paintHex } from '../paint.js';
import { drawEndpoints } from './endpoints.js';
import { drawMeter } from './meter.js';
import { drawTable, tableView } from './table.js';

/* What an architecture box has under its texts. */

/** What is under a table or a meter when the box is not of a light colour of the theme. */
export const CONTENT_PANEL = 'oak-content-panel';
/** The slots of a scene. */
export const ROWS_SLOT = 'rows';
export const METER_SLOT = 'meter';

const OVER = { x: 5, y: 4 } as const;
const isPlain = (n: ArchNode): boolean => {
  const fill = paintHex(n.fill);
  return !isC4Kind(n.kind) && n.variant !== 'dark' && n.fillTo === undefined && (fill === undefined || inkOn(fill) === 'dark');
};

export function drawContent(n: ArchNode, content: PlacedContent, b: Box, datasets: Readonly<Record<string, Dataset>> | undefined): string {
  const { x, y, width } = content;
  const [left, top] = [b.x + x, b.y + y];
  const slot = (kind: 'table' | 'meter', name: string, draw: () => string): string => {
    const part = partOf(content, kind);
    if (!part) return '';
    const panel = `<rect class="${CONTENT_PANEL}" x="${-OVER.x}" y="${-OVER.y}" width="${r(width + OVER.x * 2)}" height="${part.height + OVER.y * 2}" rx="4" style="fill:var(--soft)" opacity="${isPlain(n) ? 0 : 1}"/>`;
    return `<g transform="translate(${r(left)} ${r(top + part.y)})">${panel}<g data-slot="${name}">${draw()}</g></g>`;
  };
  const rows = partOf(content, 'endpoints');
  const { table = '' } = n;
  return (
    (rows ? drawEndpoints(n.id, n.endpoints ?? [], { x: left, y: top + rows.y, width }) : '') +
    slot('table', ROWS_SLOT, () => {
      const set = datasets && Object.hasOwn(datasets, table) ? datasets[table] : undefined;
      return drawTable(tableView(set, n, width), set && { set });
    }) +
    slot('meter', METER_SLOT, () => drawMeter(n, width, n.value))
  );
}
