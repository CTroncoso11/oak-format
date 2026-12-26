import { describe, expect, it } from 'vitest';
import { SAMPLES } from './test-samples.js';
import { DIAGRAM_TYPES, type DiagramType } from '../types.js';
import { parseDiagram, renderDiagram } from './index.js';
import { routeMeta, svgFrame } from './test-helpers.js';

const ROUTED: readonly DiagramType[] = ['flow', 'architecture', 'er', 'class', 'state'];
const starter = (type: DiagramType): ReturnType<typeof parseDiagram> => parseDiagram(SAMPLES[type]);

describe('parseDiagram', () => {
  it('accepts every starter and fills defaults', () => {
    for (const type of DIAGRAM_TYPES) expect(starter(type).type).toBe(type);
    const flow = parseDiagram({ type: 'flow', nodes: [{ id: 'a' }], edges: [] });
    expect(flow).toMatchObject({ legend: true, iconColor: 'theme', nodes: [{ id: 'a', kind: 'action', label: '' }] });
  });

  it('rejects unknown types, missing fields and bad ids', () => {
    expect(() => parseDiagram({ type: 'pie-chart' })).toThrow();
    expect(() => parseDiagram({ type: 'flow', nodes: [{ id: 'con espacio' }], edges: [] })).toThrow('id: solo letras, números, _ . -');
    expect(() => parseDiagram(null)).toThrow();
  });
});

describe('renderDiagram', () => {
  it.each(DIAGRAM_TYPES)('renders the %s starter to a sized svg', async (type) => {
    const out = await renderDiagram(starter(type));
    expect(out.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(out.svg.endsWith('</svg>')).toBe(true);
    expect(out.width).toBeGreaterThan(0);
    expect(out.height).toBeGreaterThan(0);
    const frame = svgFrame(out.svg);
    expect(frame.width).toBeCloseTo(out.width, 0);
    expect(frame.height).toBeCloseTo(out.height, 0);
    if (type !== 'gantt') expect(out.svg).toContain(`data-oak="${type}"`);
  });

  it.each(DIAGRAM_TYPES)('strips the route metadata of the %s starter by default', async (type) => {
    const out = await renderDiagram(starter(type));
    expect(out.svg).not.toContain('oak-route');
  });

  it.each(ROUTED)('keeps the route metadata of the %s starter for the editor', async (type) => {
    const out = await renderDiagram(starter(type), { editor: true });
    const ctx = routeMeta(out.svg);
    expect(ctx).toBeDefined();
    expect(Object.keys(ctx?.leaves ?? {}).length).toBeGreaterThan(0);
  });

  it('only differs from the editor output by the metadata', async () => {
    const spec = starter('flow');
    const plain = await renderDiagram(spec);
    const editor = await renderDiagram(spec, { editor: true });
    expect(editor.svg.replace(/<metadata class="oak-route">[^<]*<\/metadata>/, '')).toBe(plain.svg);
    expect(editor.width).toBe(plain.width);
    expect(editor.legend).toBe(plain.legend);
  });
});

describe('a diagram without pieces', () => {
  const BARE: readonly (readonly [type: DiagramType, spec: object])[] = [
    ['flow', { edges: [] }],
    ['architecture', { edges: [] }],
    ['er', { entities: [] }],
    ['class', { classes: [], namespaces: [{ id: 'n', title: 'N', classes: [] }] }],
    ['state', { states: [] }],
    ['sequence', { participants: [], steps: [{ divider: 'Pago' }] }],
  ];
  it.each(BARE)('is an empty canvas (%s)', async (type, spec) => {
    const out = await renderDiagram(parseDiagram({ type, ...spec }));
    expect(out).toMatchObject({ width: 600, height: 120, legend: '' });
  });

  const link = { from: 'a', to: 'b' };
  const LINKED: readonly (readonly [type: DiagramType, spec: object, message: string])[] = [
    ['flow', { edges: [link] }, 'Conexión a → b: no existe el nodo "a".'],
    ['flow', { edges: [], lanes: [{ id: 'l', title: 'L', nodes: ['a'] }] }, 'Carril "l": no existe el nodo "a".'],
    ['architecture', { edges: [link] }, 'Conexión a → b: no existe el nodo "a".'],
    ['er', { entities: [], relations: [{ ...link, fromCard: 'one', toCard: 'one' }] }, 'Conexión a → b: no existe el nodo "a".'],
    ['class', { classes: [], relations: [{ ...link, kind: 'association' }] }, 'Conexión a → b: no existe el nodo "a".'],
    ['class', { classes: [], namespaces: [{ id: 'n', title: 'N', classes: ['a'] }] }, 'no existe la clase "a"'],
    ['state', { states: [], transitions: [link] }, 'Conexión a → b: no existe el nodo "a".'],
    ['sequence', { participants: [], steps: [{ ...link, label: 'hola' }] }, 'Mensaje a → b: no existe el participante "a".'],
    ['sequence', { participants: [], steps: [{ note: 'Ojo', over: ['a'] }] }, 'Nota "Ojo": no existe el participante "a".'],
  ];
  it.each(LINKED)('says which name points to nothing (%s, %#)', async (type, spec, message) => {
    await expect(renderDiagram(parseDiagram({ type, ...spec }))).rejects.toThrow(message);
  });

  it('says what a mind map and a chart need', () => {
    expect(() => parseDiagram({ type: 'mindmap' })).toThrow('falta el centro del mapa, por ejemplo root Tienda');
    expect(() => parseDiagram({ type: 'chart', series: [] })).toThrow('faltan las categorías, por ejemplo categories Ene, Feb');
    expect(() => parseDiagram({ type: 'chart', categories: 3, series: [] })).toThrow('se esperaba arreglo');
  });
});
