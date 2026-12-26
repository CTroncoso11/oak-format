import { describe, expect, it } from 'vitest';
import { memoryIconCatalog, prepareIndex, searchIcons } from './search.js';
import type { IconIndexFile, IconLibMeta } from './types.js';

const meta = (id: IconLibMeta['id'], categories: string[], status: IconLibMeta['status'] = 'ready'): IconLibMeta => ({
  id,
  label: id,
  status,
  count: 0,
  shards: 1,
  categories,
  version: 'v1',
  skipped: 0,
  licence: { holder: 'h', terms: 't', url: 'u', source: 's', sourceLicence: 'sl', trademark: 'tm' },
});

const index = (m: IconLibMeta, rows: IconIndexFile['rows']) => prepareIndex(m, { lib: m.id, version: 'v1', rows });

const AWS = index(meta('aws4', ['Compute', 'Database']), [
  ['lambda', 'Lambda', 0, 0, 'serverless compute'],
  ['database', 'Database', 1, 0, 'sql storage'],
  ['rds', 'RDS', 1, 0, 'database relational'],
]);
const GCP = index(meta('gcp', ['Compute', 'Data']), [
  ['lambda', 'Cloud Lambda', 0, 0, 'functions'],
  ['machine-learning', 'Machine Learning', 1, 0, 'ai ml'],
]);
const ATLASSIAN = index(meta('atlassian', ['Apps'], 'blocked'), [['jira', 'Jira', 0, 0, 'tracker']]);

describe('icon search', () => {
  it('normalises the haystack in prepareIndex', () => {
    const prepared = prepareIndex(meta('aws4', ['Cómputo']), {
      lib: 'aws4',
      version: 'v1',
      rows: [['lambda', 'Función Lambda', 0, 0, 'Servidor Sin Estado']],
    });
    expect(prepared.haystack[0]).toBe('lambda funcion lambda computo servidor sin estado');
  });

  it('expands Spanish synonyms, including multi-word phrases', () => {
    const hits = searchIcons([AWS, GCP, ATLASSIAN], 'base de datos', 10);
    expect(hits.map((h) => h.key)).toContain('database');
    expect(hits[0]?.name).toBe('aws4:database');
    const ml = searchIcons([AWS, GCP], 'aprendizaje automatico', 10);
    expect(ml.map((h) => h.key)).toContain('machine-learning');
    const storage = searchIcons([AWS], 'almacenamiento', 10);
    expect(storage.map((h) => h.key)).toContain('database');
  });

  it('restricts to the library named by an alias token', () => {
    expect(searchIcons([AWS, GCP], 'aws lambda', 10).map((h) => h.name)).toEqual(['aws4:lambda']);
    expect(searchIcons([AWS, GCP], 'gcp lambda', 10).map((h) => h.name)).toEqual(['gcp:lambda']);
    expect(searchIcons([AWS, GCP], 'google', 10).map((h) => h.name)).toEqual(['gcp:lambda', 'gcp:machine-learning']);
    expect(searchIcons([AWS], 'aws lambda', 10, 'gcp')).toEqual([]);
  });

  it('orders by score, title length, library order and key', () => {
    const SCORE = index(meta('aws4', ['Misc']), [
      ['a-subnet', 'Subnet', 0, 0, ''],
      ['b-tagged', 'Alpha', 0, 0, 'net'],
      ['net-gateway', 'Gateway', 0, 0, ''],
      ['d-network', 'Network', 0, 0, ''],
      ['e-net', 'Net', 0, 0, ''],
    ]);
    const hits = searchIcons([SCORE], 'net', 10);
    expect(hits.map((h) => h.key)).toEqual(['e-net', 'd-network', 'net-gateway', 'b-tagged', 'a-subnet']);
    const network = hits.find((h) => h.key === 'd-network');
    const net = hits.find((h) => h.key === 'e-net');
    expect(net?.score).toBeGreaterThan(network?.score ?? 0);
    expect(network?.score).toBeGreaterThan(hits.find((h) => h.key === 'net-gateway')?.score ?? 0);
    expect(hits.map((h) => h.title)).toEqual(['Net', 'Network', 'Gateway', 'Alpha', 'Subnet']);
  });

  it('breaks ties by title length, then library order and key', () => {
    const A = index(meta('gcp', ['Misc']), [['zeta', 'Net BBB', 0, 0, '']]);
    const B = index(meta('aws4', ['Misc']), [
      ['beta', 'Net BBB', 0, 0, ''],
      ['alpha', 'Net', 0, 0, ''],
    ]);
    expect(searchIcons([A, B], 'net', 10).map((h) => h.name)).toEqual(['aws4:alpha', 'aws4:beta', 'gcp:zeta']);
  });

  it('excludes blocked libraries and respects the limit', () => {
    expect(searchIcons([ATLASSIAN, AWS], 'jira', 10)).toEqual([]);
    expect(searchIcons([AWS], 'lambda', 0)).toEqual([]);
    expect(searchIcons([AWS], '', 10)).toEqual([]);
  });

  it('memoryIconCatalog looks up exact keys and falls back to syntax plus status', () => {
    const catalog = memoryIconCatalog(() => [meta('aws4', ['Compute']), meta('atlassian', ['Apps'], 'blocked')], () => [AWS]);
    expect(catalog.has('aws4:lambda')).toBe(true);
    expect(catalog.has('aws4:nope')).toBe(false);
    expect(catalog.has('atlassian:jira')).toBe(false);
    expect(catalog.has('aws4:bad--key')).toBe(false);
    const syntaxOnly = memoryIconCatalog(() => [meta('gcp', ['Compute']), meta('atlassian', ['Apps'], 'blocked')], () => []);
    expect(syntaxOnly.has('gcp:anything')).toBe(true);
    expect(syntaxOnly.has('atlassian:jira')).toBe(false);
    expect(syntaxOnly.has('nope')).toBe(false);
    expect(catalog.search('base de datos', 5).map((h) => h.name)).toContain('aws4:database');
  });
});
