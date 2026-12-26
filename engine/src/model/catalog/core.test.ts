import { describe, expect, it } from 'vitest';
import { CATALOG, catalogSections, catalogEntry } from '../catalog.js';
import { CORE_ENTRIES } from './core.js';
import { checkEntries } from '../../test-utils/catalog-conformance.js';

const IDS = [
  'arch-box', 'arch-zone-gcp', 'arch-zone-country', 'arch-zone-store', 'arch-zone-plain',
  'flow-start', 'flow-end', 'flow-note', 'flow-box', 'er-entity',
];

describe('core catalog entries', () => {
  checkEntries(CORE_ENTRIES, ['arch-', 'flow-', 'er-']);

  it('keeps every legacy id, priority M and the alsoIn families', () => {
    expect(CORE_ENTRIES.map((e) => e.id)).toEqual(IDS);
    expect(CORE_ENTRIES.every((e) => e.priority === 'M')).toBe(true);
    expect(catalogEntry('flow-start')?.alsoIn).toEqual(['uml-activity']);
    expect(catalogEntry('flow-end')?.alsoIn).toEqual(['uml-activity']);
    expect(catalogEntry('er-entity')?.alsoIn).toEqual(['er']);
  });

  it('keeps the legacy items, labels and keywords', () => {
    expect(catalogEntry('arch-box')).toMatchObject({ label: 'Caja', item: { type: 'box' }, match: {} });
    expect(catalogEntry('arch-zone-gcp')).toMatchObject({ item: { type: 'zone', zoneKind: 'gcp' }, match: { kind: 'gcp' } });
    expect(catalogEntry('flow-note')).toMatchObject({ item: { type: 'flow', shape: 'note' }, text: { wrapMax: 200 } });
    expect(catalogEntry('er-entity')).toMatchObject({ item: { type: 'entity' }, match: {} });
  });

  it('hides flow start and end from the flow basic section', () => {
    const basic = catalogSections('flow').find((s) => s.family === 'basic');
    expect(basic?.entries.map((e) => e.id)).toEqual(['flow-note', 'flow-box']);
    const activity = catalogSections('flow', new Set(['uml-activity'])).find((s) => s.family === 'uml-activity');
    expect(activity?.entries.map((e) => e.id)).toEqual(expect.arrayContaining(['flow-start', 'flow-end']));
  });

  it('is part of the merged catalog once', () => {
    for (const id of IDS) expect(CATALOG.filter((e) => e.id === id)).toHaveLength(1);
  });
});
