import { describe, expect, it } from 'vitest';
import { parseOak } from '../../dsl/index.js';
import { readDiagram } from '../../read-diagram.js';
import { renderDiagram } from '../../render/index.js';
import { readFileSync } from 'node:fs';
import { applyScene, buildScene, contentAt, sceneSourceOf, type Scene } from '../index.js';
import { CONTENT_MAKERS } from './makers.js';
import { stateAt } from './data.js';
import type { ContentSource } from './types.js';
import { meterSources } from './meter.js';
import { tableSources } from './table.js';
import { isObject, type JsonObject } from '../../model/model.js';

const oak = (scene: string, box = 'base "Base" [table: p, rows: 3, show: [id, estado]]', lang = 'es'): string => `architecture right format 3
lang ${lang}
dataset p "Pedidos"
  columns id number, producto text, estado text
  row 1, A, nuevo
  row 2, B, nuevo
  row 3, C, pagado
  row 4, D, nuevo
api "API"
  endpoint crear POST /pedidos
zone z "Zona"
  ${box}
api.crear -> ${box.split(' ')[0] ?? ''}
animate scene
  step : "Uno" hold 6s
${scene}`;

interface Played {
  scene: Scene;
  svg: string;
  diagram: JsonObject;
}
async function play(text: string): Promise<Played> {
  const { data, errors } = parseOak(text);
  expect(errors).toEqual([]);
  const { spec } = readDiagram(data);
  const { svg } = await renderDiagram(spec);
  const source = sceneSourceOf(spec);
  if (!source || !isObject(spec)) throw new Error('no scene');
  return { scene: buildScene(svg, source, 'scene'), svg, diagram: spec };
}
const textsOf = (svg: string): string[] => [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((found) => found[1] ?? '');
function textsAt({ contents = [], totalMs }: Scene, slot: string, atMs: number): string[] {
  const content = contents.find((one) => one.slot === slot);
  const seen = content && contentAt(content, atMs, totalMs).at(-1)?.content;
  return seen && 'svg' in seen ? textsOf(seen.svg) : ['(still)'];
}
const framesOf = ({ scene, diagram }: Played, sources: (diagram: JsonObject) => readonly ContentSource[]): { atMs: number; svg: string }[] => {
  const [source] = sources(diagram);
  if (!source?.frames || !scene.data) throw new Error('no source');
  const still = { rows: scene.data.rows.map(({ data, points }) => ({ data, points: points.slice(0, 1) })), metrics: scene.data.metrics };
  return source.frames(scene.data, stateAt(still, source.piece, 0)).flatMap(({ atMs, content }) => ('svg' in content ? [{ atMs, svg: content.svg }] : []));
};

describe('a table in a scene', () => {
  it('follows the rows and starts as it is drawn', async () => {
    const { scene } = await play(oak('    insert p 5, E, nuevo [delay: 1s]\n    delete p 4 [delay: 3s]'));
    expect(textsAt(scene, 'rows', 500)).toEqual(['(still)']);
    expect(textsAt(scene, 'rows', 2900)).toEqual(expect.arrayContaining(['5', 'y 2 más']));
    expect(textsAt(scene, 'rows', 5900)).not.toContain('4');
  });

  it('slides a new row in, marks it and leaves it as one more', async () => {
    const frames = framesOf(await play(oak('    insert p 5, E, nuevo [delay: 1s]')), tableSources);
    expect(frames[0]?.svg).toMatch(/transform="translate\(-/);
    expect(textsOf(frames.at(-2)?.svg ?? '')).toContain('+');
    expect(textsOf(frames.at(-1)?.svg ?? '')).not.toContain('+');
    expect(frames.map(({ atMs }) => atMs)).toEqual([...new Set(frames.map(({ atMs }) => atMs))].sort((a, b) => a - b));
  });

  it('shows what a cell was before its new value', async () => {
    const [old, now, plain] = framesOf(await play(oak('    update p 4 [estado: pagado]')), tableSources);
    expect(old?.svg).toMatch(/line-through"[^>]*>nuevo</);
    expect(now?.svg).toMatch(/font-weight="700"[^>]*>pagado</);
    expect(plain?.svg).not.toContain('font-weight="700"');
  });

  it('strikes out a row before it goes, and fades what is not selected', async () => {
    const gone = framesOf(await play(oak('    delete p 3')), tableSources);
    expect(gone[0]?.svg).toContain('line-through');
    expect(textsOf(gone.at(-1)?.svg ?? '')).toEqual(expect.arrayContaining(['1', '2', '4']));
    const chosen = framesOf(await play(oak('    select p [estado: pagado]')), tableSources);
    expect(chosen[0]?.svg.match(/opacity="0.32"/g)).toHaveLength(2);
  });

  it('cuts a change that another one follows at once, and joins those of the same moment', async () => {
    const frames = framesOf(await play(oak('    insert p 5, E, nuevo\n    insert p 6, F, nuevo\n    update p 6 [estado: pagado, delay: 100ms]')), tableSources);
    expect(textsOf(frames.at(-1)?.svg ?? '')).toEqual(expect.arrayContaining(['4', '5', '6', 'pagado', 'y 3 más']));
    expect(new Set(frames.map(({ atMs }) => atMs)).size).toBe(frames.length);
  });
});

describe('a meter in a scene', () => {
  it('goes to its value and says its state in the language of the diagram', async () => {
    const { scene } = await play(oak('    set m [cpu: 90, over: 1s]', 'm "M" [meter: cpu, value: 10, warn: 70, crit: 85, unit: "%"]', 'en'));
    expect(textsAt(scene, 'meter', 5000)).toEqual(expect.arrayContaining(['90 %', 'Critical']));
  });

  it.each(['number', 'line'])('counts with the decimals of the values that a person wrote: %s', async (as) => {
    const scenes = await Promise.all(
      [['10', '178407'], ['0.5', '0.9']].map(([from, to]) => play(oak(`    set m [cpu: ${to}, over: 1s]`, `m "M" [meter: cpu, meterAs: ${as}, value: ${from}]`, 'en'))),
    );
    const [whole = [], tenths = []] = scenes.map(({ scene }) => (scene.contents?.find(({ slot }) => slot === 'meter')?.frames ?? []).map(({ content }) => ('svg' in content ? textsOf(content.svg)[0] ?? '' : '')));
    expect(whole.at(-1)).toBe('178,407');
    expect(whole.length).toBeGreaterThan(5);
    expect(whole.filter((text) => text.includes('.'))).toEqual([]);
    expect(tenths.every((text) => /^0\.\d$/.test(text))).toBe(true);
  });

  it('keeps the last values of a line', async () => {
    const frames = framesOf(await play(oak('    set m [cpu: 90, over: 1s]', 'm "M" [meter: cpu, meterAs: line, value: 10]')), meterSources);
    const long = frames.map(({ svg }) => (svg.match(/L/g) ?? []).length);
    expect(long.at(-1)).toBeGreaterThan(long[0] ?? 0);
    expect(frames.length).toBeLessThanOrEqual(60);
  });
});

describe('a box with content in a scene', () => {
  it('keeps its size, and its rows are pieces', async () => {
    const { scene, svg } = await play(oak('    insert p 5, E, nuevo\n    set api.crear [fill: "#1d3557"]\n    set base [fill: "#1d3557"]'));
    const row = scene.pieces.find(({ ref }) => ref.in === 'node' && ref.id === 'api.crear');
    expect(row?.box).toMatchObject({ height: 20 });
    expect(scene.tracks.some(({ piece, property }) => piece === row?.index && property === 'fill')).toBe(true);
    expect(scene.tracks.some(({ property }) => property.startsWith('scale'))).toBe(false);
    const moved = applyScene(svg, scene);
    expect(moved).toContain('oak-slot');
    expect(moved).toMatch(/opacity:1/);
  });

  it('has sources only for a diagram of architecture with content', () => {
    for (const make of CONTENT_MAKERS) {
      expect(make({ type: 'flow', nodes: [{ id: 'a', meter: 'x', table: 'p' }] })).toEqual([]);
      expect(make({ type: 'architecture', nodes: [{ id: 'a', table: 'constructor' }, { title: 'x' }, null] })).toEqual([]);
    }
  });
});

describe.each(['endpoints', 'tabla-en-vivo', 'medidores'])('the example %s', (name) => {
  it('is read without notices and moves', async () => {
    const { scene } = await play(readFileSync(new URL(`../../../examples/${name}.oak`, import.meta.url), 'utf8'));
    expect(scene.warnings).toEqual([]);
    expect(scene.steps.length).toBeGreaterThan(2);
  });
});
