import type { Endpoint, HttpMethod } from '../../model/data/types.js';
import { ENDPOINT, PATH_TEXT, besidePath, endpointTop } from '../../size/arch-content.js';
import { ROW_CLASS } from '../boxes.js';
import { ellipsize } from '../chart-common.js';
import { r, type Box } from '../geometry.js';
import { dataBox, esc } from '../pen.js';

/* The rows of the endpoints of a box. Each one is a piece of the drawing, so a line can end at it and a scene can move it. */

export const METHOD_COLOR: Readonly<Record<HttpMethod, string>> = {
  GET: '#2F6DB5',
  POST: '#3A7F2A',
  PUT: '#886B00',
  PATCH: '#A3560A',
  DELETE: '#B23A48',
  HEAD: '#576B6E',
  OPTIONS: '#576B6E',
  WS: '#0F766E',
  GRPC: '#6D4AA8',
  EVENT: '#9A3B78',
};

/** The path of a row, which reads on the colour of its row and not on that of the box. */
export const ROW_TEXT = 'oak-row-t';
export const rowId = (node: string, endpoint: string): string => `${node}.${endpoint}`;

/** The ranges of the answers: good, moved, wrong. */
const statusColor = (status: number): string => (status >= 400 ? 'var(--risk)' : status >= 300 ? 'var(--prop)' : 'var(--ok)');

const small = (size: number, fill: string): string => `font-size:${size}px;letter-spacing:.03em;fill:${fill}`;
const LOOK = `font-size:${PATH_TEXT.size}px;fill:var(--ink)`;

function drawRow(node: string, row: Endpoint, b: Box): string {
  const { method, path, status, note } = row;
  const { pad, badge } = ENDPOINT;
  const middle = b.y + b.height / 2;
  const seen = ellipsize(path, Math.max(PATH_TEXT.size, b.width - besidePath(row)), PATH_TEXT);
  const hint = [note, seen === path ? undefined : `${method} ${path}`].filter((text) => text !== undefined).join('\n');
  return (
    `<g class="oak-node ${ROW_CLASS}" data-id="${esc(rowId(node, row.id))}" ${dataBox(b)}>${hint ? `<title>${esc(hint)}</title>` : ''}` +
    `<rect class="n-soft" x="${r(b.x)}" y="${r(b.y)}" width="${r(b.width)}" height="${r(b.height)}" rx="4" data-body/>` +
    `<text x="${r(b.x + pad + badge + 8)}" y="${r(middle + 3.6)}" class="t-mono ${ROW_TEXT}" style="${LOOK}">${esc(seen)}</text>` +
    `<rect x="${r(b.x + pad)}" y="${r(b.y + pad)}" width="${badge}" height="${r(b.height - pad * 2)}" rx="3" style="fill:${METHOD_COLOR[method]}"/>` +
    `<text x="${r(b.x + pad + badge / 2)}" y="${r(middle + 3)}" class="tgt" text-anchor="middle" style="${small(8.5, '#fff')}">${method}</text>` +
    (status === undefined ? '' : `<text x="${r(b.x + b.width - pad - 3)}" y="${r(middle + 3.4)}" class="tgt" text-anchor="end" style="${small(9.5, statusColor(status))}">${status}</text>`) +
    '</g>'
  );
}

/** Where each row is, by its id in a scene and in a connection. */
export const rowBoxes = (node: string, rows: readonly Endpoint[], { x, y, width }: Omit<Box, 'height'>): Map<string, Box> =>
  new Map(rows.map(({ id }, i) => [rowId(node, id), { x, y: y + endpointTop(i), width, height: ENDPOINT.row }]));

export function drawEndpoints(node: string, rows: readonly Endpoint[], area: Omit<Box, 'height'>): string {
  const boxes = rowBoxes(node, rows, area);
  return rows.map((row) => drawRow(node, row, boxes.get(rowId(node, row.id)) ?? { ...area, height: ENDPOINT.row })).join('');
}
