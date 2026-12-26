/* What a file with `format 3` says about its data. Aliases and not interfaces, so they go into a JsonObject. */

export const COLUMN_TYPES = ['text', 'number', 'bool'] as const;
export type ColumnType = (typeof COLUMN_TYPES)[number];
export type Cell = string | number | boolean | null;
export type Column = { name: string; type: ColumnType };
/** The first column is the key of the row. */
export type Dataset = { title?: string; columns: Column[]; rows: Cell[][] };

export const BODY_FORMATS = ['json', 'xml', 'yaml', 'csv', 'form', 'multipart', 'sql', 'graphql', 'text'] as const;
export type BodyFormat = (typeof BODY_FORMATS)[number];
export type Body = { format: BodyFormat; type?: string; title?: string; text: string };

export type PacketField = { name: string; value: Cell; private?: boolean };
export const PACKET_OPENS = ['arrive', 'always'] as const;
export type PacketOpen = (typeof PACKET_OPENS)[number];

export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'WS', 'GRPC', 'EVENT'] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];
export type Endpoint = { id: string; method: HttpMethod; path: string; status?: number; body?: string; note?: string };

export type TraceCall = { from: string; to: string; calls?: TraceCall[] };
export type Trace = { title: string; limitMs?: number; calls: TraceCall[] };

export const METER_KINDS = ['bar', 'dial', 'line', 'number'] as const;
export type MeterKind = (typeof METER_KINDS)[number];

/** How a chart, a heat map or a Sankey reads a dataset. */
export type DataQuery = {
  from: string;
  by?: string;
  sum?: string;
  avg?: string;
  count?: boolean;
  split?: string;
  x?: string;
  y?: string;
  color?: string;
  size?: string;
  max?: number;
  steps?: string[];
  sort?: 'value' | 'name';
  top?: number;
};

export type Heat = { metric: string; data: string; on: string; time?: string; max?: number };

export const TAP_HINTS = ['ring', 'hand', 'none'] as const;
export type TapHint = (typeof TAP_HINTS)[number];

export type SankeyNode = { id: string; title?: string; color?: string };
export type SankeyLink = { from: string; to: string; value: number };

export type TopicEvent = { key?: string; label: string; partition?: number; offset?: number };
export type TopicGroup = { id: string; title?: string; paceMs?: number; stopMs?: number; backMs?: number; committed?: number[] };

export const COUNT_WITHS = ['up', 'wheel', 'jump'] as const;
export type CountWith = (typeof COUNT_WITHS)[number];
export const WRITE_WITHS = ['fade', 'type', 'flip'] as const;
export type WriteWith = (typeof WRITE_WITHS)[number];
export const WRITE_PARTS = ['title', 'subtitle'] as const;
export type WritePart = (typeof WRITE_PARTS)[number];

/** Cells of a row by the name of their column. */
export type Cells = Record<string, Cell>;
/** A change of the rows of a dataset during a scene. */
export type RowChange =
  | { do: 'insert'; data: string; row: Cell[] }
  | { do: 'update'; data: string; key: Cell; cells: Cells }
  | { do: 'delete'; data: string; key: Cell }
  | { do: 'select'; data: string; where: Cells };

export const DATA_LIMITS = {
  datasets: 20,
  columns: 30,
  rows: 500,
  bodies: 100,
  bodyBytes: 64 * 1024,
  scenarios: 20,
  endpoints: 12,
  packetFields: 12,
  tableRows: 20,
  partitions: 12,
  events: 200,
  groups: 6,
  pieSlices: 6,
} as const;
