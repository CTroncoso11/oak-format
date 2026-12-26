import { describe, expect, it } from 'vitest';
import { paintOrder } from '../stacking.js';
import { parseDiagram, renderDiagram } from './index.js';
import type { DiagramSpecInput } from '../types.js';

const rect = (id: string, z?: number) => ({ id, kind: 'rect' as const, x: 0, y: 0, width: 50, height: 30, ...(z === undefined ? {} : { z }) });

async function painted(input: DiagramSpecInput): Promise<string[]> {
  const { svg } = await renderDiagram(parseDiagram(input));
  return [...svg.matchAll(/<g class="oak-(?:node|shape)\b[^>]*data-id="([^"]+)"/g)].map((m) => m[1] ?? '').filter((id) => !id.endsWith('__note'));
}

const SPECS: Record<string, DiagramSpecInput> = {
  'flow with ties, negative z and shapes around the nodes': {
    type: 'flow',
    nodes: [{ id: 'a', label: 'A', z: 2 }, { id: 'b', label: 'B' }, { id: 'c', label: 'C', z: -3 }, { id: 'd', label: 'D', z: 2 }],
    edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd' }],
    shapes: [rect('low', -9), rect('mid', 1), rect('tie', 2), rect('top', 7), rect('zero')],
  },
  'flow without z': {
    type: 'flow',
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
    edges: [{ from: 'a', to: 'b' }],
    shapes: [rect('s1'), rect('s2')],
  },
  'architecture with nested zones': {
    type: 'architecture',
    nodes: [{ id: 'user', title: 'User', z: 5 }],
    zones: [
      { id: 'gcp', title: 'GCP', nodes: [{ id: 'api', title: 'API' }, { id: 'db', title: 'DB', z: -1 }], zones: [{ id: 'inner', title: 'Inner', nodes: [{ id: 'q', title: 'Q', z: 1 }] }] },
      { id: 'aws', title: 'AWS', nodes: [{ id: 's3', title: 'S3' }] },
    ],
    edges: [{ from: 'user', to: 'api' }],
    shapes: [rect('bg', -2), rect('fg', 3)],
  },
  'state with a composite and notes': {
    type: 'state',
    states: [
      { id: 'idle', label: 'Idle', note: 'espera', z: 4 },
      { id: 'busy', label: 'Busy', states: [{ id: 'one', label: 'One', note: 'uno' }, { id: 'two', label: 'Two', z: -1 }] },
      { id: 'done', label: 'Done' },
    ],
    transitions: [{ from: 'idle', to: 'one' }, { from: 'two', to: 'done' }],
    shapes: [rect('s', 2)],
  },
  'er with shapes': {
    type: 'er',
    entities: [{ id: 'user', label: 'User', z: 3, columns: [{ name: 'id', type: 'int', key: 'pk' }] }, { id: 'order', label: 'Order', columns: [{ name: 'id', type: 'int', key: 'pk' }] }],
    relations: [{ from: 'user', to: 'order' }],
    shapes: [rect('s', 1)],
  },
  'class with shapes': {
    type: 'class',
    classes: [{ id: 'A', label: 'A', z: 2 }, { id: 'B', label: 'B' }, { id: 'C', label: 'C', z: -2 }],
    relations: [{ from: 'A', to: 'B' }],
    shapes: [rect('s', 0), rect('t', 5)],
  },
};

describe('paintOrder matches the order the renderer paints', () => {
  for (const [name, input] of Object.entries(SPECS)) {
    it(name, async () => {
      expect(paintOrder(input)).toEqual(await painted(input));
    });
  }

  it('lists only free shapes for a diagram type without boxes', async () => {
    const input: DiagramSpecInput = { type: 'sequence', participants: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], steps: [{ from: 'a', to: 'b', label: 'hi' }], shapes: [rect('s1', 2), rect('s2', -1)] };
    expect(paintOrder(input)).toEqual(['s2', 's1']);
  });
});
