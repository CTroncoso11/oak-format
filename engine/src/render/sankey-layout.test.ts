import { describe, expect, it } from 'vitest';
import { findLoop } from '../model/parts/sankey.js';
import { SankeyLoopError, layoutSankey, sankeyLevels, type FlowLink, type Rect, type SankeyLayout } from './sankey-layout.js';

const link = (from: string, to: string, value = 1): FlowLink => ({ from, to, value });
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.width - 0.01 && b.x < a.x + a.width - 0.01 && a.y < b.y + b.height - 0.01 && b.y < a.y + a.height - 0.01;

function clashes(layout: SankeyLayout): string[] {
  const rects = layout.nodes.flatMap((n) => [
    { id: `bar ${n.id}`, box: n.box },
    { id: `label ${n.id}`, box: n.label.box },
  ]);
  return rects.flatMap((a, i) => rects.slice(i + 1).flatMap((b) => (overlap(a.box, b.box) ? [`${a.id} / ${b.id}`] : [])));
}

/** 60 nodes in 5 levels and 200 links, some of them long, always the same. */
function big(): FlowLink[] {
  let seed = 7;
  const next = (n: number): number => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  return Array.from({ length: 200 }, (_, i) => {
    const level = i < 48 ? Math.floor(i / 12) : next(4);
    const far = i >= 48 && next(5) === 0 ? 1 + next(4 - level) : 1;
    return link(`n${level * 12 + (i < 48 ? i % 12 : next(12))}`, `n${(level + far) * 12 + (i < 48 ? i % 12 : next(12))}`, 1 + next(1000));
  });
}

describe('sankey levels', () => {
  it('uses the longest path', () => {
    const levels = sankeyLevels([], [link('a', 'c'), link('a', 'b'), link('b', 'c'), link('d', 'c')]);
    expect(Object.fromEntries(levels)).toEqual({ a: 0, c: 2, b: 1, d: 0 });
  });

  it('refuses loops with a code and names them', () => {
    expect(findLoop([link('a', 'b'), link('b', 'c'), link('c', 'a')])).toEqual({ loop: ['a', 'b', 'c', 'a'], link: 2 });
    expect(findLoop([link('a', 'a')])?.loop).toEqual(['a', 'a']);
    expect(() => layoutSankey({ nodes: [], links: [link('a', 'b'), link('b', 'a')] })).toThrow(SankeyLoopError);
    expect(findLoop([link('a', 'b'), link('a', 'c'), link('b', 'd'), link('c', 'd')])).toBeUndefined();
  });

  it('takes names of Object as ids', () => {
    const layout = layoutSankey({ nodes: [], links: [link('__proto__', 'constructor'), link('constructor', 'toString')] });
    expect(layout.nodes.map((n) => n.level)).toEqual([0, 1, 2]);
  });
});

describe('sankey layout', () => {
  it('gives heights in proportion to the value, at least 2 px', () => {
    const layout = layoutSankey({ nodes: [], links: [link('a', 'x', 300), link('a', 'y', 100), link('a', 'z', 0.001)] });
    const height = (id: string): number => layout.nodes.find((n) => n.id === id)?.box.height ?? 0;
    expect(height('x') / height('y')).toBeCloseTo(3, 5);
    expect(height('z')).toBe(2);
    expect(height('a')).toBeGreaterThanOrEqual(height('x') + height('y') + 2 - 0.001);
    expect(layout.total).toBeCloseTo(400.001);
    expect(layout.nodes.find((n) => n.id === 'y')?.share).toBeCloseTo(0.25, 3);
  });

  it('removes a crossing that the written order has', () => {
    const layout = layoutSankey({ nodes: [{ id: 'a' }, { id: 'b' }, { id: 'x' }, { id: 'y' }], links: [link('a', 'y'), link('b', 'x')] });
    expect(layout.crossings).toBe(0);
  });

  it('untangles three levels', () => {
    const nodes = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((id) => ({ id }));
    const layout = layoutSankey({ nodes, links: [link('a', 'f'), link('b', 'e'), link('c', 'd'), link('d', 'i'), link('e', 'h'), link('f', 'g')] });
    expect(layout.crossings).toBe(0);
  });

  it.each(['right', 'down'] as const)('has no overlaps to the %s, with long titles and long links', (direction) => {
    const title = 'Un título muy largo que no cabe en una sola línea de la etiqueta del nodo y sigue';
    const layout = layoutSankey({
      nodes: [{ id: 'a', title }, { id: 'b', title: 'x'.repeat(200) }],
      links: [link('a', 'b', 5), link('b', 'c', 5), link('a', 'c', 50), link('a', 'd', 1), link('d', 'c', 1)],
      direction,
      detail: (v) => `${v} · 10 %`,
    });
    expect(clashes(layout)).toEqual([]);
    expect(layout.nodes[0]?.lines).toHaveLength(3);
    expect(layout.nodes[1]?.lines[0]?.endsWith('…')).toBe(true);
    const [a, b] = layout.nodes;
    if (direction === 'right') expect(b?.box.x).toBeGreaterThan(a?.box.x ?? 0);
    else expect(b?.box.y).toBeGreaterThan(a?.box.y ?? 0);
  });

  it('handles 60 nodes and 200 links quickly and without overlaps', () => {
    const links = big();
    const layout = layoutSankey({ nodes: [], links });
    expect(layout.nodes).toHaveLength(60);
    expect(layout.bands).toHaveLength(200);
    expect(clashes(layout)).toEqual([]);
    expect(layout.bands.every((b) => b.thickness >= 2 && !/NaN|Infinity/.test(b.path))).toBe(true);
  }, 30000);

  it('handles nothing, a lonely node and a very long chain', () => {
    expect(layoutSankey({ nodes: [], links: [] }).nodes).toEqual([]);
    expect(layoutSankey({ nodes: [{ id: 'a' }], links: [] }).nodes[0]?.box.height).toBe(2);
    const chain = Array.from({ length: 59 }, (_, i) => link(`n${i}`, `n${i + 1}`, 1e12));
    expect(layoutSankey({ nodes: [], links: chain }).nodes.at(-1)?.level).toBe(59);
  });
});

describe('sums over the largest number', () => {
  it('still have a size', () => {
    const { bounds, nodes } = layoutSankey({ nodes: [], links: [{ from: 'a', to: 'c', value: 1.7e308 }, { from: 'b', to: 'c', value: 1.7e308 }] });
    expect([bounds.y, bounds.height, ...nodes.map((n) => n.box.height)].every(Number.isFinite)).toBe(true);
  });
});
