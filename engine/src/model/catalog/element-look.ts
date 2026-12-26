import type { PartDash } from '../../render/geometry/types.js';
import { fieldString } from './edge-look.js';
import type { CatalogEntry } from './types.js';

/** How the canvas paints an element that has its own colours. The values are those of `assets/*.css` (a test compares them). */
export interface ElementLook {
  fill: string;
  line: string;
  dash?: PartDash;
}

const CONTAINER: ElementLook = { fill: '#23A2D9', line: '#0E7DAD' };
const BOUNDARY: ElementLook = { fill: 'none', line: '#666666', dash: 'dashed' };

export const C4_LOOKS: Readonly<Record<string, ElementLook>> = {
  person: { fill: '#083F75', line: '#06315C' },
  'external-person': { fill: '#6C6477', line: '#4D4D4D' },
  system: { fill: '#1061B0', line: '#0D5091' },
  'external-system': { fill: '#8C8496', line: '#736782' },
  container: CONTAINER,
  database: CONTAINER,
  queue: CONTAINER,
  webapp: CONTAINER,
  mobile: CONTAINER,
  component: { fill: '#63BEF2', line: '#2086C9' },
  boundary: BOUNDARY,
  'enterprise-boundary': BOUNDARY,
  'system-boundary': BOUNDARY,
  'container-boundary': BOUNDARY,
};

export const ZONE_LOOKS: Readonly<Record<string, ElementLook>> = {
  gcp: { fill: '#FFF5EC', line: '#E3A277', dash: 'dashed' },
  country: { fill: '#F6F4EF', line: '#BFB59E', dash: 'dashed' },
  store: { fill: '#F1F8EC', line: '#A6D18F', dash: 'dashed' },
  plain: { fill: 'none', line: '#E3DFDA', dash: 'dashed' },
};

export function elementLook(entry: CatalogEntry): ElementLook | undefined {
  if (entry.item.type === 'zone' && entry.item.zoneKind) return ZONE_LOOKS[entry.item.zoneKind];
  const kind = entry.family === 'c4' ? fieldString(entry, 'kind') : undefined;
  return kind === undefined ? undefined : C4_LOOKS[kind];
}
