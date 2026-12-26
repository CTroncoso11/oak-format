import { describe, expect, it } from 'vitest';
import { StateSpecSchema, type StateSpec } from '../specs/state.js';
import { renderState } from './state.js';
import { routeMeta } from './test-helpers.js';

const spec = (input: unknown): StateSpec => StateSpecSchema.parse(input);

const machine = {
  type: 'state',
  states: [
    { id: 'ini', kind: 'start' },
    { id: 'a', label: 'Activo', entry: 'abrir', do: 'procesar', note: 'nota' },
    {
      id: 'comp',
      label: 'Compuesto',
      states: [
        { id: 'c1', label: 'Uno' },
        { id: 'h', kind: 'history' },
      ],
    },
    { id: 'ch', kind: 'choice' },
    { id: 'f', kind: 'fork' },
    { id: 'fin', kind: 'end' },
  ],
  transitions: [
    { from: 'ini', to: 'a' },
    { from: 'a', to: 'comp', label: 'entrar' },
    { from: 'h', to: 'c1' },
    { from: 'comp', to: 'ch', label: 'salir' },
    { from: 'ch', to: 'f', label: '[sí]' },
    { from: 'f', to: 'fin' },
  ],
};

const box = (svg: string, id: string): { x: number; y: number } => {
  const m = new RegExp(`data-id="${id}" data-x="([-\\d.]+)" data-y="([-\\d.]+)"`).exec(svg);
  return { x: Number(m?.[1]), y: Number(m?.[2]) };
};

describe('renderState', () => {
  it('renders nodes, composites as zones and transitions with route metadata', async () => {
    const out = await renderState(spec(machine));
    expect(out.svg).toContain('data-oak="state"');
    expect(out.svg).toContain('<metadata class="oak-route">');
    for (const id of ['ini', 'a', 'c1', 'h', 'ch', 'f', 'fin', 'a__note']) expect(out.svg).toContain(`class="oak-node" data-id="${id}"`);
    expect(out.svg).toContain('class="oak-zone" data-id="comp"');
    expect(out.svg.match(/class="oak-edge"/g)?.length).toBe(machine.transitions.length);
    expect(out.svg).toContain('class="sm-kw">entry');
    expect(out.svg).toContain('class="sm-note-link"');
    expect(out.legend).toContain('Estado compuesto');
    expect(out.legend).toContain('Historial');
  });

  it('routes transitions that end on a composite state', async () => {
    const out = await renderState(spec(machine));
    const meta = /<metadata class="oak-route">([^<]*)<\/metadata>/.exec(out.svg)?.[1] ?? '';
    const ctx = JSON.parse(meta.replace(/&quot;/g, '"')) as { leaves: Record<string, unknown>; centered: string[] };
    expect(Object.keys(ctx.leaves)).toContain('comp');
    expect(ctx.centered).toEqual(expect.arrayContaining(['ini', 'fin', 'ch', 'h']));
  });

  it('pins nodes to given positions and keeps every transition drawn', async () => {
    const out = await renderState(spec({ ...machine, positions: { a: { x: 400, y: 300 }, c1: { x: 40, y: 500 } } }));
    expect(box(out.svg, 'a')).toEqual({ x: 400, y: 300 });
    expect(box(out.svg, 'c1')).toEqual({ x: 40, y: 500 });
    const zone = box(out.svg, 'comp');
    expect(zone.y).toBeLessThan(500);
    const paths = [...out.svg.matchAll(/<g class="oak-edge" data-index="\d+"[^>]*><path class="e-[a-z]+" d="([^"]+)"/g)];
    expect(paths.length).toBe(machine.transitions.length);
  });

  it('rejects unknown states and duplicated ids', async () => {
    await expect(renderState(spec({ ...machine, transitions: [{ from: 'a', to: 'zz' }] }))).rejects.toThrow('"zz"');
    await expect(renderState(spec({ ...machine, states: [...machine.states, { id: 'c1' }] }))).rejects.toThrow('Id repetido');
  });

  it('marks one selection body on every state node, including attached notes', async () => {
    const out = await renderState(spec(machine));
    for (const id of ['ini', 'a', 'c1', 'h', 'ch', 'f', 'fin', 'a__note']) {
      const group = new RegExp(`<g class="oak-node" data-id="${id}"[^>]*>([\\s\\S]*?)<\\/g>`).exec(out.svg)?.[1] ?? '';
      expect((group.match(/\bdata-body(?=[\s/>])/g) ?? []).length, id).toBe(1);
    }
    const group = (id: string): string => new RegExp(`<g class="oak-node" data-id="${id}"[^>]*>([\\s\\S]*?)<\\/g>`).exec(out.svg)?.[1] ?? '';
    expect(group('ch')).toMatch(/<path class="dec"[^>]*data-body/);
    expect(group('ini')).toMatch(/<ellipse class="start"[^>]*data-body/);
    expect(group('a__note')).toMatch(/<path class="note-box"[^>]*data-body/);
  });

  it('honours w and h overrides and wraps at the requested width', async () => {
    const fixed = await renderState(spec({ type: 'state', states: [{ id: 'a', label: 'Activo', w: 220, h: 120 }], transitions: [] }));
    const box = (svg: string, id: string): { width: number; height: number } => {
      const m = new RegExp(`data-id="${id}"[^>]*data-w="([\\d.]+)" data-h="([\\d.]+)"`).exec(svg);
      return { width: Number(m?.[1]), height: Number(m?.[2]) };
    };
    expect(box(fixed.svg, 'a')).toEqual({ width: 220, height: 120 });
    const label = 'uno dos tres cuatro cinco seis siete ocho nueve diez';
    const wide = await renderState(spec({ type: 'state', states: [{ id: 'a', label }], transitions: [] }));
    const narrow = await renderState(spec({ type: 'state', states: [{ id: 'a', label, w: 90 }], transitions: [] }));
    expect(box(narrow.svg, 'a').height).toBeGreaterThan(box(wide.svg, 'a').height);
    const lines = (svg: string): number => (/<g class="oak-node" data-id="a"[^>]*>([\s\S]*?)<\/g>/.exec(svg)?.[1] ?? '').match(/sm-name/g)?.length ?? 0;
    expect(lines(narrow.svg)).toBeGreaterThan(lines(wide.svg));
  });

  it('keeps the manual path of a transition', async () => {
    const path = { via: [{ x: 400, y: -50 }], exit: 'top', enter: 'bottom', labelAt: 0.3 } as const;
    const parsed = spec({ type: 'state', states: [{ id: 'a' }, { id: 'b' }], transitions: [{ from: 'a', to: 'b', label: 'ir', ...path }] });
    expect(parsed.transitions[0]).toMatchObject(path);
    const out = await renderState(parsed);
    expect(routeMeta(out.svg)?.edges[0]).toMatchObject({ from: 'a', to: 'b', ...path });
  });
});
