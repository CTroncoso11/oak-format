import { describe, expect, it } from 'vitest';
import { readDiagram } from '../../read-diagram.js';
import { renderDiagram } from '../../render/index.js';
import { buildScene, presetIn, sceneSourceOf } from '../../scene/index.js';
import { SCENE_MAX_MS } from '../limits.js';
import { lookIssues } from '../look/names.js';
import type { JsonObject } from '../model.js';
import { sceneTexts } from '../../i18n/scene.js';
import { suggest } from '../../suggest.js';
import { STEP_KEYS } from './rules.js';

const MOTIONS: JsonObject = { latido: { durationMs: 600, frames: [{ at: 50, scale: 1.1 }] }, brillo: { durationMs: 600, frames: [{ at: 50, opacity: 0.2, color: 'red' }] } };
const flow = (more: JsonObject): JsonObject => ({
  type: 'flow',
  format: 2,
  motions: MOTIONS,
  packets: { pedido: {} },
  nodes: [{ id: 'a' }, { id: 'b' }],
  lanes: [{ id: 'l', title: 'L', nodes: ['a'] }],
  edges: [{ from: 'a', to: 'b' }],
  shapes: [{ id: 's', kind: 'rect', x: 0, y: 0 }, { id: 'f', kind: 'arrow', x: 0, y: 0, x2: 9, y2: 9 }],
  ...more,
});
const acting = (...actions: JsonObject[]): JsonObject => flow({ animate: { steps: [{ ids: ['a'] }, { actions }] } });
const paths = (doc: JsonObject): string[] => lookIssues(doc).map(({ path }) => path.join('.'));

describe('names of the movement', () => {
  it.each<[string, JsonObject]>([
    ['what exists', flow({ nodes: [{ id: 'a', motion: 'latido' }, { id: 'b', motion: 'none' }], edges: [{ from: 'a', to: 'b', carry: 'pedido', motion: 'brillo' }] })],
    ['the speed of a packet that a style gives', flow({ styles: { '.c': { order: 1, carry: 'pedido' } }, edges: [{ from: 'a', to: 'b', class: 'c', speed: 'fast', motion: 'brillo' }] })],
    ['a connection named the other way', acting({ do: 'send', packet: 'pedido', path: ['b', 'a'] }, { do: 'set', on: { from: 'b', to: 'a' }, look: { color: 'red', dash: [2, 2] } })],
    ['a group and the free shapes', acting({ do: 'show', on: ['l', 's', 'f'] }, { do: 'set', on: 'l', look: { opacity: 0.5 } }, { do: 'set', on: 'f', look: { weight: 4 } }, { do: 'play', motion: 'latido', on: 's' })],
    ['draw in a list that has a line', acting({ do: 'show', on: ['b', { from: 'a', to: 'b' }], with: 'draw' })],
    ['actions that are badly written, which the schema refuses', acting({ do: 'send', path: 3 }, { do: 'set', on: ['x'], look: 'y' })],
  ])('finds nothing in %s', (_, doc) => {
    expect(lookIssues(doc)).toEqual([]);
  });

  it.each<[string, JsonObject, string[]]>([
    ['the animation of a box, a line and a free shape', flow({ nodes: [{ id: 'a', motion: 'x' }], edges: [{ from: 'a', to: 'a', motion: 'x' }], shapes: [{ id: 's', kind: 'rect', x: 0, y: 0, motion: 'x' }] }), ['nodes.0.motion', 'edges.0.motion', 'shapes.0.motion']],
    ['an animation that changes nothing there', flow({ edges: [{ from: 'a', to: 'b', motion: 'latido' }] }), ['edges.0.motion']],
    ['a packet and an own icon', flow({ nodes: [{ id: 'a', icon: 'own:x' }], edges: [{ from: 'a', to: 'a', carry: 'x' }] }), ['nodes.0.icon', 'edges.0.carry']],
    ['what does not go together', flow({ edges: [{ from: 'a', to: 'b', carry: 'pedido', motion: 'dot' }, { from: 'a', to: 'b', speed: 'fast', motion: 'brillo' }] }), ['edges.0.carry', 'edges.1.speed']],
    ['a style', flow({ styles: { node: { order: 1, motion: 'x' }, '.c': { order: 2, carry: 'x', motion: 'glow' } } }), ['styles.node.motion', 'styles..c.carry']],
    ['the colours and the icon of the definitions', flow({ motions: { m: { durationMs: 600, frames: [{ at: 1 }, { at: 2, shadowColor: 'x' }] } }, packets: { p: { color: 'x', textColor: 'y', icon: 'own:z' } } }), ['motions.m.frames.1.shadowColor', 'packets.p.color', 'packets.p.textColor', 'packets.p.icon']],
    ['each part of a way', acting({ do: 'send', packet: 'pedido', path: ['a', 'x', 'b', 'l'] }), ['animate.steps.1.actions.0.path.1', 'animate.steps.1.actions.0.path.3']],
    ['a piece of a list', acting({ do: 'hide', on: ['a', 'x', { from: 'b', to: 'b' }] }), ['animate.steps.1.actions.0.on.1', 'animate.steps.1.actions.0.on.2']],
    ['what is under another action', acting({ do: 'hide', on: ['a'], then: [{ do: 'set', on: 'l', look: { textColor: 'red', opacity: 1 } }] }), ['animate.steps.1.actions.0.then.0.look.textColor']],
    ['send in a diagram without connections', { type: 'sequence', format: 2, participants: [], steps: [], packets: { pedido: {} }, animate: { steps: [{ actions: [{ do: 'send', packet: 'pedido', path: ['a', 'b'] }] }] } }, ['animate.steps.0.actions.0.do']],
    ['a set that changes nothing', acting({ do: 'set', on: 'a', look: {} }), ['animate.steps.1.actions.0.look']],
    ['the line of a relation', { ...acting({ do: 'set', on: { from: 'a', to: 'b' }, look: { line: 'dashed', color: 'red' } }), type: 'er', entities: [{ id: 'a' }, { id: 'b' }], relations: [{ from: 'a', to: 'b' }] }, ['animate.steps.1.actions.0.look.line']],
  ])('gives the path of %s', (_, doc, expected) => {
    expect(paths(doc)).toEqual(expected);
  });

  it('a page uses the shared ones, and what is shared does not see those of a page', () => {
    const page: JsonObject = { type: 'flow', nodes: [{ id: 'a', motion: 'latido', icon: 'own:x' }], edges: [], colors: { marca: '#112233' } };
    const doc: JsonObject = { type: 'pages', format: 2, motions: MOTIONS, packets: { p: { color: 'marca' } }, pages: [{ id: 'p', name: 'P', diagram: page }] };
    expect(paths(doc)).toEqual(['packets.p.color', 'pages.0.diagram.nodes.0.icon']);
  });
});

describe('limits of a round', () => {
  const send = (more: JsonObject): JsonObject => ({ do: 'send', packet: 'pedido', path: ['a', 'b'], ...more });
  const steps = (...list: JsonObject[]): JsonObject => flow({ animate: { steps: list } });

  it('counts the steps one after another, and says which one passes it', () => {
    const half: JsonObject = { actions: [send({ overMs: 30_000 })] };
    expect(lookIssues(steps(half, half))).toEqual([]);
    expect(paths(steps(half, half, { label: 'fin' }))).toEqual(['animate.steps.2']);
    expect(paths(flow({ animate: { preset: 'pulse', steps: [half, half, half] } }))).toEqual([]);
    expect(paths(flow({ animate: { durationMs: 5000, steps: [half, half, half] } }))).toEqual([]);
    expect(paths(flow({ animate: { durationMs: 60_001, steps: [half] } }))).toEqual(['animate.durationMs']);
    expect(paths(flow({ animate: { durationMs: 90_000, steps: [{ ids: ['a'] }] } }))).toEqual([]);
  });

  it('counts what build waits and shows by itself, as its drawing', async () => {
    const ids = Array.from({ length: 13 }, (_, i) => `n${i}`);
    const chain = (count: number, animate: JsonObject): JsonObject => ({
      ...flow({ animate }),
      lanes: [],
      shapes: [],
      nodes: ids.slice(0, count).map((id) => ({ id })),
      edges: ids.slice(1, count).map((id, i) => ({ from: ids[i] ?? '', to: id })),
    });
    const send = (i: number, overMs: number): JsonObject => ({ actions: [{ do: 'send', packet: 'pedido', path: [ids[i] ?? '', ids[i + 1] ?? ''], overMs }] });
    const eleven = Array.from({ length: 11 }, (_, i) => send(i, 5400));
    const cases: [JsonObject, string[]][] = [
      [chain(12, { preset: 'scene', steps: eleven }), []],
      [chain(12, { preset: 'build', steps: eleven }), ['animate.steps.10']],
      [chain(12, { preset: 'build', steps: eleven.slice(0, 10) }), ['animate.steps.9']],
      [chain(11, { preset: 'build', steps: eleven.slice(0, 10) }), []],
    ];
    for (const [doc, found] of cases) {
      expect(paths(doc)).toEqual(found);
      const { spec } = readDiagram(doc);
      const source = sceneSourceOf(spec);
      if (!source) throw new Error('no scene');
      expect(buildScene((await renderDiagram(spec)).svg, source, presetIn(source.animate)).totalMs > SCENE_MAX_MS).toBe(found.length > 0);
    }
  });

  it('says the fields that a step does not have', () => {
    const doc = steps({ label: 'Uno', hold: 3 }, { ids: ['a'], action: [] });
    expect(lookIssues(doc)).toEqual([
      { path: ['animate', 'steps', 0, 'hold'], message: sceneTexts().unknownKey('hold', suggest('hold', STEP_KEYS)) },
      { path: ['animate', 'steps', 1, 'action'], message: sceneTexts().unknownKey('action', suggest('action', STEP_KEYS)) },
    ]);
    const { format: _format, motions: _motions, packets: _packets, ...old } = flow({ animate: { steps: [{ ids: ['a'], action: [] }] } });
    expect(lookIssues(old)).toEqual([]);
  });

  it('counts what repeats, and says the action that passes it', () => {
    const frames = Array.from({ length: 20 }, (_, i): JsonObject => ({ at: i * 5, scale: 1, x: i, y: i, rotate: i }));
    const beat: JsonObject = { do: 'play', motion: 'm', on: 'a', times: 600 };
    const doc = (count: number): JsonObject => flow({ motions: { m: { durationMs: 100, frames } }, animate: { steps: [{ actions: Array.from({ length: count }, () => beat) }] } });
    expect(lookIssues(doc(4))).toEqual([]);
    expect(paths(doc(6))).toEqual(['animate.steps.0.actions.4.times']);
  });

  it('counts the packets that travel at the same time', () => {
    expect(paths(steps({ actions: [send({ count: 60, everyMs: 1 }), send({ delayMs: 959 })] }))).toEqual([]);
    expect(paths(steps({ actions: [send({ count: 60, everyMs: 1 }), send({ delayMs: 500 })] }))).toEqual(['animate.steps.0.actions.1']);
    expect(paths(steps({ actions: [send({ count: 60, everyMs: 1, then: [send({})] })] }))).toEqual([]);
  });
});
