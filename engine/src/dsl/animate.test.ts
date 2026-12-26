import { isObject, type JsonObject } from '../model/model.js';
import { describe, expect, test } from 'vitest';
import { DIAGRAM_TYPES, DiagramSpecSchema } from '../types.js';
import { MINIMAL_SPECS } from '../test-utils.js';
import { parseOak, toOak } from './index.js';

const parsed = (text: string) => parseOak(text);
const animateOf = (text: string) => {
  const { data } = parsed(text);
  return isObject(data) ? data.animate : undefined;
};
const messages = (text: string): string[] => parsed(text).errors.map((e) => `${e.line}: ${e.message}`);

describe('animate block', () => {
  test('flow: header and steps map to the JSON fields', () => {
    const r = parsed(`flow
a "A"
b "B"
a -> b
animate build 8s loop
  step a, b
  step a -> b : "Etiqueta" hold 2s
  step b hold 800ms
`);
    expect(r.errors).toEqual([]);
    expect(r.data).toMatchObject({
      animate: {
        preset: 'build',
        durationMs: 8000,
        loop: true,
        steps: [
          { ids: ['a', 'b'] },
          { ids: ['a', 'b'], edges: [{ from: 'a', to: 'b' }], label: 'Etiqueta', holdMs: 2000 },
          { ids: ['b'], holdMs: 800 },
        ],
      },
    });
    expect(DiagramSpecSchema.safeParse(r.data).success).toBe(true);
  });

  test('chart: works in a family without edges, bare animate is allowed', () => {
    const r = parsed(`chart bar
series "Ventas" 1, 2, 3
animate pulse once
`);
    expect(r.errors).toEqual([]);
    expect(r.data).toMatchObject({ animate: { preset: 'pulse', loop: false } });
  });

  test('a node called animate needs the node prefix and round-trips', () => {
    const x = { ...MINIMAL_SPECS.flow, nodes: [{ id: 'animate', label: 'X' }, { id: 'b', label: 'B' }], edges: [{ from: 'animate', to: 'b' }] };
    const text = toOak(x);
    expect(text).toContain('node animate');
    const r = parseOak(text);
    expect(r.errors).toEqual([]);
  });

  test.each(['a -> b, c', 'a, c -> d, b', 'a -> b, c, b -> d', 'a -> b, c -> d, e'])('a step keeps its order of boxes and arrows: %s', (items) => {
    const text = toOak({ ...MINIMAL_SPECS.flow, animate: animateOf(`flow\nanimate build\n  step ${items}\n`) });
    expect(text).toContain(`animate build\n  step ${items}\n`);
  });

  test.each(DIAGRAM_TYPES)('%s round-trips and validates', (type) => {
    const x = {
      ...MINIMAL_SPECS[type],
      animate: { preset: 'walkthrough', durationMs: 1500, loop: false, steps: [{ ids: ['p', 'q'], edges: [{ from: 'p', to: 'q' }], label: 'Hola: mundo', holdMs: 2500 }, { ids: ['q'] }] },
    };
    const text = toOak(x);
    expect(text).toContain('animate walkthrough 1500ms once');
    expect(text).toContain('  step p -> q : Hola: mundo hold 2500ms');
    const r = parseOak(text);
    expect(r.errors).toEqual([]);
    expect(r.data).toEqual(x);
    expect(toOak(r.data)).toBe(text);
    const valid = DiagramSpecSchema.safeParse(r.data);
    expect(valid.success ? [] : valid.error.issues).toEqual([]);
  });

  test('an animate that the block cannot express falls back to set and survives', () => {
    const x = { ...MINIMAL_SPECS.flow, animate: { steps: [{ ids: ['a', 'b'], edges: [{ from: 'b', to: 'a' }, { from: 'a', to: 'a' }] }, { ids: ['a'], edges: [{ from: 'a', to: 'z' }] }] } };
    const text = toOak(x);
    expect(parseOak(text).data).toEqual(x);
  });

  test.each<JsonObject>([
    { ids: ['a'], label: 'Espera hold 2s' },
    { ids: ['a'], label: 'Espera hold' },
    { ids: ['a', 'hold'] },
    { ids: ['a', 'b'], edges: [] },
  ])('step %j survives the round trip', (step) => {
    const x = { ...MINIMAL_SPECS.flow, nodes: [...(MINIMAL_SPECS.flow.nodes ?? []), { id: 'hold', label: 'H' }], animate: { preset: 'build', steps: [step] } };
    const r = parseOak(toOak(x));
    expect(r.errors).toEqual([]);
    expect(r.data).toEqual(x);
  });

  test('errors are in Spanish with line numbers', () => {
    expect(messages('flow\nanimate bounce\n')[0]).toMatch(/^2: Palabra inesperada «bounce» en animate/);
    expect(messages('flow\nanimate build 0s\n')[0]).toMatch(/^2: La duración «0s» debe ser mayor que cero/);
    expect(messages('flow\nanimate build pulse\n')[0]).toMatch(/^2: .*repite/);
    expect(messages('flow\nanimate\n  step\n')[0]).toMatch(/^3: Falta el id del paso/);
    expect(messages('flow\nanimate\n  step a ->\n')[0]).toMatch(/^3: Falta el destino/);
    expect(messages('flow\nanimate\n  step a b\n')[0]).toMatch(/^3: Separa los ids con comas/);
    expect(messages('flow\nanimate\n  step a hold x\n')[0]).toMatch(/^3: Duración inválida/);
    expect(messages('flow\nanimate\n  step a hold\n')[0]).toMatch(/^3: Falta la duración/);
    expect(messages('flow\nanimate\n  wait a\n')[0]).toMatch(/^3: Dentro de animate solo van pasos/);
    expect(messages('chart bar\nanimate\n  step a : \n')[0]).toMatch(/^3: Falta la etiqueta/);
  });
});

describe('animate in JSON', () => {
  test.each(DIAGRAM_TYPES)('%s accepts and rejects', (type) => {
    const ok = DiagramSpecSchema.safeParse({ ...MINIMAL_SPECS[type], animate: { preset: 'build', durationMs: 5000, loop: true, steps: [{ ids: ['a'], holdMs: 1000 }] } });
    expect(ok.success).toBe(true);
    const bad = DiagramSpecSchema.safeParse({ ...MINIMAL_SPECS[type], animate: { preset: 'bounce' } });
    expect(bad.success).toBe(false);
  });
});
