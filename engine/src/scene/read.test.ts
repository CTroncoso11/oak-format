import { describe, expect, it } from 'vitest';
import { FORMAT_MAX } from '../model/look/rules.js';
import { pieceIndex } from '../model/scene/targets.js';
import type { JsonObject } from '../model/model.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';
import { buildScene } from './index.js';
import { pieceFinder } from './find.js';
import { linePoints, wayOf } from './line.js';
import { readScene } from './read.js';
import { sceneSourceOf } from './source.js';
import type { SceneInput, ScenePiece } from './types.js';

const PULSE = { durationMs: 600, frames: [{ at: 0, scale: 1 }, { at: 100, scale: 1.1 }] };
const HIDE = (id: string): JsonObject => ({ steps: [{ actions: [{ do: 'hide', on: [id] }] }] });

async function drawn(raw: JsonObject): Promise<{ svg: string; input: SceneInput; spec: JsonObject }> {
  const { spec } = readDiagram({ format: FORMAT_MAX, ...raw });
  const { svg } = await renderDiagram(spec);
  const source = sceneSourceOf(spec);
  if (!source) throw new Error('no scene');
  return { svg, input: readScene(svg, source, 'scene'), spec: spec as unknown as JsonObject };
}
const pieceIn = ({ pieces }: SceneInput, id: string | number): ScenePiece => {
  const found = pieces.find(({ ref }) => (ref.in === 'edge' ? ref.index === id : ref.id === id));
  if (!found) throw new Error(`no ${id}`);
  return found;
};
/** Whether a point is on the border of a box, or almost. */
function touches({ x, y }: { x: number; y: number }, { box }: ScenePiece): boolean {
  const [dx, dy] = [Math.max(box.x - x, x - box.x - box.width), Math.max(box.y - y, y - box.y - box.height)];
  return Math.abs(Math.max(dx, dy)) < 3;
}

const arch: JsonObject = {
  type: 'architecture',
  motions: { latido: PULSE },
  packets: { pedido: { label: 'Pedido' } },
  zones: [{ id: 'z', title: 'Zona' }],
  nodes: [
    { id: 'a', title: 'A', zone: 'z', motion: 'latido', shadow: 'soft', rotate: 30 },
    { id: 'b', title: 'B', fill: '#102040', stroke: '#ff0000', weight: 3, line: 'dashed', opacity: 0.5 },
    { id: 'c', title: 'C', radius: 12 },
  ],
  edges: [
    { from: 'a', to: 'b', carry: 'pedido', every: 900, speed: 'fast' },
    { from: 'b', to: 'c', color: '#00ff00', weight: 'thick', line: 'dotted' },
    { from: 'b', to: 'a' },
  ],
  shapes: [
    { id: 's', kind: 'rect', x: 20, y: 400, width: 100, height: 50, color: 'green' },
    { id: 'f', kind: 'arrow', x: 200, y: 400, x2: 320, y2: 400 },
  ],
  animate: { steps: [{ actions: [{ do: 'send', packet: 'pedido', path: ['a', 'b', 'c'] }] }] },
};
describe('what a scene needs of a diagram', () => {
  const PLAIN: JsonObject = { type: 'architecture', nodes: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }], edges: [{ from: 'a', to: 'b', motion: 'dot' }], animate: { preset: 'build', steps: [{ ids: ['a'] }] } };
  const sourceOf = (raw: JsonObject) => sceneSourceOf(readDiagram({ format: FORMAT_MAX, ...raw }).spec);

  it('is nothing for a diagram without actions, own animations or packets', () => {
    expect(sourceOf(PLAIN)).toBeUndefined();
    expect(sourceOf({ ...PLAIN, motions: { latido: PULSE }, packets: { p: {} } })).toBeUndefined();
  });

  it('is there for each one of the three', () => {
    expect(sourceOf({ ...PLAIN, animate: HIDE('a') })).toBeDefined();
    expect(sourceOf({ ...PLAIN, motions: { latido: PULSE }, nodes: [{ id: 'a', title: 'A', motion: 'latido' }, { id: 'b', title: 'B' }] })).toBeDefined();
    expect(sourceOf({ ...PLAIN, edges: [{ from: 'a', to: 'b', carry: 'p' }] })).toBeDefined();
  });

  it('has the pieces in the order in which the actions look for them, with their own things', () => {
    const source = sourceOf(arch);
    expect(source?.pieces.map(({ ref, role }) => [ref.in === 'edge' ? ref.index : ref.id, role])).toEqual([['a', 'node'], ['b', 'node'], ['c', 'node'], ['z', 'zone'], ['s', 'shape'], ['f', 'arrow'], [0, 'edge'], [1, 'edge'], [2, 'edge']]);
    expect(source?.pieces[0]).toMatchObject({ motion: 'latido', look: { shadow: 'soft', rotate: 30 }, path: ['nodes', 0] });
    expect(source?.pieces[6]).toMatchObject({ from: 'a', to: 'b', carry: 'pedido', everyMs: 900, speed: 'fast' });
    expect(source?.pieces[7]).not.toHaveProperty('speed');
  });
});

describe('the pieces in their drawing', () => {
  it('has the box, the line and what is seen of each one', async () => {
    const { input } = await drawn(arch);
    const [a, b, c] = ['a', 'b', 'c'].map((id) => pieceIn(input, id)) as [ScenePiece, ScenePiece, ScenePiece];
    for (const piece of [a, b, c]) expect(piece.box.width).toBeGreaterThan(40);
    expect(a.rest).toMatchObject({ scale: 1, rotate: 0, opacity: 1, fill: 'var(--surface)', stroke: 'var(--blue)', shadowY: 2, shadowBlur: 6, shadowOpacity: 0.22, line: 'solid', fillTo: '' });
    expect(b.rest).toMatchObject({ fill: '#102040', stroke: '#ff0000', textColor: '#ffffff', weight: 3, line: 'dashed', opacity: 0.5, shadowOpacity: 0 });
    expect(c.rest.radius).toBe(12);
    expect(pieceIn(input, 'z').rest).toEqual({ opacity: 1, scale: 1, rotate: 0, x: 0, y: 0, fill: 'transparent', stroke: 'var(--line)', weight: 1 });
    expect(pieceIn(input, 's')).toMatchObject({ box: { width: 100, height: 50 }, rest: { color: 'var(--c-green)', weight: 1.5 } });
    expect(pieceIn(input, 'f').rest).toMatchObject({ color: 'var(--blue)', weight: 1.6 });
    expect(pieceIn(input, 'f').line?.map(({ x }) => x)).toEqual([200, 320]);
    expect(pieceIn(input, 1).rest).toMatchObject({ color: '#00ff00', weight: 2.4, line: 'dotted' });
  });

  it('has each connection from its origin to its target, from box to box', async () => {
    const { input } = await drawn({ ...arch, nodes: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }], edges: [{ from: 'a', to: 'b', carry: 'pedido' }, { from: 'c', to: 'b' }] });
    for (const [index, from, to] of [[0, 'a', 'b'], [1, 'c', 'b']] as const) {
      const { line = [] } = pieceIn(input, index);
      const [first, last] = [line[0], line.at(-1)];
      expect(first && touches(first, pieceIn(input, from)), `${index} from ${JSON.stringify(first)}`).toBe(true);
      expect(last && touches(last, pieceIn(input, to)), `${index} to ${JSON.stringify(last)}`).toBe(true);
    }
  });

  const GRAPHS: [string, JsonObject][] = [
    ['flow', { type: 'flow', nodes: [{ id: 'a', type: 'start', label: 'A' }, { id: 'b', type: 'activity', label: 'B' }], edges: [{ from: 'a', to: 'b' }] }],
    ['state', { type: 'state', states: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], transitions: [{ from: 'a', to: 'b' }] }],
    ['er', { type: 'er', entities: [{ id: 'a', name: 'A', columns: [{ name: 'id', type: 'int' }] }, { id: 'b', name: 'B', columns: [{ name: 'id', type: 'int' }] }], relations: [{ from: 'a', to: 'b' }] }],
    ['class', { type: 'class', classes: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], relations: [{ from: 'a', to: 'b', kind: 'inheritance' }] }],
  ];
  it.each(GRAPHS)('reads a diagram of type %s, and a packet goes from the origin', async (_type, raw) => {
    const { svg, input, spec } = await drawn({ ...raw, packets: { p: {} }, animate: { steps: [{ actions: [{ do: 'send', packet: 'p', path: ['a', 'b'] }] }] } });
    const [a, b] = [pieceIn(input, 'a'), pieceIn(input, 'b')];
    expect(Math.min(a.box.width, b.box.width)).toBeGreaterThan(5);
    expect(a.rest.fill).toBeDefined();
    expect(b.rest.stroke).toBeDefined();
    const source = sceneSourceOf(spec as never);
    const scene = source && buildScene(svg, source, 'scene');
    expect(scene?.warnings).toEqual([]);
    const way = scene?.trips[0]?.way ?? [];
    const [first, last] = [way[0], way.at(-1)];
    expect(first && touches(first, a), JSON.stringify([first, a.box])).toBe(true);
    expect(last && touches(last, b), JSON.stringify([last, b.box])).toBe(true);
    expect(way.every(({ at }, i) => i === 0 || at > (way[i - 1]?.at ?? 1))).toBe(true);
  });

  it('marks the boxes whose colour is only the band of their title', async () => {
    const { input } = await drawn({ type: 'er', entities: [{ id: 'a', name: 'A', fill: '#fde68a', columns: [{ name: 'id', type: 'int' }] }], relations: [], animate: HIDE('a') });
    expect(pieceIn(input, 'a')).toMatchObject({ band: true, rest: { fill: '#fde68a' } });
  });

  it('gives the same scene each time, and it can go to a worker', async () => {
    const { svg, spec } = await drawn(arch);
    const source = sceneSourceOf(spec as never);
    if (!source) throw new Error('no scene');
    const scene = buildScene(svg, source, 'build');
    expect(JSON.stringify(buildScene(svg, source, 'build'))).toBe(JSON.stringify(scene));
    expect(structuredClone(scene)).toEqual(scene);
  });
});

describe('which piece an action names', () => {
  it('is the one that the rest of the program finds', () => {
    const { spec } = readDiagram({
      format: FORMAT_MAX,
      type: 'architecture',
      nodes: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }],
      edges: [{ from: 'b', to: 'a' }, { from: 'a', to: 'b' }, { from: 'a', to: 'b' }, { from: 'c', to: 'a' }, { from: 'a', to: 'a' }],
      animate: HIDE('a'),
    });
    const index = pieceIndex(spec as unknown as JsonObject);
    const source = sceneSourceOf(spec);
    const finder = pieceFinder((source?.pieces ?? []).map((piece, i) => ({ ...piece, index: i, box: { x: 0, y: 0, width: 0, height: 0 }, rest: {} })));
    for (const from of ['a', 'b', 'c', 'z', '__proto__']) {
      expect(finder.of(from)?.path).toEqual(index.of(from)?.path);
      for (const to of ['a', 'b', 'c', 'z']) {
        const [mine, its] = [finder.edge(from, to), index.edge(from, to)];
        expect([mine?.piece.path, mine?.reversed ?? false], `${from} ${to}`).toEqual([its?.path, its?.reversed ?? false]);
      }
    }
  });
});

describe('the points of a line', () => {
  it('puts the corners in short parts, and knows how far each point is', () => {
    const points = linePoints('M0 0L40 0Q50 0 50 10L50 50');
    expect([points[0], points.at(-1)]).toEqual([{ x: 0, y: 0 }, { x: 50, y: 50 }]);
    expect(points.length).toBeGreaterThan(5);
    expect(points.some(({ x, y }) => Math.abs(x - 46.4) < 0.01 && Math.abs(y - 1.6) < 0.01)).toBe(true);
    const way = wayOf(points);
    expect([way[0]?.at, way.at(-1)?.at]).toEqual([0, 1]);
    // 40 of the 96.2 pixels are before the corner.
    expect(way[1]?.at).toBeCloseTo(0.416, 2);
  });

  it('does not read what it does not know', () => {
    expect(linePoints('M0 0C1 1 2 2 3 3')).toEqual([]);
    expect(linePoints('')).toEqual([]);
  });
});
