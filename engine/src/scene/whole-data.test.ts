import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyMotion } from '../motion/apply.js';
import { motionOptionsOf } from '../motion/options.js';
import { parseOak } from '../dsl/index.js';
import { readDiagram } from '../read-diagram.js';
import { parseDiagram, renderDiagram } from '../render/index.js';
import type { DiagramSpec } from '../types.js';
import { buildScene, sceneSourceOf } from './index.js';

/* The parts of `format 3` together, from the text to what a file plays. */

const example = (name: string): DiagramSpec => parseDiagram(parseOak(readFileSync(new URL(`../../examples/${name}.oak`, import.meta.url), 'utf8')).data);

async function played(spec: DiagramSpec) {
  const { svg } = await renderDiagram(spec);
  const source = sceneSourceOf(spec);
  if (!source) throw new Error('without a scene');
  return { svg, scene: buildScene(svg, source, 'scene'), moving: applyMotion(svg, motionOptionsOf(spec, { hover: false })) };
}

describe('data that changes in a scene', () => {
  it('a chart next to the boxes is drawn again on the way to each change', async () => {
    const { scene } = await played(example('grafico-junto-al-diagrama'));
    const slots = scene.contents ?? [];
    expect(slots).toHaveLength(3);
    for (const { frames } of slots) expect(frames.length).toBeGreaterThan(5);
  });

  it('a topic with only `animate` plays its events, and stays still for who asks for less motion', async () => {
    const { moving } = await played(example('topic-pedidos'));
    expect(moving).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(moving).not.toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('a `set` with only metrics moves the meter and no look', async () => {
    const spec = parseDiagram({
      type: 'architecture',
      format: 3,
      nodes: [{ id: 'api', title: 'API', meter: 'cpu', value: 10, limits: { max: 100 } }],
      edges: [],
      animate: { preset: 'scene', steps: [{ actions: [{ do: 'set', on: 'api', metrics: { cpu: 90 }, overMs: 500 }] }] },
    });
    const { scene } = await played(spec);
    expect(scene.contents).toHaveLength(1);
    expect(scene.tracks).toEqual([]);
  });
});

describe('what a connection carries', () => {
  it('is said next to its line, and only with a body', async () => {
    const spec = example('compra-con-datos');
    const { svg } = await renderDiagram(spec);
    expect(svg.match(/oak-body-mark/g)).toHaveLength(1);
    expect(svg).toContain('>json<');
    const { svg: bare } = await renderDiagram({ ...spec, bodies: {}, ...(spec.type === 'architecture' ? { edges: spec.edges.map(({ body: _body, ...edge }) => edge) } : {}) });
    expect(bare).not.toContain('oak-body-mark');
  });
});

describe('the steps of a funnel', () => {
  const notices = (query: string): string[] =>
    readDiagram(parseOak(`chart funnel format 3\ndataset p\n  columns estado text, n number, m number\n  row creado, 2, 1\ndata p [${query}]\n`).data).notices.map(({ message }) => message);
  it('are values with `by`, and columns without it', () => {
    expect(notices('by: estado, steps: [creado, otro]')).toEqual([]);
    expect(notices('steps: [n, m]')).toEqual([]);
    expect(notices('steps: [n, otra]')).toHaveLength(1);
  });
});
