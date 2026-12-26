import type { EdgeMarker } from '../kinds.js';
import { freeEntry } from './free.js';
import type { CatalogEntry, EdgePreset } from './types.js';
import { modelTexts } from '../../i18n/model.js';

const n = modelTexts().names;

interface ConnectorSpec {
  id: string;
  label: string;
  preset: string;
  start: EdgeMarker;
  end: EdgeMarker;
  base: string;
  keywords: readonly string[];
}

const KEYWORDS = ['er', 'cardinalidad', 'pata de gallo', 'crow', '1:n', 'conector', 'connector', 'relacion', 'relationship'];

const CONNECTORS: readonly ConnectorSpec[] = [
  { id: 'conn-er-1-1', label: n.relationOneOne, preset: 'er-1-1', start: 'cf-one', end: 'cf-one', base: 'relacion-1-1', keywords: ['1:1', 'uno a uno', 'one to one'] },
  { id: 'conn-er-1-n', label: n.relationOneMany, preset: 'er-1-n', start: 'cf-one', end: 'cf-many', base: 'relacion-1-n', keywords: ['1:n', 'uno a muchos', 'one to many'] },
  { id: 'conn-er-n-n', label: n.relationManyMany, preset: 'er-n-n', start: 'cf-many', end: 'cf-many', base: 'relacion-n-n', keywords: ['n:n', 'muchos a muchos', 'many to many'] },
  { id: 'conn-er-1-0n', label: n.relationOneZeroMany, preset: 'er-1-0n', start: 'cf-one', end: 'cf-zero-many', base: 'relacion-1-0n', keywords: ['1:0..n', '1:0n', 'cero o muchos', 'zero or many'] },
  { id: 'conn-er-01-0n', label: n.relationZeroOneZeroMany, preset: 'er-01-0n', start: 'cf-zero-one', end: 'cf-zero-many', base: 'relacion-0-1-0-n', keywords: ['0..1:0..n', '01:0n', 'cero o uno', 'cero o muchos', 'zero or one'] },
];

export const CONNECTOR_EDGE_PRESETS: readonly EdgePreset[] = CONNECTORS.map((c) => ({
  id: c.preset,
  label: c.label,
  family: 'general',
  keywords: [...KEYWORDS, ...c.keywords],
  edge: { start: c.start, end: c.end, line: 'solid' },
}));

export const CONNECTOR_ENTRIES: readonly CatalogEntry[] = CONNECTORS.map((c) =>
  freeEntry({
    id: c.id,
    label: c.label,
    family: 'arrows',
    priority: 'M',
    geometry: 'line',
    params: { start: c.start, end: c.end },
    size: { w: 160, h: 0 },
    keywords: [...KEYWORDS, ...c.keywords],
    base: c.base,
    fields: { kind: 'arrow', start: c.start, end: c.end },
  }),
);
