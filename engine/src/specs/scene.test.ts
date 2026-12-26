import { describe, expect, it } from 'vitest';
import { parseOak, toOak } from '../dsl/index.js';
import { lookTexts } from '../i18n/look.js';
import { sceneTexts } from '../i18n/scene.js';
import { ICONS_MAX } from '../model/limits.js';
import { NO_DEFINITIONS, definitionsFor, definitionsIn, joinDefinitions } from '../model/look/definitions.js';
import { firstUse, neededFormat } from '../model/look/format.js';
import { lookAlone, resolveLook } from '../model/look/resolve.js';
import { togetherProblems } from '../model/look/rules.js';
import type { JsonObject } from '../model/model.js';
import { AnimateSchema } from '../motion/types.js';
import { canRead, checkDiagram, readDiagram, readPages } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';
import { FlowSpecSchema, ShapeSchema, type DiagramSpec } from '../types.js';

const PULSE: JsonObject = { durationMs: 600, frames: [{ at: 0, scale: 1 }, { at: 50, scale: 1.1, fill: 'marca', color: 'red', ease: 'out' }] };
const ACTION: JsonObject = { do: 'send', packet: 'pedido', path: ['app', 'api'], then: [{ do: 'set', on: 'api', look: { fill: 'marca', shadowColor: 'nada', dash: [4, 2] } }] };

const SCENE: JsonObject = {
  type: 'flow',
  format: 2,
  colors: { marca: '#c33c00' },
  motions: { latido: PULSE },
  packets: { pedido: { label: 'Pedido', color: 'amber', icon: 'own:caja', textColor: 'marca' } },
  icons: { caja: '<svg viewBox="0 0 8 8"><path d="M0 0h8"/></svg>' },
  nodes: [
    { id: 'app', label: 'App', motion: 'latido', icon: 'own:caja', radius: 12, dash: [6, 3], fillTo: 'marca', fillAngle: 45, shadowColor: 'teal', shadowX: 2, shadowY: -2, shadowBlur: 9, shadowOpacity: 0.5 },
    { id: 'api', label: 'API' },
  ],
  edges: [{ from: 'app', to: 'api', headSize: 2, dash: [2, 2], carry: 'pedido', every: 900 }],
  animate: { steps: [{ actions: [ACTION] }, { label: 'Fin' }] },
};
const messages = (raw: unknown): string[] => {
  try {
    checkDiagram(raw);
    return [];
  } catch (error) {
    return (error as { issues: { path: PropertyKey[]; message: string }[] }).issues.map(({ path, message }) => `${path.join('.')}: ${message}`);
  }
};
const flowSpec = (raw: unknown): Extract<DiagramSpec, { type: 'flow' }> => {
  const { spec } = readDiagram(raw);
  if (spec.type !== 'flow') throw new Error(spec.type);
  return spec;
};

describe('a file with all of it', () => {
  it('is read, with final colours and the names of the rest', () => {
    const { nodes, edges, motions, packets, icons, animate } = flowSpec(SCENE);
    expect(nodes[0]).toMatchObject({ motion: 'latido', icon: 'own:caja', radius: 12, dash: [6, 3], fillTo: '#c33c00', fillAngle: 45, shadowColor: '#0b4f59', shadowX: 2, shadowBlur: 9 });
    expect(edges[0]).toMatchObject({ headSize: 2, dash: [2, 2], carry: 'pedido', every: 900 });
    expect(motions?.latido?.frames[1]).toEqual({ at: 50, scale: 1.1, fill: '#c33c00', color: '#b23a48', ease: 'out' });
    expect(packets).toEqual({ pedido: { label: 'Pedido', color: '#b07d00', icon: 'own:caja', textColor: '#c33c00' } });
    expect(icons).toEqual(SCENE.icons);
    expect(animate?.steps?.[0]?.actions).toEqual([{ ...ACTION, then: [{ do: 'set', on: 'api', look: { fill: '#c33c00', dash: [4, 2] } }] }]);
    expect(JSON.stringify(SCENE)).toContain('"fill":"marca"');
  });

  it('goes to text and back without a change', () => {
    const text = toOak(SCENE);
    expect(parseOak(text)).toMatchObject({ data: SCENE, errors: [] });
    expect(toOak(parseOak(text).data)).toBe(text);
  });

  it('is drawn, and no name of it goes to the drawing', async () => {
    const { svg } = await renderDiagram(flowSpec(SCENE));
    expect(svg).not.toMatch(/latido|pedido|caja/i);
  });

  it('gives a drawing without it the same spec as always', () => {
    const plain = { type: 'flow', nodes: [{ id: 'a' }], edges: [] };
    expect(Object.keys(flowSpec(plain))).toEqual(Object.keys(flowSpec({ ...plain, format: 2 })).filter((key) => key !== 'format'));
    for (const key of ['motions', 'packets', 'icons', 'animate']) expect(flowSpec({ ...plain, format: 2 })).not.toHaveProperty(key);
  });
});

describe('what needs the format', () => {
  const flow = (more: JsonObject, node: JsonObject = {}, edge: JsonObject = {}): JsonObject => ({ type: 'flow', nodes: [{ id: 'a', ...node }], edges: [{ from: 'a', to: 'a', ...edge }], ...more });

  it.each<[JsonObject, string]>([
    [flow({ motions: {} }), 'motions'],
    [flow({ packets: {} }), 'packets'],
    [flow({ icons: {} }), 'icons'],
    [flow({}, { motion: 'latido' }), 'nodes.0.motion'],
    [flow({}, { motion: 'none' }), 'nodes.0.motion'],
    [flow({}, { icon: 'own:caja' }), 'nodes.0.icon'],
    [flow({}, { radius: 4 }), 'nodes.0.radius'],
    [flow({}, { shadowColor: '#112233' }), 'nodes.0.shadowColor'],
    [flow({}, {}, { motion: 'latido' }), 'edges.0.motion'],
    [flow({}, {}, { carry: 'pedido' }), 'edges.0.carry'],
    [flow({}, {}, { dash: [4, 2] }), 'edges.0.dash'],
    [flow({ shapes: [{ id: 's', kind: 'rect', motion: 'none' }] }), 'shapes.0.motion'],
    [flow({ animate: { preset: 'scene' } }), 'animate.preset'],
    [flow({ animate: { steps: [{ ids: ['a'] }, { ids: ['a'], actions: [] }] } }), 'animate.steps.1.actions'],
    [flow({ animate: { steps: [{ label: 'A' }] } }), 'animate.steps.0'],
  ])('%j', (file, path) => {
    expect(firstUse(file)?.path.join('.')).toBe(path);
    expect(messages(file)).toContain(`${path}: ${lookTexts().needsFormat(2)}`);
  });

  it('is not what was there before', () => {
    expect(neededFormat(flow({ animate: { preset: 'pulse', steps: [{ ids: ['a'] }] }, shapes: [{ id: 's', kind: 'rect', radius: 8 }, { id: 'f', kind: 'arrow', motion: 'none' }] }, {}, { motion: 'dot' }))).toBeUndefined();
  });

  it('and without it the three lists do nothing, whatever they hold', () => {
    const file = flow({ motions: 3, packets: { pedido: {} }, icons: ['x'] });
    expect(canRead(file)).toBe(true);
    for (const key of ['motions', 'packets', 'icons']) expect(flowSpec(file)).not.toHaveProperty(key);
    const { doc } = readPages({ type: 'pages', pages: [{ id: 'p', name: 'P', diagram: file }] });
    expect(doc.pages[0]?.diagram).not.toHaveProperty('packets');
  });
});

describe('what is wrong stops the drawing, with its place', () => {
  const wrong = (more: JsonObject): string[] => messages({ ...SCENE, ...more });

  it('in the definitions', () => {
    expect(wrong({ motions: { latido: PULSE, dot: PULSE } })).toEqual([`motions.dot: ${sceneTexts().builtInMotion('dot')}`]);
    expect(wrong({ packets: { pedido: { size: 2 } } })).toEqual([`packets.pedido.size: ${lookTexts().between('size', 6, 64)}`]);
    const icon = '<svg/>';
    const icons = Object.fromEntries(Array.from({ length: ICONS_MAX + 1 }, (_, i) => [`i${i}`, icon]));
    expect(wrong({ icons })).toContain(`icons.i${ICONS_MAX}: ${sceneTexts().tooManyIcons(ICONS_MAX)}`);
    const heavy = `<svg>${' '.repeat(31 * 1024)}</svg>`;
    expect(wrong({ icons: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`i${i}`, heavy])) })).toContain(`icons.i8: ${sceneTexts().iconsTooBig(256)}`);
  });

  it('in the pages of a file, which count together', () => {
    const some = (from: number): JsonObject => Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`p${from + i}`, {}]));
    const file = { type: 'pages', format: 2, packets: some(0), pages: [{ id: 'p', name: 'P', diagram: { type: 'flow', packets: some(60), nodes: [], edges: [] } }] };
    expect(messages(file)).toEqual([`pages.0.diagram.packets.p100: ${sceneTexts().tooManyPackets(100)}`]);
  });

  it('in the pieces and the steps', () => {
    const flow = (node: JsonObject, edge: JsonObject = {}): JsonObject => ({ type: 'flow', format: 2, nodes: [{ id: 'a', ...node }], edges: [{ from: 'a', to: 'a', ...edge }] });
    expect(messages(flow({ motion: 'dashes' }))).toEqual([`nodes.0.motion: ${lookTexts().boxMotion}`]);
    expect(messages(flow({ dash: [1] }))).toEqual([`nodes.0.dash: ${lookTexts().dash('2-6', 0.5, 64)}`]);
    expect(messages(flow({}, { every: 100 }))).toEqual([`edges.0.every: ${lookTexts().every(200, 60_000)}`]);
    expect(messages(flow({}, { headSize: 5 }))).toEqual([`edges.0.headSize: ${lookTexts().between('headSize', 0.5, 4)}`]);
    expect(messages({ ...SCENE, animate: { steps: [{ actions: [{ do: 'set', on: 'api', look: { fill: 'red' }, times: 2 }] }] } })).toEqual([`animate.steps.0.actions.0.times: ${sceneTexts().unknownKey('times', '')}`]);
    expect(messages({ ...SCENE, animate: { steps: [{ holdMs: 5 }] } })).toEqual([`animate.steps.0.ids: ${sceneTexts().emptyStep}`]);
  });

  it('in a free shape, by what it is', () => {
    const shape = (more: object): string[] => (ShapeSchema.safeParse({ id: 's', kind: 'rect', x: 0, y: 0, x2: 9, y2: 9, ...more }).error?.issues ?? []).map(({ path }) => path.join('.'));
    expect(shape({ motion: 'latido', shadowX: 3, dash: [4, 4], radius: 300 })).toEqual([]);
    expect(shape({ motion: 'dot' })).toEqual(['motion']);
    expect(shape({ headSize: 2 })).toEqual(['headSize']);
    expect(shape({ kind: 'arrow', motion: 'dot', headSize: 2, dash: [4, 4] })).toEqual([]);
    expect(shape({ kind: 'arrow', shadowColor: '#112233' })).toEqual(['shadowColor']);
  });
});

describe('the definitions of a page and its file', () => {
  const file: JsonObject = { type: 'pages', format: 2, colors: { marca: '#111111' }, packets: { a: { color: 'marca' }, b: {} }, pages: [{ id: 'p', name: 'P', diagram: { type: 'flow', packets: { b: { size: 9 } }, motions: { latido: PULSE }, nodes: [], edges: [] } }] };

  it('are one, and a name of the page replaces the whole one of the file', () => {
    expect(definitionsFor(file, 'p')).toEqual({ colors: { marca: '#111111' }, styles: {}, packets: { a: { color: 'marca' }, b: { size: 9 } }, motions: { latido: PULSE } });
    const { doc } = readPages(file);
    expect(doc.pages[0]?.diagram).toMatchObject({ packets: { a: { color: '#111111' }, b: { size: 9 } }, motions: { latido: { durationMs: 600 } } });
  });

  it('have only the lists that hold something, and nothing that is badly written', () => {
    expect(definitionsIn({ motions: {}, packets: { X: {} }, icons: { a: 3 } })).toEqual({ colors: {}, styles: {} });
    expect(joinDefinitions(NO_DEFINITIONS, definitionsIn({ motions: { dot: PULSE } }))).toBe(NO_DEFINITIONS);
  });

  it('reach an element that is drawn alone', () => {
    expect(lookAlone(SCENE, 'nodes', { id: 'n', icon: 'own:caja' }).icons).toEqual(SCENE.icons);
    expect(resolveLook(SCENE).colors).toBeUndefined();
  });
});

it('says what a connection cannot have together', () => {
  expect(togetherProblems({ carry: 'pedido', motion: 'dot' })).toEqual([{ path: ['carry'], message: lookTexts().carryWithDot }]);
  expect(togetherProblems({ speed: 'fast', motion: 'latido' })).toEqual([{ path: ['speed'], message: lookTexts().speedWithOwnMotion }]);
  expect(togetherProblems({ speed: 'fast', motion: 'dashes', carry: 'pedido' })).toEqual([]);
});

it('keeps a step of today as it is', () => {
  const animate = { preset: 'build', steps: [{ ids: ['a'], edges: [{ from: 'a', to: 'b' }], label: 'A', holdMs: 10 }] };
  expect(AnimateSchema.parse(animate)).toEqual(animate);
  expect(FlowSpecSchema.shape.animate).toBeDefined();
});
