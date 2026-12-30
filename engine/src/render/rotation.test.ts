import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DiagramSpecSchema, type DiagramSpecInput, type RenderedDiagram } from '../types.js';
import { FREE_SHAPE_KINDS } from '../model/kinds.js';
import { effectsRoom } from './effects.js';
import { roundedPathData, type Box, type Point } from './geometry.js';
import { renderDiagram } from './index.js';
import { routeDrawing } from './corner-loops.js';
import type { RouteContext } from './route.js';
import { bodyGap, boxesOf, contains, overlappingPairs, routeMeta, svgFrame } from './test-helpers.js';
import { footprints, touchesBody } from './turn.js';

const draw = (input: DiagramSpecInput): Promise<RenderedDiagram> => renderDiagram(DiagramSpecSchema.parse(input), { editor: true });
const ANGLES = [15, 45, 90, 200];
const TOUCH = 0.75;

const contextOf = (svg: string): RouteContext => {
  const ctx = routeMeta(svg);
  if (!ctx) throw new Error('no route context');
  return ctx;
};

interface Drawn {
  index: number;
  from: string;
  to: string;
  d: string;
}

const linesOf = (svg: string): Drawn[] =>
  [...svg.matchAll(/<g class="oak-edge" data-index="(\d+)" data-from="([^"]+)" data-to="([^"]+)"[^>]*>.*?<path class="oak-hit" d="([^"]+)"/g)].map((m) => ({ index: Number(m[1]), from: m[2] ?? '', to: m[3] ?? '', d: m[4] ?? '' }));

function endsOf(d: string): [Point, Point] {
  const n = (d.match(/-?[\d.]+/g) ?? []).map(Number);
  return [{ x: n[0] ?? NaN, y: n[1] ?? NaN }, { x: n[n.length - 2] ?? NaN, y: n[n.length - 1] ?? NaN }];
}

/** Every line touches the body of its turned ends, and nothing turned overlaps or leaves the frame. */
function checkDrawing({ svg }: RenderedDiagram): void {
  const { leaves, turns = {} } = contextOf(svg);
  for (const line of linesOf(svg)) {
    const [start, end] = endsOf(line.d);
    for (const [id, p] of [[line.from, start], [line.to, end]] as const) {
      const box = leaves[id];
      if (box && turns[id]) expect(bodyGap(p, box, turns[id]), `${line.from} → ${line.to} at ${id}`).toBeLessThan(TOUCH);
    }
  }
  const rooms = footprints(boxesOf(svg, 'oak-node'), turns);
  expect(overlappingPairs(rooms)).toEqual([]);
  const [x, y, width, height] = svgFrame(svg).viewBox;
  for (const [id, room] of rooms) expect(contains({ x, y, width, height }, room), id).toBe(true);
}

const families = (rotate: number): Record<string, DiagramSpecInput> => ({
  flow: {
    type: 'flow',
    nodes: [{ id: 's', kind: 'start', rotate }, { id: 'a', label: 'Leer el pedido completo', rotate }, { id: 'd', kind: 'decision', label: '¿Hay stock?', rotate }, { id: 'b', label: 'Reservar', rotate }, { id: 'e', kind: 'end', label: 'Fin', rotate }],
    edges: [{ from: 's', to: 'a' }, { from: 'a', to: 'd', label: 'pedido' }, { from: 'd', to: 'b', label: 'sí' }, { from: 'd', to: 'e', label: 'no', route: 'curved' }, { from: 'b', to: 'e', route: 'straight' }, { from: 'b', to: 'b' }],
  },
  lanes: {
    type: 'flow',
    lanes: [{ id: 'l1', title: 'Tienda', nodes: ['a', 'd'] }, { id: 'l2', title: 'Bodega', nodes: ['b', 'c'] }],
    nodes: [{ id: 'a', label: 'Crear la orden de venta', rotate }, { id: 'd', kind: 'decision', label: '¿Ok?', rotate }, { id: 'b', label: 'Preparar la caja', rotate }, { id: 'c', label: 'Despachar', rotate }],
    edges: [{ from: 'a', to: 'd' }, { from: 'd', to: 'b', label: 'sí' }, { from: 'b', to: 'c' }, { from: 'a', to: 'c' }],
  },
  architecture: {
    type: 'architecture',
    nodes: [{ id: 'x', title: 'Cliente externo', rotate }],
    zones: [{ id: 'z', title: 'Zona', kind: 'gcp', nodes: [{ id: 'a', title: 'API de precios', rotate }, { id: 'b', title: 'Base', kind: 'database', rotate }, { id: 'p', title: 'Persona', kind: 'person', rotate }] }],
    edges: [{ from: 'x', to: 'a' }, { from: 'a', to: 'b' }, { from: 'a', to: 'p' }, { from: 'x', to: 'p', exit: 'top', enter: 'bottom' }],
  },
  er: {
    type: 'er',
    entities: [{ id: 'c', columns: [{ name: 'id', type: 'int', key: 'pk' }], rotate }, { id: 'p', columns: [{ name: 'id' }, { name: 'c_id' }], rotate }, { id: 'r', kind: 'relationship', label: 'tiene', rotate }],
    relations: [{ from: 'c', to: 'p', fromCard: 'one', toCard: 'zero-many' }, { from: 'p', to: 'r' }, { from: 'p', to: 'p', fromCard: 'one', toCard: 'many', label: 'padre' }, { from: 'p', to: 'p' }],
  },
  class: {
    type: 'class',
    classes: [{ id: 'Animal', methods: ['+comer()'], rotate }, { id: 'Perro', rotate }, { id: 'Usar', kind: 'usecase', label: 'Usar la app', rotate }],
    relations: [{ from: 'Perro', to: 'Animal', kind: 'inheritance' }, { from: 'Animal', to: 'Usar', kind: 'association', fromCard: '1', toCard: '0..*' }, { from: 'Perro', to: 'Perro', kind: 'association' }],
  },
  state: {
    type: 'state',
    states: [{ id: 'i', kind: 'start', rotate }, { id: 'esp', label: 'Esperando', rotate, note: 'Nota' }, { id: 'ch', kind: 'choice', rotate }, { id: 'comp', states: [{ id: 'x1', rotate }, { id: 'x2', label: 'Dos dentro', rotate }] }, { id: 'f', kind: 'end', rotate }],
    transitions: [{ from: 'i', to: 'esp' }, { from: 'esp', to: 'ch' }, { from: 'ch', to: 'x1' }, { from: 'x1', to: 'x2' }, { from: 'ch', to: 'f' }, { from: 'x2', to: 'f' }],
  },
});

const FAMILIES = Object.keys(families(0));

describe.each(FAMILIES)('%s with turned nodes', (family) => {
  const specOf = (rotate: number): DiagramSpecInput => families(rotate)[family] as DiagramSpecInput;

  it.each(ANGLES)('laid out automatically at %d°: touches, holds and overlaps nothing', async (angle) => {
    checkDrawing(await draw(specOf(angle)));
  });

  it.each(ANGLES)('at saved positions and %d°: the positions stay those of the unrotated boxes', async (angle) => {
    const auto = await draw(specOf(angle));
    const positions = Object.fromEntries([...boxesOf(auto.svg, 'oak-node')].map(([id, b]) => [id, { x: b.x, y: b.y }]));
    const out = await draw({ ...specOf(angle), positions } as DiagramSpecInput);
    checkDrawing(out);
    expect(Object.fromEntries([...boxesOf(out.svg, 'oak-node')].map(([id, b]) => [id, { x: b.x, y: b.y }]))).toEqual(positions);
  });

  it('gives the editor the context that draws the same lines', async () => {
    const auto = await draw(specOf(45));
    const positions = Object.fromEntries([...boxesOf(auto.svg, 'oak-node')].map(([id, b]) => [id, { x: b.x, y: b.y }]));
    const { svg } = await draw({ ...specOf(45), positions } as DiagramSpecInput);
    const laid = routeDrawing(contextOf(svg), family === 'lanes' ? 'flow' : family, false);
    const roomyLoops = family === 'er' || family === 'class';
    for (const line of linesOf(svg)) {
      if (roomyLoops && line.from === line.to) continue;
      expect(roundedPathData(laid.get(`e${line.index}`)?.points ?? [])).toBe(line.d);
    }
  });

  it('draws a full turn as no turn at all', async () => {
    expect(await draw(specOf(360))).toEqual(await draw(specOf(0)));
  });
});

describe('groups', () => {
  it('hold the room of their turned nodes', async () => {
    for (const positions of [undefined, { a: { x: 0, y: 0 }, b: { x: 300, y: 0 } }]) {
      const { svg } = await draw({ type: 'architecture', edges: [], zones: [{ id: 'z', title: 'Z', kind: 'gcp', nodes: [{ id: 'a', title: 'Un nombre bastante largo', rotate: 90 }, { id: 'b', title: 'B' }] }], ...(positions ? { positions } : {}) });
      const zone = boxesOf(svg, 'oak-zone').get('z') as Box;
      for (const room of footprints(boxesOf(svg, 'oak-node'), contextOf(svg).turns).values()) expect(contains(zone, room)).toBe(true);
    }
  });
});

describe('texts at the ends of a class relation', () => {
  it.each(ANGLES)('stay off a body turned %d°', async (angle) => {
    const { svg } = await draw({
      type: 'class',
      classes: [{ id: 'a', rotate: angle }, { id: 'b', rotate: angle }],
      relations: [{ from: 'a', to: 'b', kind: 'association', fromCard: '1..100', toCard: '0..100' }],
    });
    const { leaves, turns = {} } = contextOf(svg);
    const texts = [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" class="t-edge cls-mult"( text-anchor="end")?>/g)];
    expect(texts).toHaveLength(2);
    for (const [, x, y, end] of texts) {
      const area = { x: Number(x) - (end ? 25 : 0), y: Number(y) - 8, width: 25, height: 8 };
      for (const id of ['a', 'b']) expect(touchesBody(area, leaves[id] as Box, turns[id] ?? { angle: 0 })).toBe(false);
    }
  });
});

describe('free arrows tied to turned elements', () => {
  const kinds = FREE_SHAPE_KINDS.filter((k) => k !== 'arrow' && k !== 'icon' && k !== 'text' && k !== 'table' && k !== 'list');
  const arrowContext = (svg: string): RouteContext => {
    const raw = /<metadata class="oak-arrows">([^<]*)<\/metadata>/.exec(svg)?.[1] ?? '';
    return JSON.parse(raw.replace(/&quot;/g, '"')) as RouteContext;
  };
  const arrowEnds = (svg: string, id: string): [Point, Point] => {
    const m = new RegExp(`data-id="${id}"[^>]*data-ends="([^"]+)"`).exec(svg)?.[1] ?? '';
    const [x = NaN, y = NaN, x2 = NaN, y2 = NaN] = m.split(',').map(Number);
    return [{ x, y }, { x: x2, y: y2 }];
  };

  it.each(kinds)('touch a turned %s with every route', async (kind) => {
    const own = kind === 'chart' ? { chart: 'bar' as const, data: { from: 'd', by: 'x' } } : { text: 'hola' };
    const file = kind === 'chart' ? { format: 3, datasets: { d: { columns: [{ name: 'x', type: 'text' as const }], rows: [['a']] } } } : {};
    for (const rotate of ANGLES) {
      const { svg } = await draw({
        type: 'flow',
        ...file,
        nodes: [],
        edges: [],
        shapes: [
          { id: 'a', kind, x: 0, y: 0, width: 140, height: 80, rotate, ...own },
          { id: 'b', kind: 'rect', x: 420, y: 90, width: 140, height: 80, rotate },
          ...(['ortho', 'straight', 'curved'] as const).map((route) => ({ id: route, kind: 'arrow' as const, x: 0, y: 0, x2: 1, y2: 1, from: 'a', to: 'b', route })),
        ],
      });
      const { leaves, turns = {} } = arrowContext(svg);
      for (const route of ['ortho', 'straight', 'curved']) {
        const [start, end] = arrowEnds(svg, route);
        expect(bodyGap(start, leaves.a as Box, turns.a), `${kind} ${route} ${rotate}`).toBeLessThan(TOUCH);
        expect(bodyGap(end, leaves.b as Box, turns.b), `${kind} ${route} ${rotate}`).toBeLessThan(TOUCH);
      }
    }
  });

  it('touch the diamond of a turned decision, not its box', async () => {
    const { svg } = await draw({
      type: 'flow',
      nodes: [{ id: 'd', kind: 'decision', label: '¿Sí?', rotate: 30 }],
      edges: [],
      positions: { d: { x: 0, y: 0 } },
      shapes: [{ id: 's', kind: 'rect', x: 400, y: 10 }, { id: 'f', kind: 'arrow', x: 0, y: 0, x2: 0, y2: 0, from: 's', to: 'd' }],
    });
    const { leaves, turns = {} } = arrowContext(svg);
    expect(turns.d?.outline).toBeDefined();
    expect(bodyGap(arrowEnds(svg, 'f')[1], leaves.d as Box, turns.d)).toBeLessThan(TOUCH);
  });
});

describe('the frame', () => {
  it('holds a turned shape and the shadows of nodes and shapes', async () => {
    const shape = { x: 0, y: 0, width: 300, height: 40 };
    const { svg } = await draw({
      type: 'architecture',
      nodes: [{ id: 'n', title: 'N', shadow: 'deep', rotate: 90 }],
      zones: [],
      edges: [],
      positions: { n: { x: 500, y: 0 } },
      shapes: [{ id: 's', kind: 'rect', ...shape, rotate: 90, shadow: 'hard' }],
    });
    const [x, y, width, height] = svgFrame(svg).viewBox;
    const node = boxesOf(svg, 'oak-node').get('n') as Box;
    expect(contains({ x, y, width, height }, effectsRoom({ rotate: 90, shadow: 'hard' }, shape))).toBe(true);
    expect(contains({ x, y, width, height }, effectsRoom({ rotate: 90, shadow: 'deep' }, node))).toBe(true);
  });

  it('holds the lines that go around a turned node', async () => {
    const { svg } = await draw({ type: 'architecture', zones: [], nodes: [{ id: 'a', title: 'A', rotate: 45 }], edges: [{ from: 'a', to: 'a' }], positions: { a: { x: 0, y: 0 } } });
    const [x, y, width] = svgFrame(svg).viewBox;
    const line = linesOf(svg)[0]?.d.match(/-?[\d.]+/g)?.map(Number) ?? [];
    expect(Math.min(...line.filter((_, i) => i % 2 === 1))).toBeGreaterThan(y);
    expect(Math.max(...line.filter((_, i) => i % 2 === 0))).toBeLessThan(x + width);
  });

  it('leaves each shadow the room its filter in defs.svg needs', () => {
    const defs = readFileSync(new URL('../../assets/defs.svg', import.meta.url), 'utf8');
    for (const shadow of ['soft', 'deep', 'hard'] as const) {
      const m = new RegExp(`id="oak-shadow-${shadow}"[^>]*><feDropShadow dx="([\\d.]+)" dy="([\\d.]+)" stdDeviation="([\\d.]+)"`).exec(defs);
      const [dx = NaN, dy = NaN, blur = NaN] = (m ?? []).slice(1).map(Number);
      const reach = 3 * blur;
      const box = { x: 0, y: 0, width: 100, height: 50 };
      const falls = { x: Math.min(0, dx - reach), y: Math.min(0, dy - reach), width: 0, height: 0 };
      expect(effectsRoom({ shadow }, box)).toEqual({ ...falls, width: 100 + dx + reach - falls.x, height: 50 + dy + reach - falls.y });
    }
  });
});

describe('ids that every object knows', () => {
  it.each([undefined, 45])('are drawn as any other, next to a node turned %s', async (rotate) => {
    for (const id of ['constructor', 'toString', 'valueOf']) {
      const nodes = [{ id: 'a', ...(rotate === undefined ? {} : { rotate }) }, { id }];
      const edges = [{ from: 'a', to: id }];
      for (const positions of [undefined, { a: { x: 0, y: 0 } }, { a: { x: 0, y: 0 }, [id]: { x: 300, y: 0 } }]) {
        const { svg } = await draw({ type: 'flow', nodes, edges, ...(positions ? { positions } : {}) });
        expect(svg).not.toContain('NaN');
        expect(svgFrame(svg).viewBox[2]).toBeGreaterThan(100);
      }
    }
  });
});

describe('the marks of a relation', () => {
  const mark = (svg: string, end: 'start' | 'end'): string => new RegExp(`marker-${end}="url\\(#([^)]+)\\)"`).exec(svg)?.[1] ?? '';
  const er = (rotate: number): DiagramSpecInput => ({
    type: 'er',
    entities: [{ id: 'a', columns: [{ name: 'id' }] }, { id: 'b', rotate, columns: [{ name: 'id' }] }],
    relations: [{ from: 'a', to: 'b', fromCard: 'one', toCard: 'many' }],
  });

  it('go out along the line until a slanted table does not cover them', async () => {
    const { svg } = await draw(er(40));
    expect(mark(svg, 'start')).toMatch(/^oak-er-one-base$/);
    expect(mark(svg, 'end')).toMatch(/^oak-er-many-base-\d+$/);
    const refX = (id: string): number => Number(new RegExp(`<marker id="${id}"[^>]* refX="([\\d.]+)"`).exec(svg)?.[1]);
    expect(refX(mark(svg, 'end'))).toBeGreaterThan(refX('oak-er-many-base'));
  });

  it('stay at a table with upright sides', async () => {
    expect(mark((await draw(er(90))).svg, 'end')).toBe('oak-er-many-base');
  });
});
