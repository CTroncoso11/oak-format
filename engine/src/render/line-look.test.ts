import { describe, expect, it } from 'vitest';
import { movingLayer } from '../motion/own.js';
import { applyMotion } from '../motion/index.js';
import type { Json, JsonObject } from '../model/model.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from './index.js';

/* `dash`, `weight` and `headSize` of the connections, the free arrows and the borders. */

const svgOf = async (doc: JsonObject): Promise<string> => (await renderDiagram(readDiagram({ format: 2, ...doc }).spec)).svg;

const TYPES = ['flow', 'architecture', 'er', 'class', 'state'] as const;
type GraphType = (typeof TYPES)[number];
const LISTS: Record<GraphType, [nodes: string, edges: string]> = {
  flow: ['nodes', 'edges'],
  architecture: ['nodes', 'edges'],
  er: ['entities', 'relations'],
  class: ['classes', 'relations'],
  state: ['states', 'transitions'],
};

/** Two boxes far from each other and a connection; the first box and the connection take the fields. */
function graph(type: GraphType, box: JsonObject, edge: JsonObject = {}): JsonObject {
  const [nodes, edges] = LISTS[type];
  const named = (id: string): JsonObject => ({ id, ...(type === 'architecture' ? { title: id } : {}) });
  return { type, direction: 'right', [nodes]: [{ ...named('a'), ...box }, named('b')], [edges]: [{ from: 'a', to: 'b', ...edge }], positions: { a: { x: 0, y: 0 }, b: { x: 500, y: 0 } } };
}

const groupOf = (svg: string, cls: string): string => svg.slice(svg.search(new RegExp(`<g class="${cls}[^"]*"`)));
const openOf = (group: string): string => /^<g\b[^>]*>/.exec(group)?.[0] ?? '';
const lineOf = (svg: string): string => /<path\b[^>]*>/.exec(groupOf(svg, 'oak-edge'))?.[0] ?? '';
const boxOf = (svg: string): string => openOf(groupOf(svg, 'oak-node'));
const markerOf = (svg: string, line: string, side = 'end'): string => {
  const id = new RegExp(`(?:marker-${side}[:=]"?|--em:)url\\(#([^)]+)\\)`).exec(line)?.[1] ?? 'none';
  return new RegExp(`<marker id="${id}"[^>]*>.*?</marker>`).exec(svg)?.[0] ?? '';
};
const attr = (tag: string, name: string): number => Number(new RegExp(`\\s${name}="([-\\d.]+)"`).exec(tag)?.[1]);

/** Height in pixels of a head on a line of `width`. */
const headOf = (marker: string, width: number): number => attr(marker, 'markerHeight') * (marker.includes('userSpaceOnUse') ? 1 : width);
/** Where the tip of a head is, from the end of its line. */
const tipOf = (marker: string, width: number): number => {
  const [, , w = 0] = /viewBox="([-\d. ]+)"/.exec(marker)?.[1]?.split(' ').map(Number) ?? [];
  const px = marker.includes('userSpaceOnUse') ? 1 : width;
  return ((w - attr(marker, 'refX')) * attr(marker, 'markerWidth') * px) / w;
};
const xs = (tag: string): number[] => [...tag.matchAll(/[ML]([-\d.]+) [-\d.]+/g)].map((m) => Number(m[1]));

describe.each(['flow', 'architecture', 'state'] as const)('the dash of a connection of %s', (type) => {
  it('has the numbers written, over the ones of its line, its kind and its width', async () => {
    const written: JsonObject[] = [{}, { line: 'dotted' }, { line: 'solid' }, { kind: 'ret' }, { kind: 'message' }, { weight: 'thick' }, { weight: 3 }];
    for (const edge of written) {
      const line = lineOf(await svgOf(graph(type, {}, { ...edge, dash: [12, 7, 1, 7] })));
      expect(line).toMatch(/style="(?:[^"]*;)?stroke-dasharray:12 7 1 7;stroke-linecap:round[;"]/);
      expect(line).not.toMatch(/el-dotted|el-solid|--wd/);
    }
  });

  it('has flat ends where round ones would close its gaps', async () => {
    expect(lineOf(await svgOf(graph(type, {}, { weight: 6, dash: [6, 6] })))).toContain('stroke-dasharray:6 6;stroke-linecap:butt');
  });

  it('says that it is dashed, so that nothing draws it as a whole line', async () => {
    const svg = await svgOf(graph(type, {}, { dash: [12, 7] }));
    expect(lineOf(svg)).toMatch(/class="[^"]*\bel-dashed\b/);
    expect(applyMotion(svg, { preset: 'build' })).not.toContain('<path pathLength');
    expect(applyMotion(await svgOf(graph(type, {})), { preset: 'build' })).toContain('<path pathLength');
  });
});

describe('the dash loop of the animated files', () => {
  it('moves an own dash by whole turns', async () => {
    const line = lineOf(await svgOf(graph('flow', {}, { dash: [6, 3, 1, 3] })));
    expect(line).toMatch(/class="[^"]*\bel-own\b/);
    expect(line).toContain('--dl:-26');
    expect(lineOf(await svgOf(graph('flow', {}, { line: 'dashed' })))).not.toMatch(/el-own|--dl/);
  });
});

describe.each(['dashes', 'dot', 'glow'] as const)('%s over an own dash', (motion) => {
  it('takes the whole line, without its gaps and its heads', async () => {
    const svg = await svgOf(graph('flow', {}, { dash: [6, 3], headSize: 2, weight: 4, motion }));
    const layer = movingLayer(lineOf(svg), motion);
    expect(xs(layer)).toEqual(xs(lineOf(svg)));
    const css = /<style>(.*)<\/style>/s.exec(applyMotion(svg, {}))?.[1] ?? '';
    expect(css).toMatch(new RegExp(`\\[data-motion="${motion}"\\]>\\.oak-mv>path\\{[^}]*stroke-dasharray:[^;}]+!important`));
    expect(css).toMatch(/\.oak-mv>path\{[^}]*marker:none!important;stroke-linecap:round!important/);
  });
});

describe.each(TYPES)('the size of the heads of a connection of %s', (type) => {
  const edge: JsonObject = type === 'class' ? { kind: 'dependency' } : {};
  const base = type === 'er' || type === 'class' ? 1.3 : 1.4;

  it.each([0.5, 1, 2, 4])('is %s times the usual one', async (headSize) => {
    const [plain, svg] = [await svgOf(graph(type, {}, edge)), await svgOf(graph(type, {}, { ...edge, headSize }))];
    const usual = type === 'er' || type === 'class' ? headOf(markerOf(plain, lineOf(plain)), base) : 9.8;
    expect(headOf(markerOf(svg, lineOf(svg)), base)).toBeCloseTo(usual * headSize, 0);
  });

  it('grows with the width too', async () => {
    const [one, two] = [await svgOf(graph(type, {}, { ...edge, weight: 5 })), await svgOf(graph(type, {}, { ...edge, weight: 5, headSize: 2 }))];
    expect(headOf(markerOf(two, lineOf(two)), 5)).toBeCloseTo(headOf(markerOf(one, lineOf(one)), 5) * 2, 0);
  });

  it('leaves the tip on the border of the box', async () => {
    const width = 5;
    const looks: { headSize: number; weight?: number }[] = [{ headSize: 4 }, { headSize: 4, weight: width }, { headSize: 0.5, weight: 24 }];
    for (const { headSize, weight } of looks) {
      const svg = await svgOf(graph(type, {}, { ...edge, headSize, ...(weight === undefined ? {} : { weight }) }));
      const line = lineOf(svg);
      const px = weight ?? base;
      const whole = Math.max(...xs(/<path class="oak-hit"[^>]*>/.exec(groupOf(svg, 'oak-edge'))?.[0] ?? ''));
      expect(Math.abs(Math.max(...xs(line)) + tipOf(markerOf(svg, line), px) - whole)).toBeLessThan(0.35);
    }
  });

  it('writes nothing when it is not set', async () => {
    expect(await svgOf(graph(type, {}, edge))).not.toMatch(/el-own|--dl|--nc|--sc|sh-dash/);
  });
});

describe('the heads of a connection', () => {
  it('have the colour of the theme when the connection has none', async () => {
    const svg = await svgOf(graph('flow', {}, { headSize: 2 }));
    expect(markerOf(svg, lineOf(svg))).toContain('color:var(--accent)');
  });

  it('are two different markers when only their size changes', async () => {
    const svg = await svgOf({ type: 'flow', nodes: [{ id: 'a' }, { id: 'b' }], edges: [1, 2, 3].flatMap((headSize): JsonObject[] => [{ from: 'a', to: 'b', headSize }, { from: 'a', to: 'b', headSize, end: 'diamond' }]) });
    const ids = [...svg.matchAll(/<marker id="(oak-(?:m|ed)-[^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThanOrEqual(6);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keep the outline near the line when they grow', async () => {
    const strokes = async (headSize?: number): Promise<number> => {
      const svg = await svgOf(graph('flow', {}, { end: 'triangle', ...(headSize === undefined ? {} : { headSize }) }));
      const marker = markerOf(svg, lineOf(svg));
      return (Number(/style="stroke-width:([\d.]+)"/.exec(marker)?.[1] ?? 1.3) * attr(marker, 'markerWidth')) / 14;
    };
    expect(await strokes()).toBeCloseTo(1.3, 2);
    expect(await strokes(4)).toBeCloseTo(2.6, 1);
  });

  it('push away the texts at the ends', async () => {
    const at = async (edge: JsonObject): Promise<number> => {
      const svg = await svgOf(graph('flow', {}, { toCard: '1', end: 'triangle', ...edge }));
      return attr(/<text[^>]*>/.exec(groupOf(svg, 'oak-eend'))?.[0] ?? '', 'y');
    };
    expect((await at({ headSize: 4 })) - (await at({}))).toBeCloseTo(21, 0);
  });
});

describe.each(TYPES)('the dash of the border of a box of %s', (type) => {
  it('has the numbers written, over its line', async () => {
    const written: JsonObject[] = [{}, { line: 'dotted' }, { line: 'solid' }, { status: 'prop' }, { weight: 2 }];
    for (const box of written) {
      const svg = await svgOf(graph(type, { ...box, dash: [10, 5] }));
      expect(boxOf(svg)).toMatch(/--nd:10 5["; ]/);
      expect(groupOf(svg, 'oak-node')).toMatch(/class="[^"]*\boak-bd\b/);
    }
    expect(boxOf(await svgOf(graph(type, { weight: 6, dash: [10, 5] })))).toContain('--nd:10 5;--nc:butt');
  });
});

describe('the dash of a free shape', () => {
  const shapeSvg = (shape: JsonObject): Promise<string> => svgOf({ type: 'flow', nodes: [{ id: 'n' }], edges: [], shapes: [{ id: 's', kind: 'rect', x: 0, y: 200, ...shape }] });
  const openOfShape = (svg: string): string => openOf(groupOf(svg, 'oak-shape '));
  const arrow: JsonObject = { kind: 'arrow', x2: 300, y2: 200 };
  const arrowLine = (svg: string): string => /<path class="sh-body"[^>]*>/.exec(groupOf(svg, 'oak-shape '))?.[0] ?? '';

  it.each<[string, JsonObject]>([['rect', {}], ['ellipse', {}], ['table', { rows: [['a', 'b']] }]])('is on the border of %s', async (kind, more: Record<string, Json>) => {
    const open = openOfShape(await shapeSvg({ kind, ...more, dash: [10, 5] }));
    expect(open).toMatch(/class="[^"]*\bsh-dash\b/);
    expect(open).toMatch(/--sd:10 5["; ]/);
    expect(openOfShape(await shapeSvg({ kind, ...more, weight: 6, line: 'dotted', dash: [10, 5] }))).toContain('--sd:10 5;--sc:butt');
  });

  it('is on an arrow, over its line', async () => {
    const line = arrowLine(await shapeSvg({ ...arrow, line: 'dotted', dash: [10, 5] }));
    expect(line).toContain(' stroke-dasharray="10 5"');
    expect(line.match(/stroke-dasharray/g)).toHaveLength(1);
    expect(arrowLine(await shapeSvg({ ...arrow, weight: 6, dash: [10, 5] }))).toMatch(/style="[^"]*stroke-linecap:butt"/);
    expect(openOfShape(await shapeSvg({ ...arrow, dash: [10, 5] }))).not.toMatch(/sh-dash|--sd/);
  });

  it('gives an arrow bigger heads, inside of the frame', async () => {
    const [plain, big] = [await shapeSvg(arrow), await shapeSvg({ ...arrow, headSize: 4 })];
    expect(headOf(markerOf(big, arrowLine(big)), 1.5)).toBeCloseTo(headOf(markerOf(plain, arrowLine(plain)), 1.5) * 4, 0);
    const bottom = (svg: string): number => {
      const [, y = 0, , h = 0] = /viewBox="([-\d. ]+)"/.exec(svg)?.[1]?.split(' ').map(Number) ?? [];
      return y + h;
    };
    expect(bottom(big)).toBeGreaterThanOrEqual(200 + 6 * 4);
    expect(bottom(big)).toBeGreaterThan(bottom(plain));
  });
});
