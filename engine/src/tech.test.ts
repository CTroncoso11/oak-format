import { describe, expect, it } from 'vitest';
import { isIconName } from './icons.js';
import { isTech, TECH, techCatalogText, type TechKind } from './tech.js';
import { Id } from './types.js';

const catalogEntries = (text: string): string[] => text.split('\n').filter((l) => l.length > 0 && !l.startsWith('## '));
const catalogHeaders = (text: string): string[] => text.split('\n').filter((l) => l.startsWith('## ')).map((l) => l.slice(3));

describe('TECH', () => {
  it('has complete entries keyed by their own key', () => {
    expect(TECH.size).toBeGreaterThan(100);
    for (const [key, t] of TECH) {
      expect(t.key).toBe(key);
      expect(t.title.trim(), key).not.toBe('');
      expect(t.stereotype.trim(), key).not.toBe('');
      expect(t.category.trim(), key).not.toBe('');
      expect(isIconName(t.icon), `${key}: ${t.icon}`).toBe(true);
    }
  });

  it('uses keys that are valid ids', () => {
    for (const key of TECH.keys()) expect(Id.safeParse(key).success, key).toBe(true);
  });

  it('has no key declared twice (the Map would silently keep only the last one)', () => {
    expect(catalogEntries(techCatalogText())).toHaveLength(TECH.size);
  });

  it('says with a fixed word what keeps data and what carries messages', () => {
    const keysOf = (kind: TechKind): string[] => [...TECH.values()].filter((tech) => tech.kind === kind).map(({ key }) => key);
    expect(keysOf('store')).toEqual(expect.arrayContaining(['postgres', 'redis', 'aws.s3', 'gcp.bigquery', 'db']));
    expect(keysOf('queue')).toEqual(expect.arrayContaining(['kafka', 'aws.sqs', 'gcp.pubsub', 'queue', 'topic']));
    expect(keysOf('other')).toEqual(expect.arrayContaining(['nestjs', 'user', 'gcp.cloudrun']));
    // A key written wrong in the lists would be nobody's kind.
    expect([keysOf('store').length, keysOf('queue').length]).toEqual([42, 19]);
  });

  it('isTech() matches the catalog', () => {
    expect(isTech('gcp.cloudrun')).toBe(true);
    expect(isTech('postgres')).toBe(true);
    expect(isTech('GCP.CLOUDRUN')).toBe(false);
    expect(isTech('')).toBe(false);
  });

  it('has a real icon for every technology', () => {
    expect([...TECH.values()].filter((t) => !isIconName(t.icon)).map((t) => `${t.key}: ${t.icon}`)).toEqual([]);
  });
});

describe('techCatalogText', () => {
  it('lists every category with a header when unfiltered', () => {
    const text = techCatalogText();
    expect(catalogHeaders(text).sort()).toEqual([...new Set([...TECH.values()].map((t) => t.category))].sort());
    expect(text).toMatch(/^gcp\.cloudrun\s+Cloud Run — GCP · contenedores serverless {2}\[cloud:gcp-cloudrun\]$/m);
  });

  it('filters by key, title, stereotype or category, case-insensitively', () => {
    expect(catalogEntries(techCatalogText('CLOUD RUN'))).toEqual([expect.stringMatching(/^gcp\.cloudrun /)]);
    expect(catalogEntries(techCatalogText('gcp.gke'))).toHaveLength(1);
    expect(catalogEntries(techCatalogText('serverless')).length).toBeGreaterThanOrEqual(2);
  });

  it('a category filter returns only that group', () => {
    const text = techCatalogText('aws');
    expect(catalogHeaders(text)).toContain('AWS');
    const awsCount = [...TECH.values()].filter((t) => t.category === 'AWS').length;
    expect(catalogEntries(text).filter((l) => l.startsWith('aws.'))).toHaveLength(awsCount);
  });

  it('omits empty categories and returns an empty string when nothing matches', () => {
    expect(catalogHeaders(techCatalogText('cloud run'))).toEqual(['Google Cloud']);
    expect(techCatalogText('zzzz-no-match')).toBe('');
  });
});
