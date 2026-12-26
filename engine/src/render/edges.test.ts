import { describe, expect, it } from 'vitest';
import { EDGE_CLASS, EDGE_TEXT } from '../svg.js';
import { measure } from '../text.js';
import { theme } from '../theme.js';
import { EdgeKindSchema, EdgeSchema, type Edge, type EdgeKind } from '../types.js';
import { checkEdgeEnds, edgeInputs, edgeLegend, prepareEdges, renderEdges } from './edges.js';
import type { LaidEdge, Layout } from './graph.js';
import { count } from './test-helpers.js';

const KINDS = EdgeKindSchema.options;
const edge = (input: { from: string; to: string; label?: string; kind?: EdgeKind }): Edge => EdgeSchema.parse(input);

const layoutWith = (laid: LaidEdge[]): Layout => ({
  x: 0,
  y: 0,
  width: 400,
  height: 200,
  boxes: new Map(),
  edges: new Map(laid.map((e) => [e.id, e])),
});

describe('prepareEdges', () => {
  it('numbers edges in order and wraps long labels', () => {
    const prepared = prepareEdges([
      edge({ from: 'a', to: 'b' }),
      edge({ from: 'b', to: 'c', label: 'una etiqueta bastante larga que no cabe en ciento cincuenta píxeles de ancho' }),
    ]);
    expect(prepared.map((e) => e.id)).toEqual(['e0', 'e1']);
    expect(prepared[0]?.lines).toEqual([]);
    expect(prepared[1]?.lines.length).toBeGreaterThan(1);
  });

  it('uses the custom label formatter', () => {
    const prepared = prepareEdges([edge({ from: 'a', to: 'b', label: 'x' })], (e) => `[${e.label ?? ''}]`);
    expect(prepared[0]?.lines).toEqual(['[x]']);
  });
});

describe('edgeInputs', () => {
  it('gives the label of a wide line room for letters longer than their measure', () => {
    const [usual, wide] = edgeInputs(prepareEdges([{ from: 'a', to: 'b', kind: 'flow', label: 'una etiqueta larga' }, { from: 'a', to: 'b', kind: 'flow', label: 'una etiqueta larga', weight: 14 }]));
    const text = measure('una etiqueta larga', EDGE_TEXT);
    expect(usual?.label?.width).toBe(Math.ceil(text) + 4);
    expect(wide?.label?.width).toBe(Math.ceil(text * 1.05) + 4 + 2 * (wide?.side ?? 0));
  });

  it('sizes labels from their lines and omits the size for unlabelled edges', () => {
    const [plain, labelled, twoLines] = edgeInputs(
      prepareEdges([
        edge({ from: 'a', to: 'b' }),
        edge({ from: 'a', to: 'b', label: 'sí' }),
        edge({ from: 'a', to: 'b', label: 'una etiqueta bastante larga que no cabe en ciento cincuenta píxeles' }),
      ]),
    );
    expect(plain).toEqual({ id: 'e0', from: 'a', to: 'b', label: undefined });
    expect(labelled?.label?.width).toBeGreaterThan(4);
    expect(labelled?.label?.height).toBe(14);
    expect(twoLines?.label?.height).toBeGreaterThan(labelled?.label?.height ?? 0);
  });
});

describe('renderEdges', () => {
  const edges = prepareEdges(KINDS.map((kind, i) => edge({ from: `n${i}`, to: `m${i}`, kind, label: i % 2 === 0 ? `k ${kind}` : undefined })));
  const laid = edges.map((e, i): LaidEdge => ({
    id: e.id,
    points: [{ x: 0, y: i * 10 }, { x: 100, y: i * 10 }],
    label: { x: 40, y: i * 10 - 16, width: 30, height: 14 },
  }));
  const { lines, labels } = renderEdges(edges, layoutWith(laid));

  it('draws one oak-edge group per edge with its index, styled path and hit area', () => {
    expect(count(lines, /<g class="oak-edge"/g)).toBe(KINDS.length);
    KINDS.forEach((kind, i) => {
      expect(lines).toContain(`<g class="oak-edge" data-index="${i}" data-from="n${i}" data-to="m${i}" data-kind="${kind}">`);
      expect(lines).toContain(`<path class="${EDGE_CLASS[kind]}`);
      expect(lines).toContain(`<path class="oak-hit" d="M0 ${i * 10}L100 ${i * 10}"/></g>`);
    });
  });

  it('draws labels only for edges with text, with their data box', () => {
    expect(count(labels, /<g class="oak-elabel"/g)).toBe(KINDS.filter((_, i) => i % 2 === 0).length);
    expect(labels).toContain('<g class="oak-elabel" data-index="0" data-x="40" data-y="-16" data-w="30" data-h="14">');
    expect(labels).toContain('>k flow</text>');
    expect(labels).not.toContain('data-index="1"');
  });

  it('skips edges the layout did not route', () => {
    const out = renderEdges(edges, layoutWith(laid.slice(0, 1)));
    expect(count(out.lines, /<g class="oak-edge"/g)).toBe(1);
  });

  it('styles every edge kind with a stylesheet rule whose markers exist', () => {
    const { css, defs } = theme();
    for (const kind of KINDS) {
      const rule = new RegExp(`\\.${EDGE_CLASS[kind]}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
      expect(rule, kind).toBeDefined();
      for (const [, id] of (rule ?? '').matchAll(/url\(#([\w-]+)\)/g)) expect(defs, `${kind} → ${id}`).toContain(`<marker id="${id}"`);
    }
  });

  it('gives arrow markers to directed kinds and both ends to "both"', () => {
    const { css } = theme();
    const rule = (kind: EdgeKind): string => new RegExp(`\\.${EDGE_CLASS[kind]}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
    for (const kind of ['flow', 'sync', 'async', 'ret', 'prop', 'risk', 'both'] as const) expect(rule(kind)).toContain('marker-end');
    expect(rule('both')).toContain('marker-start');
  });
});

describe('edgeLegend', () => {
  it('lists only the kinds in use, in a fixed order', () => {
    const items = edgeLegend([edge({ from: 'a', to: 'b', kind: 'risk' }), edge({ from: 'a', to: 'b', kind: 'sync' }), edge({ from: 'a', to: 'b', kind: 'risk' })]);
    expect(items.map((i) => i.label)).toEqual(['Llamada síncrona', 'Riesgo']);
    expect(items[0]?.html).toContain('class="e-sync"');
  });

  it('covers every edge kind', () => {
    expect(edgeLegend(KINDS.map((kind) => edge({ from: 'a', to: 'b', kind })))).toHaveLength(KINDS.length);
  });
});

describe('checkEdgeEnds', () => {
  it('accepts edges between known nodes', () => {
    expect(() => checkEdgeEnds([edge({ from: 'a', to: 'b' })], new Set(['a', 'b']))).not.toThrow();
  });

  it('names the missing node in Spanish', () => {
    expect(() => checkEdgeEnds([edge({ from: 'a', to: 'zz' })], new Set(['a']))).toThrow('Conexión a → zz: no existe el nodo "zz".');
  });
});

describe('edge data attributes', () => {
  it('writes data-from, data-to and data-kind on every edge group', () => {
    const edges = prepareEdges([edge({ from: 'a.b', to: 'c', kind: 'both' })]);
    const laid: LaidEdge[] = [{ id: edges[0]?.id ?? '', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }] }];
    const { lines } = renderEdges(edges, layoutWith(laid));
    expect(lines).toContain('data-from="a.b" data-to="c" data-kind="both"');
  });
});
