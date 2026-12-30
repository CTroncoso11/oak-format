import { describe, expect, it } from 'vitest';
import { FLOW_KINDS } from '../model/kinds.js';
import { FlowSpecSchema, type FlowSpec, type RenderedDiagram } from '../types.js';
import { renderFlow } from './flow.js';
import { routeFromContext } from './route.js';
import type { Box } from './geometry.js';
import { boxesOf, contains, count, drawnEdges, example, first, isOrthogonal, last, onBorder, overlappingPairs, routeMeta, svgFrame } from './test-helpers.js';

const spec = (input: unknown): FlowSpec => FlowSpecSchema.parse(input);
const ingest = spec(example('flow'));

const expectStructure = (out: RenderedDiagram, s: FlowSpec): void => {
  const nodes = boxesOf(out.svg, 'oak-node');
  expect([...nodes.keys()].sort()).toEqual(s.nodes.map((n) => n.id).sort());
  expect(overlappingPairs(nodes)).toEqual([]);
  const lanes = boxesOf(out.svg, 'oak-lane');
  for (const lane of s.lanes ?? []) {
    const lb = lanes.get(lane.id);
    expect(lb, lane.id).toBeDefined();
    for (const id of lane.nodes) if (lb) expect(contains(lb, nodes.get(id) as Box), `${id} in ${lane.id}`).toBe(true);
  }
  const frame = svgFrame(out.svg);
  expect(frame.width).toBe(frame.viewBox[2]);
  expect(frame.height).toBe(frame.viewBox[3]);
  expect(out.width).toBeGreaterThan(0);
  expect(out.height).toBeGreaterThan(0);
  const [vx, vy, vw, vh] = frame.viewBox;
  const view: Box = { x: vx, y: vy, width: vw, height: vh };
  for (const [id, b] of nodes) expect(contains(view, b, 1), `${id} inside viewBox`).toBe(true);
};

describe('renderFlow', () => {
  it('renders the ingest example with every node, lane and edge', async () => {
    const out = await renderFlow(ingest);
    expect(out.svg).toContain('data-oak="flow"');
    expectStructure(out, ingest);
    expect(count(out.svg, /<g class="oak-edge"/g)).toBe(ingest.edges.length);
    expect(count(out.svg, /<g class="oak-lane"/g)).toBe(ingest.lanes?.length ?? 0);
  });

  it('starts and ends every edge on the border of its nodes', async () => {
    const out = await renderFlow(ingest);
    const nodes = boxesOf(out.svg, 'oak-node');
    const ends = drawnEdges(out.svg);
    expect(ends).toHaveLength(ingest.edges.length);
    for (const { index, start, end } of ends) {
      const e = ingest.edges[index];
      expect(e).toBeDefined();
      if (!e) continue;
      for (const [id, p] of [[e.from, start], [e.to, end]] as const) {
        const b = nodes.get(id) as Box;
        const kind = ingest.nodes.find((n) => n.id === id)?.kind;
        // A diamond is not its box: its border is where the shares of the way from its middle add up to one.
        const off = Math.abs((2 * (p.x - b.x)) / b.width - 1) + Math.abs((2 * (p.y - b.y)) / b.height - 1);
        expect(kind === 'decision' ? Math.abs(off - 1) < 0.05 : onBorder(p, b, 2), `e${index} at ${id}`).toBe(true);
      }
    }
  });

  it('draws start, end, decision, fork and note shapes', async () => {
    const out = await renderFlow(
      spec({
        type: 'flow',
        nodes: [
          { id: 's', kind: 'start' },
          { id: 'd', kind: 'decision', label: '¿Ok?' },
          { id: 'f', kind: 'fork' },
          { id: 'n', kind: 'note', label: 'Nota' },
          { id: 'e', kind: 'end' },
        ],
        edges: [
          { from: 's', to: 'd' },
          { from: 'd', to: 'f', label: 'sí' },
          { from: 'f', to: 'e' },
          { from: 'n', to: 'd', kind: 'plain' },
        ],
      }),
    );
    expect(out.svg).toMatch(/data-id="s"[^>]*><ellipse class="start"[^>]*rx="12"[^>]*data-body/);
    expect(out.svg).toMatch(/data-id="e"[^>]*><ellipse class="end-outer"[^>]*data-body\/><ellipse class="end-inner"/);
    expect(out.svg).toMatch(/data-id="d"[^>]*><path class="dec" d="M[^"]+Z"/);
    expect(out.svg).toMatch(/data-id="f"[^>]*><rect class="bar"/);
    expect(out.svg).toMatch(/data-id="n"[^>]*><path class="act"/);
    const nodes = boxesOf(out.svg, 'oak-node');
    expect(nodes.get('s')).toMatchObject({ width: 24, height: 24 });
    expect(nodes.get('e')).toMatchObject({ width: 24, height: 24 });
    expect(nodes.get('f')).toMatchObject({ width: 8, height: 80 });
    expect(out.svg).toContain('>[sí]</text>');
  });

  it('turns fork bars horizontal when the flow goes down', async () => {
    const out = await renderFlow(spec({ type: 'flow', direction: 'down', nodes: [{ id: 'a', label: 'A' }, { id: 'f', kind: 'fork' }], edges: [{ from: 'a', to: 'f' }] }));
    const nodes = boxesOf(out.svg, 'oak-node');
    expect(nodes.get('f')).toMatchObject({ width: 80, height: 8 });
    expect((nodes.get('a')?.y ?? 0) < (nodes.get('f')?.y ?? 0)).toBe(true);
  });

  it('wraps guards of decision edges in brackets once', async () => {
    const out = await renderFlow(ingest);
    expect(out.svg).toContain('>[valid]</text>');
    expect(out.svg).toContain('>[invalid]</text>');
    const already = await renderFlow(
      spec({ type: 'flow', nodes: [{ id: 'd', kind: 'decision', label: '?' }, { id: 'a', label: 'A' }], edges: [{ from: 'd', to: 'a', label: '[x > 1]' }] }),
    );
    expect(already.svg).toContain('>[x &gt; 1]</text>');
    expect(already.svg).not.toContain('>[[');
  });

  it('shows status tags for existing and open steps and recolours proposed and risky ones', async () => {
    const out = await renderFlow(
      spec({
        type: 'flow',
        nodes: [
          { id: 'a', label: 'A', status: 'exist' },
          { id: 'b', label: 'B', status: 'open' },
          { id: 'c', label: 'C', status: 'prop' },
          { id: 'd', label: 'D', status: 'risk' },
        ],
        edges: [],
      }),
    );
    expect(out.svg).toContain('class="tg-exist"');
    expect(out.svg).toContain('>Implementado</text>');
    expect(out.svg).toContain('class="tg-open"');
    expect(out.svg).toMatch(/data-id="c"[^>]*><rect class="n-prop"/);
    expect(out.svg).toMatch(/data-id="d"[^>]*><rect class="n-risk"/);
    expect(out.svg).not.toContain('tg-prop');
    expect(out.svg).not.toContain('tg-risk');
  });

  it('builds the legend only from what the diagram uses', async () => {
    const out = await renderFlow(ingest);
    expect(out.legend).toContain('Acción');
    expect(out.legend).toContain('Decisión');
    expect(out.legend).toContain('Paso propuesto');
    expect(out.legend).toContain('[guarda] condición de salida');
    expect(out.legend).toContain('Propuesta');
    expect(out.legend).not.toContain('Flujo de datos');
    expect(out.legend).not.toContain('Riesgo');

    const bare = await renderFlow(spec({ type: 'flow', nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b' }] }));
    expect(bare.legend).toContain('Acción');
    expect(bare.legend).not.toContain('Decisión');
    expect(bare.legend).not.toContain('guarda');

    const off = await renderFlow(spec({ ...ingest, legend: false }));
    expect(off.legend).toBe('');
  });

  it('stacks lanes vertically for a right-to-left flow, one below the other', async () => {
    const out = await renderFlow(ingest);
    const lanes = boxesOf(out.svg, 'oak-lane');
    const ingestLane = lanes.get('ingest');
    const pgLane = lanes.get('pg');
    expect(ingestLane && pgLane && ingestLane.y + ingestLane.height <= pgLane.y).toBe(true);
    expect(ingestLane?.width).toBe(pgLane?.width);
  });

  it('lays lanes as columns when the flow goes down', async () => {
    const down = spec({ ...ingest, direction: 'down', aspect: undefined });
    const out = await renderFlow(down);
    expectStructure(out, down);
  });

  it('puts nodes outside any lane into an untitled lane', async () => {
    const s = spec({ ...ingest, nodes: [...ingest.nodes, { id: 'loose', label: 'Suelto' }], edges: [...ingest.edges, { from: 'end1', to: 'loose', kind: 'ret' }] });
    const out = await renderFlow(s);
    expectStructure(out, s);
    expect(boxesOf(out.svg, 'oak-lane').has('__loose')).toBe(false);
  });

  it('keeps pinned positions, lanes around them and routable edges', async () => {
    const s = spec({ ...ingest, positions: { recv: { x: 120, y: 30 }, upsert: { x: 900, y: 400 } } });
    const out = await renderFlow(s);
    const nodes = boxesOf(out.svg, 'oak-node');
    expect(nodes.get('recv')).toMatchObject({ x: 120, y: 30 });
    expect(nodes.get('upsert')).toMatchObject({ x: 900, y: 400 });
    const lanes = boxesOf(out.svg, 'oak-lane');
    for (const lane of s.lanes ?? []) for (const id of lane.nodes) expect(contains(lanes.get(lane.id) as Box, nodes.get(id) as Box), id).toBe(true);
    const ctx = routeMeta(out.svg);
    expect(ctx).toBeDefined();
    if (!ctx) return;
    expect(ctx.leaves.upsert).toMatchObject({ x: 900, y: 400 });
    for (const [id, e] of routeFromContext(ctx)) {
      const edge = s.edges[Number(id.slice(1))];
      expect(isOrthogonal(e.points), id).toBe(true);
      if (edge) {
        expect(onBorder(first(e.points), nodes.get(edge.from) as Box), `${id} start`).toBe(true);
        expect(onBorder(last(e.points), nodes.get(edge.to) as Box), `${id} end`).toBe(true);
      }
    }
  });

  it('marks decisions, start and end nodes as centered in the route metadata', async () => {
    const ctx = routeMeta((await renderFlow(ingest)).svg);
    expect(ctx?.centered.sort()).toEqual(['changed', 'end1', 'end2', 'start', 'valid']);
    expect(ctx?.obstacles.map((o) => o.members)).toEqual(ingest.lanes?.map((l) => l.nodes));
  });

  it('draws every flow kind with exactly one selection body', async () => {
    const nodes = FLOW_KINDS.map((kind, i) => ({ id: `n${i}`, kind, label: 'Texto' }));
    const out = await renderFlow(spec({ type: 'flow', nodes, edges: [] }));
    for (let i = 0; i < FLOW_KINDS.length; i++) {
      const kind = FLOW_KINDS[i];
      const group = new RegExp(`<g class="oak-node" data-id="n${i}"[^>]*>([\\s\\S]*?)<\\/g>`).exec(out.svg)?.[1] ?? '';
      expect((group.match(/\bdata-body(?=[\s/>])/g) ?? []).length, kind).toBe(1);
    }
    const groupOf = (id: string): string => new RegExp(`<g class="oak-node" data-id="${id}"[^>]*>([\\s\\S]*?)<\\/g>`).exec(out.svg)?.[1] ?? '';
    expect(groupOf('n' + FLOW_KINDS.indexOf('decision'))).toMatch(/<path class="dec"[^>]*data-body/);
    expect(groupOf('n' + FLOW_KINDS.indexOf('connector'))).toMatch(/<ellipse[^>]*data-body/);
    expect(groupOf('n' + FLOW_KINDS.indexOf('database'))).toMatch(/^<path[^>]*data-body/);
    expect(groupOf('n' + FLOW_KINDS.indexOf('annotation'))).toMatch(/<rect class="ann-hit oak-ann-hit"[^>]*data-body/);
    expect(groupOf('n' + FLOW_KINDS.indexOf('multi-document'))).toContain('class="oak-body" data-body');
  });

  it('honours w and h overrides with the max rule', async () => {
    const out = await renderFlow(spec({ type: 'flow', nodes: [{ id: 'a', label: 'A', w: 260, h: 120 }, { id: 's', kind: 'start', w: 40, h: 40 }], edges: [] }));
    const nodes = boxesOf(out.svg, 'oak-node');
    expect(nodes.get('a')).toMatchObject({ width: 260, height: 120 });
    expect(nodes.get('s')).toMatchObject({ width: 40, height: 40 });
  });

  it('wraps a narrow action width and grows its height', async () => {
    const label = 'uno dos tres cuatro cinco seis siete ocho nueve diez';
    const wide = await renderFlow(spec({ type: 'flow', nodes: [{ id: 'a', label }], edges: [] }));
    const narrow = await renderFlow(spec({ type: 'flow', nodes: [{ id: 'a', label, w: 80 }], edges: [] }));
    const group = (svg: string): string => /<g class="oak-node" data-id="a"[^>]*>([\s\S]*?)<\/g>/.exec(svg)?.[1] ?? '';
    const lines = (svg: string): number => (group(svg).match(/<text\b/g) ?? []).length;
    expect(lines(narrow.svg)).toBeGreaterThan(lines(wide.svg));
    const wb = boxesOf(wide.svg, 'oak-node').get('a');
    const nb = boxesOf(narrow.svg, 'oak-node').get('a');
    expect(nb?.width).toBe(120);
    expect((nb?.height ?? 0)).toBeGreaterThanOrEqual(wb?.height ?? 0);
  });

  it('rejects unknown edge endpoints, unknown lane nodes, duplicated ids and nodes in two lanes', async () => {
    const base = { type: 'flow', nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b' }] };
    await expect(renderFlow(spec({ ...base, edges: [{ from: 'a', to: 'zz' }] }))).rejects.toThrow('no existe el nodo "zz"');
    await expect(renderFlow(spec({ ...base, lanes: [{ id: 'l', title: 'L', nodes: ['a', 'q'] }] }))).rejects.toThrow('Carril "l": no existe el nodo "q".');
    await expect(renderFlow(spec({ ...base, nodes: [...base.nodes, { id: 'a' }] }))).rejects.toThrow('Id repetido: "a".');
    await expect(
      renderFlow(spec({ ...base, lanes: [{ id: 'l1', title: 'L1', nodes: ['a'] }, { id: 'l2', title: 'L2', nodes: ['a', 'b'] }] })),
    ).rejects.toThrow('El nodo "a" está en dos carriles.');
  });
});

describe('renderFlow with lanes and manual paths', () => {
  const laned = (edges: unknown[]): FlowSpec =>
    spec({
      type: 'flow',
      nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }, { id: 'd', label: 'D' }],
      lanes: [
        { id: 'l1', title: 'Uno', nodes: ['a', 'b'] },
        { id: 'l2', title: 'Dos', nodes: ['c', 'd'] },
      ],
      edges,
    });
  const plain = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c', label: 'cruza' }, { from: 'c', to: 'd' }];
  const edgeGroup = (svg: string, index: number): string => new RegExp(`<g class="oak-edge" data-index="${index}"[^]*?</g>`).exec(svg)?.[0] ?? '';
  const labelBox = (svg: string, index: number): Box | undefined => {
    const m = new RegExp(`<g class="oak-elabel" data-index="${index}" data-x="(-?[\\d.]+)" data-y="(-?[\\d.]+)" data-w="(-?[\\d.]+)" data-h="(-?[\\d.]+)"`).exec(svg);
    return m ? { x: Number(m[1]), y: Number(m[2]), width: Number(m[3]), height: Number(m[4]) } : undefined;
  };

  it('passes in-lane and cross-lane edges through via points given in drawing coordinates', async () => {
    const out = await renderFlow(
      laned([
        { from: 'a', to: 'b', route: 'straight', via: [{ x: 300, y: -40 }] },
        { from: 'b', to: 'c', label: 'cruza', route: 'straight', via: [{ x: 700, y: 500 }] },
        { from: 'c', to: 'd' },
      ]),
    );
    expect(edgeGroup(out.svg, 0)).toContain('Q300 -40 ');
    expect(edgeGroup(out.svg, 1)).toContain('Q700 500 ');
  });

  it('honours exit, enter and labelAt on a cross-lane edge, as the router lays it', async () => {
    const out = await renderFlow(laned([plain[0], { from: 'b', to: 'c', label: 'cruza', exit: 'right', enter: 'left', labelAt: 0.25 }, plain[2]]));
    const nodes = boxesOf(out.svg, 'oak-node');
    const b = nodes.get('b') as Box;
    const c = nodes.get('c') as Box;
    const cross = drawnEdges(out.svg).find((e) => e.index === 1);
    expect(cross?.start.x).toBe(b.x + b.width);
    expect(cross?.end.x).toBe(c.x);
    const ctx = routeMeta(out.svg);
    if (!ctx) throw new Error('no route metadata');
    const laid = routeFromContext({ ...ctx, edges: ctx.edges.filter((e) => e.id === 'e1') }).get('e1');
    expect(laid?.label).toBeDefined();
    expect(labelBox(out.svg, 1)).toEqual(laid?.label);
  });

  it('draws an edge without manual data as before, or out of the way of the manual one', async () => {
    const before = await renderFlow(laned(plain));
    const after = await renderFlow(laned([plain[0], { ...plain[1], via: [{ x: 700, y: 500 }], labelAt: 0.5 }, plain[2]]));
    expect(edgeGroup(after.svg, 0)).toBe(edgeGroup(before.svg, 0));
    const [manual, other] = [1, 2].map((index) => drawnEdges(after.svg).find((e) => e.index === index));
    expect(Math.abs((manual?.end.y ?? 0) - (other?.start.y ?? 0))).toBeGreaterThanOrEqual(12);
    expect(edgeGroup(after.svg, 1)).not.toBe(edgeGroup(before.svg, 1));
  });
});
