import { describe, expect, it } from 'vitest';
import type { DiagramSpecInput } from '../types.js';
import { parseDiagram, renderDiagram } from './index.js';

type Node = { id: string; label: string; z?: number };
type Shape = { id: string; kind: 'rect'; x: number; y: number; width: number; height: number; z?: number };

const flow = (nodes: Node[], shapes: Shape[] = []): DiagramSpecInput => ({
  type: 'flow',
  nodes,
  edges: [{ from: 'a', to: 'b' }],
  ...(shapes.length > 0 ? { shapes } : {}),
});
const rect = (id: string, z?: number): Shape => ({ id, kind: 'rect', x: 0, y: 0, width: 50, height: 30, ...(z === undefined ? {} : { z }) });
const node = (id: string, z?: number): Node => ({ id, label: id.toUpperCase(), ...(z === undefined ? {} : { z }) });

async function paint(input: DiagramSpecInput): Promise<string[]> {
  const { svg } = await renderDiagram(parseDiagram(input));
  return [...svg.matchAll(/<g class="oak-(?:node|shape)\b[^>]*data-id="([^"]+)"/g)].map((m) => m[1] ?? '');
}

describe('paint order by z', () => {
  it('without z keeps nodes first and shapes after, byte for byte', async () => {
    const plain = await renderDiagram(parseDiagram(flow([node('a'), node('b')], [rect('s')])));
    const zero = await renderDiagram(parseDiagram(flow([node('a', 0), node('b', 0)], [rect('s', 0)])));
    expect(zero.svg).toBe(plain.svg);
    expect(await paint(flow([node('a'), node('b')], [rect('s')]))).toEqual(['a', 'b', 's']);
  });

  it('sends a shape behind the nodes, below the connectors', async () => {
    const { svg } = await renderDiagram(parseDiagram(flow([node('a'), node('b')], [rect('bg', -1)])));
    expect(svg.indexOf('data-id="bg"')).toBeLessThan(svg.indexOf('class="oak-edge"'));
    expect(await paint(flow([node('a'), node('b')], [rect('bg', -1)]))).toEqual(['bg', 'a', 'b']);
  });

  it('puts a shape between nodes and keeps the layer for shapes above them all', async () => {
    const order = await paint(flow([node('a', 0), node('b', 5)], [rect('mid', 3), rect('top', 9), rect('low', 1)]));
    expect(order).toEqual(['a', 'low', 'mid', 'b', 'top']);
    const { svg } = await renderDiagram(parseDiagram(flow([node('a'), node('b', 5)], [rect('top', 9)])));
    expect(svg).toMatch(/<g class="oak-shapes"><g class="oak-shape[^>]*data-id="top"/);
  });

  it('brings a node over a shape and sorts nodes among themselves', async () => {
    expect(await paint(flow([node('a', 4), node('b')], [rect('s')]))).toEqual(['b', 's', 'a']);
  });

  it('keeps the old order for equal z', async () => {
    expect(await paint(flow([node('a', 2), node('b', 2)], [rect('s1', 2), rect('s2', 2)]))).toEqual(['a', 'b', 's1', 's2']);
  });

  it('orders shapes among themselves when there are no nodes with z', async () => {
    expect(await paint(flow([node('a'), node('b')], [rect('s1', 2), rect('s2', -2)]))).toEqual(['s2', 'a', 'b', 's1']);
  });

  it('sorts the other box diagrams and leaves zones where they are', async () => {
    const arch = parseDiagram({
      type: 'architecture',
      zones: [{ id: 'zn', title: 'Z', kind: 'gcp', nodes: [{ id: 'x', title: 'X', z: 3 }, { id: 'y', title: 'Y' }] }],
      nodes: [],
      edges: [],
    });
    const { svg } = await renderDiagram(arch);
    const ids = [...svg.matchAll(/<g class="oak-(?:node|zone)\b[^>]*data-id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(['zn', 'y', 'x']);
    const er = parseDiagram({ type: 'er', entities: [{ id: 'e1', columns: [{ name: 'id', type: 'int' }], z: 1 }, { id: 'e2', columns: [{ name: 'id', type: 'int' }] }], relations: [] });
    expect([...(await renderDiagram(er)).svg.matchAll(/<g class="oak-node"[^>]*data-id="([^"]+)"/g)].map((m) => m[1])).toEqual(['e2', 'e1']);
  });
});
