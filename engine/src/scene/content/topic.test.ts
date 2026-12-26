import { describe, expect, it } from 'vitest';
import { applyMotion } from '../../motion/apply.js';
import { isObject, type JsonObject } from '../../model/model.js';
import { readDiagram } from '../../read-diagram.js';
import { renderDiagram } from '../../render/index.js';
import { buildScene, sceneSourceOf, type Scene, type SceneSource } from '../index.js';
import { contentAt } from './moments.js';
import { withTopicScene } from './topic.js';

const doc = (more: object = {}): JsonObject => {
  const { spec } = readDiagram({ type: 'topic', format: 3, id: 'p', partitions: 2, events: Array.from({ length: 6 }, (_, i) => ({ key: i % 2 ? 'Ana' : 'Beto', label: `e${i}` })), groups: [{ id: 'g', title: 'Correo' }, { id: 'h', stopMs: 700, backMs: 6000 }], animate: {}, ...more });
  if (!isObject(spec)) throw new Error('no spec');
  return spec;
};
async function played(more?: object): Promise<{ scene: Scene; svg: string; source: SceneSource }> {
  const diagram = doc(more);
  const { spec } = readDiagram(diagram);
  const { svg } = await renderDiagram(spec);
  const source = withTopicScene(diagram, sceneSourceOf(spec));
  if (!source) throw new Error('no scene');
  return { scene: buildScene(svg, source, 'scene'), svg, source };
}
const pieceIndex = ({ pieces }: Scene, id: string): number => pieces.findIndex(({ ref }) => ref.in === 'node' && ref.id === id);
/** What the table says of a group at one instant. */
function lagAt(scene: Scene, row: number, atMs: number): string {
  const content = scene.contents?.find(({ piece, slot }) => slot === 'lag' && piece === pieceIndex(scene, `groups.${row}`));
  const seen = content && contentAt(content, atMs, scene.totalMs).at(-1)?.content;
  return seen && 'svg' in seen ? (/>([^<>]+)<\/text>$/.exec(seen.svg)?.[1] ?? '') : '';
}

describe('the movement of a topic', () => {
  it('is only for a topic with events', () => {
    expect(withTopicScene({ type: 'flow', nodes: [], edges: [] }, undefined)).toBeUndefined();
    expect(withTopicScene(doc({ events: [], groups: [] }), undefined)).toBeUndefined();
    expect(withTopicScene({ type: 'topic', events: 'nada' }, undefined)).toBeUndefined();
  });

  it('leaves alone a topic that says its own actions', () => {
    const source: SceneSource = { pieces: [], animate: { steps: [{ actions: [{ do: 'hide', on: ['x'] }] }] }, definitions: {} };
    expect(withTopicScene(doc(), source)).toBe(source);
  });

  it('plays without an animate too, for the button of the editor', () => {
    const { animate: _animate, ...still } = doc();
    expect(withTopicScene(still, undefined)?.animate).toMatchObject({ preset: 'scene' });
  });

  it('brings each event to its place, one after another', async () => {
    const { scene } = await played();
    const landed = [0, 1, 2, 3, 4, 5].map((i) => {
      const track = scene.tracks.find(({ piece, property }) => piece === pieceIndex(scene, `events.${i}`) && property === 'y');
      expect(track?.points.at(-1)?.value).toBe(0);
      return track?.points.find(({ value }, k) => k > 1 && value === 0)?.atMs ?? Number.NaN;
    });
    expect(landed).toEqual([...landed].sort((a, b) => a - b));
    expect(new Set(landed).size).toBe(6);
  });

  it('says at any instant how far behind each group is, whatever was asked before', async () => {
    const { scene } = await played();
    const times = [5000, 100, scene.totalMs - 1, 3000, 100];
    const seen = times.map((ms) => lagAt(scene, 1, ms));
    expect(seen).toEqual(times.map((ms) => lagAt(scene, 1, ms)));
    expect(seen[0]).toContain('apagado');
    expect(seen[1]).toBe('al día');
    expect(seen[2]).toBe('al día');
  });

  it('gives the same scene twice', async () => {
    const [a, b] = [await played(), await played()];
    expect(a.scene.tracks).toEqual(b.scene.tracks);
    expect(a.scene.contents).toEqual(b.scene.contents);
  });

  it('keeps in their place the events that a group had already read', async () => {
    const { scene } = await played({ partitions: 1, groups: [{ id: 'g', committed: [2] }] });
    const moves = (i: number): boolean => scene.tracks.some(({ piece }) => piece === pieceIndex(scene, `events.${i}`));
    expect([0, 1, 2, 5].map(moves)).toEqual([false, false, true, true]);
  });

  it('counts the events that are not shown', async () => {
    const { scene } = await played({ partitions: 1, events: Array.from({ length: 60 }, () => ({ key: 'Ana', label: 'creado' })) });
    const chip = scene.contents?.find(({ slot }) => slot === 'more');
    expect(chip?.frames.length).toBeGreaterThan(3);
  });

  it('fits in a round with the most of everything, and with a slow group', async () => {
    const { scene, source, svg } = await played({
      partitions: 12,
      events: Array.from({ length: 200 }, (_, i) => ({ key: `k${i % 40}`, label: 'creado' })),
      groups: Array.from({ length: 6 }, (_, i) => ({ id: `g${i}`, paceMs: i * 3000 })),
    });
    expect(scene.totalMs).toBeLessThanOrEqual(60_000);
    const started = performance.now();
    const moving = applyMotion(svg, { preset: 'scene', spec: source.animate, scene: source, hover: false });
    expect(performance.now() - started).toBeLessThan(5000);
    expect(JSON.stringify(moving)).not.toMatch(/NaN|undefined/);
  });
});
