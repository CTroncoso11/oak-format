import { describe, expect, it } from 'vitest';
import type { ArchNode } from '../types.js';
import { contentSize, readBoxContent } from './arch-content.js';
import { archMetrics } from './arch.js';

const box = (more: Partial<ArchNode> = {}): ArchNode => ({ id: 'a', title: 'API', stereotype: undefined, icon: undefined, box3d: false, lines: ['Una línea'], variant: 'default', ...more });
const FULL: Partial<ArchNode> = { endpoints: [{ id: 'x', method: 'GET', path: '/pedidos' }, { id: 'y', method: 'DELETE', path: `/${'largo/'.repeat(30)}`, status: 404 }], table: 'pedidos', rows: 3, meter: 'cpu', meterAs: 'dial' };
const KINDS = ['person', 'external-person', 'system', 'external-system', 'container', 'database', 'component', 'queue', 'webapp', 'mobile'] as const;

describe('the size of a box with content', () => {
  it('does not change a box without it', () => {
    expect(contentSize(box())).toBeUndefined();
    expect(contentSize(box({ endpoints: [] }))).toBeUndefined();
    expect(archMetrics(box())).not.toHaveProperty('content');
  });

  it.each([{}, { box3d: true }, { radius: 40 }, { icon: 'lock', status: 'open' }, { w: 90 }, { w: 500, h: 700 }, { rotate: 45 }, { valign: 'bottom', h: 800 }, ...KINDS.map((kind) => ({ kind })), { kind: 'database', w: 100 }, { kind: 'person', w: 400, h: 900 }] as Partial<ArchNode>[])('holds its content under its texts: %o', (look) => {
    const m = archMetrics(box({ ...FULL, ...look }));
    const { content } = m;
    if (!content) throw new Error('no content');
    expect(content.x).toBeGreaterThanOrEqual(0);
    expect(content.width).toBeGreaterThanOrEqual(110);
    expect(content.x + content.width).toBeLessThanOrEqual(m.width + 0.01);
    expect(content.y).toBeGreaterThan(20);
    expect(content.y + content.height).toBeLessThanOrEqual(m.height + 0.01);
    expect(content.parts.map(({ kind }) => kind)).toEqual(['endpoints', 'table', 'meter']);
  });

  it('comes from what the box says and not from the value of its meter', () => {
    const size = ({ width, height }: { width: number; height: number }): number[] => [width, height];
    expect(size(archMetrics(box({ ...FULL, value: 1 })))).toEqual(size(archMetrics(box({ ...FULL, value: 1e12 }))));
  });
});

describe('readBoxContent', () => {
  it('leaves out what is badly written', () => {
    expect(readBoxContent({ table: 'a', rows: 99, show: [], meterAs: 'bad', value: 'x', warn: 3, endpoints: [{ id: 'x', method: 'NO', path: '/' }] })).toEqual({ table: 'a', warn: 3 });
  });
});
