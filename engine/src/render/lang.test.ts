import { describe, expect, it } from 'vitest';
import { TECH } from '../tech.js';
import { formatNumber } from './chart-common.js';
import { drawIn, word } from './lang.js';
import { parseDiagram, renderDiagram } from './index.js';
import { SAMPLES } from './test-samples.js';

/** Words that are the same in both languages. */
const SHARED = new Set([
  'API', 'API gateway', 'Airflow', 'BI', 'CDN', 'CDN / WAF', 'CI/CD', 'DNS', 'ETL', 'GitOps', 'HTTP', 'IaC', 'IoT', 'Kubernetes', 'NoSQL', 'PaaS', 'PostgreSQL',
  'Redis / Memcached', 'Spark / Hadoop', 'VM', 'VPN', 'WAF', 'backend', 'cache', 'cron', 'dashboards', 'data warehouse', 'firewall', 'frontend', 'lakehouse', 'logs',
  'proxy', 'runtime', 'service mesh', 'streaming', 'web', 'AWS', 'Azure', 'GCP',
]);
const english = (es: string): string => drawIn('en', () => word(es));
const labels = (legend: string): string[] => [...legend.matchAll(/<\/svg> ([^<]+)<\/span>/g)].map((m) => m[1] ?? '');

describe('drawing language', () => {
  it('writes in Spanish unless the diagram asks for English', () => {
    expect(word('Propuesta')).toBe('Propuesta');
    expect(drawIn(undefined, () => word('Propuesta'))).toBe('Propuesta');
    expect(english('Propuesta')).toBe('Proposed');
    expect(english('AWS · base de datos')).toBe('AWS · database');
    expect(english('A label of the author')).toBe('A label of the author');
  });

  it('names a generic technology, and keeps the titles of the author', async () => {
    const nodes = [{ id: 'a', tech: 'db' }, { id: 'b', title: 'Mi servicio' }];
    const { svg } = await renderDiagram(parseDiagram({ type: 'architecture', lang: 'en', nodes, edges: [] }));
    expect(svg).toContain('>Database<');
    expect(svg).toContain('>Mi servicio<');
  });

  it('writes numbers the way each language does', () => {
    expect(formatNumber(1250.5, 1)).toBe('1.250,5');
    expect(drawIn('en', () => formatNumber(1250.5, 1))).toBe('1,250.5');
  });

  it('knows what every technology is in English', () => {
    const parts = new Set([...TECH.values()].flatMap((t) => t.stereotype.split(' · ')));
    expect([...parts].filter((p) => english(p) === p && !SHARED.has(p))).toEqual([]);
  });

  it.each(['flow', 'architecture', 'sequence', 'er', 'class', 'state', 'gantt'] as const)('has an English legend for %s', async (type) => {
    const es = labels((await renderDiagram(parseDiagram(SAMPLES[type]))).legend);
    const en = labels((await renderDiagram(parseDiagram({ ...SAMPLES[type], lang: 'en' }))).legend);
    expect(en).toEqual(es.map(english));
    expect(en.filter((l) => /[áéíóúñ]/i.test(l))).toEqual([]);
  });
});
