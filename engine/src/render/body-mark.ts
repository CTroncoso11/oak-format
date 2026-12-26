import type { Body, BodyFormat } from '../model/data/types.js';
import { dataBox, esc, r, text } from '../svg.js';
import { measure } from '../text.js';
import type { Box, Point, Size } from './geometry.js';

/* The small mark of what a message or a connection carries: an icon and the word of its format. */

const HEIGHT = 15;
const PAD = 6;
const ICON = 9;
const GAP = 4;
const WORD = { size: 9.5 } as const;

/** Each one in a square of 9 by 9. */
const ICONS: Readonly<Record<BodyFormat, string>> = {
  json: 'M3.2 .8Q1.8 .8 1.8 2.2V3.4Q1.8 4.5 .7 4.5Q1.8 4.5 1.8 5.6V6.8Q1.8 8.2 3.2 8.2M5.8 .8Q7.2 .8 7.2 2.2V3.4Q7.2 4.5 8.3 4.5Q7.2 4.5 7.2 5.6V6.8Q7.2 8.2 5.8 8.2',
  xml: 'M2.6 2L.5 4.5L2.6 7M6.4 2L8.5 4.5L6.4 7M5.2 1.2L3.8 7.8',
  yaml: 'M.8 1.8H4.6M3 4.5H8.2M3 7.2H6.6',
  csv: 'M.7 1.2H8.3V7.8H.7ZM.7 3.4H8.3M.7 5.6H8.3M3.4 1.2V7.8',
  form: 'M.7 1H8.3V3.6H.7ZM.7 5.4H8.3V8H.7Z',
  multipart: 'M2.8 .8H8.2V5.6M.8 3H6.2V8.2H.8Z',
  sql: 'M1.2 2Q1.2 .8 4.5 .8Q7.8 .8 7.8 2V7Q7.8 8.2 4.5 8.2Q1.2 8.2 1.2 7ZM1.2 2Q1.2 3.2 4.5 3.2Q7.8 3.2 7.8 2M1.2 4.5Q1.2 5.7 4.5 5.7Q7.8 5.7 7.8 4.5',
  graphql: 'M4.5 .6L7.9 2.6V6.4L4.5 8.4L1.1 6.4V2.6ZM4.5 .6L7.9 6.4H1.1Z',
  text: 'M.8 1.4H8.2M.8 4.5H8.2M.8 7.6H5',
};

export const bodyMarkSize = (format: BodyFormat): Size => ({ width: Math.ceil(measure(format, WORD)) + PAD * 2 + ICON + GAP, height: HEIGHT });

export const bodyMarkBox = (format: BodyFormat, center: Point): Box => {
  const { width, height } = bodyMarkSize(format);
  return { x: center.x - width / 2, y: center.y - height / 2, width, height };
};

/** The body that a message or a connection names, when the file has it. */
export function bodyOf(name: string | undefined, bodies: Readonly<Record<string, Body>> | undefined): { name: string; format: BodyFormat } | undefined {
  const body = name !== undefined && bodies && Object.hasOwn(bodies, name) ? bodies[name] : undefined;
  return name === undefined || !body ? undefined : { name, format: body.format };
}

/** The mark with its middle at `center`. Its `data-body` has the name of the body, for a viewer to open it. */
export function bodyMark({ name, format }: { name: string; format: BodyFormat }, center: Point): string {
  const box = bodyMarkBox(format, center);
  const [x, y] = [box.x + PAD, box.y + (HEIGHT - ICON) / 2];
  // The theme puts a shadow on the bodies of the boxes, which have the same attribute without a value.
  return (
    `<g class="oak-body-mark" data-body="${esc(name)}" ${dataBox(box)} style="filter:none">` +
    `<rect class="pill" x="${r(box.x)}" y="${r(box.y)}" width="${r(box.width)}" height="${HEIGHT}" rx="${HEIGHT / 2}"/>` +
    `<path class="ic-muted" transform="translate(${r(x)} ${r(y)})" d="${ICONS[format]}" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>` +
    `${text(x + ICON + GAP, box.y + 10.8, format, 't-sm')}</g>`
  );
}
