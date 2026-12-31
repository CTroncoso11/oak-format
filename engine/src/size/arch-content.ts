import { endpointListProblems } from '../model/data/endpoint-rules.js';
import { METER_KINDS, type Endpoint, type MeterKind } from '../model/data/types.js';
import { METER_CHECKS, TABLE_CHECKS } from '../model/data/view-rules.js';
import type { JsonObject } from '../model/model.js';
import type { Check } from '../model/scene/checks.js';
import { measure, type TextStyle } from '../text.js';
import type { ArchNode } from '../types.js';

/* What an architecture box shows under its texts: the rows of its endpoints, a live table and a meter. Its size comes only from what the box says, never from the data, so a scene cannot change it. */

export type BoxContent = Pick<ArchNode, 'endpoints' | 'table' | 'show' | 'rows' | 'meter' | 'meterAs' | 'value' | 'warn' | 'crit' | 'max' | 'unit'>;
export type BoxContentKind = 'endpoints' | 'table' | 'meter';

export interface ContentPart {
  kind: BoxContentKind;
  /** From the top of the content. */
  y: number;
  height: number;
}

/** What the content asks of its box. */
export interface ContentSize {
  width: number;
  /** What it needs in a box with a width of its own. */
  least: number;
  height: number;
  parts: ContentPart[];
}

/** The content in its box, from the corner of the box. */
export interface PlacedContent {
  x: number;
  y: number;
  width: number;
  height: number;
  parts: ContentPart[];
}

/** Over the content and between its parts. */
export const CONTENT_GAP = 9;
export const ENDPOINT = { row: 20, gap: 3, badge: 46, pad: 4, status: 26 } as const;
export const PATH_TEXT = { size: 10.5, mono: true } as const satisfies TextStyle;
export const TABLE = { more: 13, header: 18, row: 20, usualRows: 5, usualColumns: 4 } as const;
const ENDPOINTS_MAX = 340;
const COLUMN = { width: 68, least: 38 } as const;
const TABLE_WIDTH = { least: 150, most: 640 } as const;

export const METER: Readonly<Record<MeterKind, { width: number; least: number; height: number }>> = {
  bar: { width: 160, least: 110, height: 42 },
  dial: { width: 164, least: 134, height: 56 },
  line: { width: 170, least: 120, height: 66 },
  number: { width: 150, least: 110, height: 44 },
};

export const endpointsHeight = (count: number): number => count * (ENDPOINT.row + ENDPOINT.gap) - ENDPOINT.gap;
/** The top of a row, from the first one. */
export const endpointTop = (index: number): number => index * (ENDPOINT.row + ENDPOINT.gap);
export const tableHeight = (rows: number): number => TABLE.more + TABLE.header + rows * TABLE.row;
export const rowsSeen = ({ rows }: Pick<BoxContent, 'rows'>): number => rows ?? TABLE.usualRows;

/** What a row has beside its path. */
export const besidePath = ({ status }: Endpoint): number => ENDPOINT.pad * 2 + ENDPOINT.badge + 14 + (status === undefined ? 0 : ENDPOINT.status + 6);

function sizesOf(n: BoxContent): (Omit<ContentSize, 'parts'> & { kind: BoxContentKind })[] {
  const { endpoints = [], show, table, meter, meterAs = 'bar' } = n;
  const columns = show?.length ?? TABLE.usualColumns;
  const longest = Math.max(0, ...endpoints.map((row) => besidePath(row) + measure(row.path, PATH_TEXT)));
  return [
    ...(endpoints.length > 0 ? [{ kind: 'endpoints' as const, width: Math.min(ENDPOINTS_MAX, Math.ceil(longest)), least: 130, height: endpointsHeight(endpoints.length) }] : []),
    ...(table === undefined
      ? []
      : [{ kind: 'table' as const, width: Math.min(TABLE_WIDTH.most, Math.max(TABLE_WIDTH.least, columns * COLUMN.width)), least: Math.max(110, columns * COLUMN.least), height: tableHeight(rowsSeen(n)) }]),
    ...(meter === undefined ? [] : [{ kind: 'meter' as const, ...METER[meterAs] }]),
  ];
}

export function contentSize(n: BoxContent): ContentSize | undefined {
  const sizes = sizesOf(n);
  if (sizes.length === 0) return undefined;
  let y = 0;
  const parts = sizes.map(({ kind, height }) => {
    const part = { kind, y, height };
    y += height + CONTENT_GAP;
    return part;
  });
  return { width: Math.max(...sizes.map(({ width }) => width)), least: Math.max(...sizes.map(({ least }) => least)), height: y - CONTENT_GAP, parts };
}

export const partOf = ({ parts }: PlacedContent, kind: BoxContentKind): ContentPart | undefined => parts.find((part) => part.kind === kind);

/** The content of a box as it is written, without the schema, which the browser does not have; what is badly written is left out. */
export function readBoxContent(o: JsonObject): BoxContent {
  const good = <T>(key: string, check: Check): T | undefined => (o[key] !== undefined && check(o[key]) === undefined ? (o[key] as T) : undefined);
  const { endpoints } = o;
  const found: BoxContent = {
    endpoints: Array.isArray(endpoints) && endpointListProblems(endpoints).length === 0 ? (endpoints as Endpoint[]) : undefined,
    table: good<string>('table', TABLE_CHECKS.table),
    show: good<string[]>('show', TABLE_CHECKS.show),
    rows: good<number>('rows', TABLE_CHECKS.rows),
    meter: good<string>('meter', METER_CHECKS.meter),
    meterAs: METER_KINDS.find((kind) => kind === o.meterAs),
    value: good<number>('value', METER_CHECKS.value),
    warn: good<number>('warn', METER_CHECKS.warn),
    crit: good<number>('crit', METER_CHECKS.crit),
    max: good<number>('max', METER_CHECKS.max),
    unit: good<string>('unit', METER_CHECKS.unit),
  };
  return Object.fromEntries(Object.entries(found).filter(([, value]) => value !== undefined));
}
