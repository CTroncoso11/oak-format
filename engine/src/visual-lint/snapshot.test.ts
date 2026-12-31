import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { analyze } from '../analysis/analyze.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';
import type { Point } from '../render/geometry.js';
import type { RenderedDiagram } from '../types.js';
import { apart, boxOfRegion, contains, pointSegment, regionArea } from '../geometry.js';
import { snapshotOf } from './snapshot.js';
import type { RouteItem, Snapshot } from './types.js';
import { center } from '../geometry-rotation.js';

const drawOf = async (text: string): Promise<{ drawn: RenderedDiagram; snapshot: Snapshot }> => {
  const { drawable, problems } = analyze(text, 'oak');
  if (drawable === undefined) throw new Error(JSON.stringify(problems));
  const { spec } = readDiagram(drawable);
  const drawn = await renderDiagram(spec);
  return { drawn, snapshot: snapshotOf(drawn, spec) };
};
const svgOf = (inside: string, open = 'viewBox="0 0 400 300" width="400" height="300" data-oak="flow"'): RenderedDiagram => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" ${open}>${inside}</svg>`, width: 400, height: 300, legend: '' });
const read = (inside: string, spec: unknown = { type: 'flow', nodes: [], edges: [{ from: 'a', to: 'b' }] }, options: Parameters<typeof snapshotOf>[2] = {}): Snapshot => snapshotOf(svgOf(inside), spec, options);
const node = (id: string, [x, y, w, h]: number[], inside = `<rect data-body x="${x}" y="${y}" width="${w}" height="${h}" style="fill:#fff;stroke:#000;stroke-width:2"/>`, more = ''): string => `<g class="oak-node" data-id="${id}" data-x="${x}" data-y="${y}" data-w="${w}" data-h="${h}"${more}>${inside}</g>`;
const edge = (d: string, more = 'stroke="#000" stroke-width="2"', hit = d): string => `<g class="oak-edge" data-index="0" data-from="a" data-to="b"><path d="${d}" fill="none" ${more}/><path class="oak-hit" d="${hit}"/></g>`;

const FILES = new URL('../../../test/golden/files/', import.meta.url);
const TYPES = ['flow', 'architecture', 'er', 'class', 'state', 'mindmap', 'sankey', 'sequence', 'chart', 'gantt', 'gitgraph', 'topic', 'wireframe'];
const fileOf = (type: string): string => {
  const names = readdirSync(FILES);
  const name = [`${type}.oak`, `fixture-${type}.oak`, ...(type === 'architecture' ? ['arch.oak'] : [])].find((n) => names.includes(n));
  return readFileSync(new URL(name ?? `${type}.oak`, FILES), 'utf8');
};

describe('what is kept from one drawing to the next', () => {
  const svg = svgOf(`<defs><marker id="arr" markerWidth="4" markerHeight="4" refX="4" refY="2"><path d="M0 0L4 2L0 4Z"/></marker></defs>${edge('M0 0L100 0', 'class="flow" marker-end="url(#arr)"')}`);
  const css = (color: string, head: string): string => `.flow { stroke: ${color}; stroke-width: 2 } marker path { fill: ${head} }`;

  it('is not the style: another sheet gives other colours, and the first one the same again', () => {
    const of = (color: string, head = '#000'): Snapshot => snapshotOf(svg, {}, { css: css(color, head) });
    const red = of('#ff0000');
    expect(of('#0000ff').routes[0]?.color).toMatchObject({ r: 0, b: 1 });
    expect(of('#ff0000')).toEqual(red);
    expect(red.routes[0]?.color).toMatchObject({ r: 1, b: 0 });
  });
  it('is not the heads: a drawing with its own one with the name of the theme has it, and the next one does not', () => {
    const plain = svgOf(edge('M0 0L100 0', 'stroke="#000" stroke-width="2" marker-end="url(#arr)"'));
    const before = snapshotOf(plain, {});
    snapshotOf(svg, {});
    expect(snapshotOf(plain, {})).toEqual(before);
  });
  it('is not shared: two lines with the same path have their own points', () => {
    const { routes } = read(`${edge('M0 0L100 0')}${edge('M0 0L100 0').replace('data-index="0"', 'data-index="1"')}`);
    expect(routes).toHaveLength(2);
    expect(routes[0]?.subpaths).toEqual(routes[1]?.subpaths);
    expect(routes[0]?.subpaths[0]?.points[0]).not.toBe(routes[1]?.subpaths[0]?.points[0]);
  });
});

describe('the real drawing of each type', () => {
  const all = new Map<string, { drawn: RenderedDiagram; snapshot: Snapshot }>();
  beforeAll(async () => {
    for (const type of TYPES) all.set(type, await drawOf(fileOf(type)));
  });
  const of = (type: string): { drawn: RenderedDiagram; snapshot: Snapshot } => all.get(type) as { drawn: RenderedDiagram; snapshot: Snapshot };

  it.each(TYPES)('%s: is read whole', (type) => {
    const { drawn, snapshot } = of(type);
    expect(snapshot.type).toBe(type);
    expect(snapshot.broken).toEqual([]);
    expect(snapshot.unread).toEqual([]);
    expect(snapshot.paints.filter((p) => p.isUnread)).toEqual([]);
    expect(snapshot.nodes.length).toBeGreaterThan(0);
    expect(snapshot.labels.length).toBeGreaterThan(0);
    expect(snapshot.canvas).toMatchObject({ width: drawn.width, height: drawn.height });
    const ids = [...snapshot.nodes, ...snapshot.routes, ...snapshot.labels, ...snapshot.paints].map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(TYPES)('%s: has the box of each piece where the drawing says', (type) => {
    const { drawn, snapshot } = of(type);
    for (const m of drawn.svg.matchAll(/<g class="oak-node[^>]*data-id="([^"]*)"[^>]*>/g)) {
      const [x, y, width, height] = ['x', 'y', 'w', 'h'].map((k) => Number(new RegExp(`data-${k}="([^"]*)"`).exec(m[0])?.[1]));
      const own = snapshot.nodes.find((n) => n.name === m[1] && n.kind !== 'frame' && n.kind !== 'shape');
      if (!own || /data-rotate/.test(m[0]) || [x, y, width, height].some((v) => v === undefined || !Number.isFinite(v))) continue;
      const c = center(own.box);
      // The body can be a little smaller than the box (a card with depth), and it is always in it.
      expect(contains({ x: x as number, y: y as number, width: width as number, height: height as number }, own.box, 12), `${m[1]} ${JSON.stringify(own.box)}`).toBe(true);
      expect(apart(c, { x: (x as number) + (width as number) / 2, y: (y as number) + (height as number) / 2 }), m[1]).toBeLessThan(Math.max(12, (width as number) / 2));
    }
  });

  it.each(TYPES)('%s: has each head at the end of its line and out of it', (type) => {
    for (const r of of(type).snapshot.routes) {
      for (const head of r.markers) {
        expect(head.isEstimated, r.id).toBeUndefined();
        const line = head.at === 'start' ? r.subpaths[0]?.points[0] : r.subpaths.at(-1)?.points.at(-1);
        expect(apart(head.tip, line as Point)).toBeLessThan(1e-6);
        expect(Math.hypot(head.way.x, head.way.y)).toBeCloseTo(1);
        // Its ink is around the end of the line, and it is as big as a person sees it.
        expect(Math.max(head.box.width, head.box.height)).toBeGreaterThan(3);
        expect(Math.max(head.box.width, head.box.height)).toBeLessThan(40);
        expect(Math.min(...head.region.flat().map((p) => apart(p, head.tip)))).toBeLessThan(12);
      }
    }
  });

  it.each(TYPES)('%s: has no text without ink, and none with a size of nothing', (type) => {
    for (const label of of(type).snapshot.labels) {
      for (const run of label.runs) {
        expect(run.text).toBe(run.text.trim());
        expect(run.size).toBeGreaterThan(4);
        expect(regionArea(run.ink), run.text).toBeGreaterThan(0);
        expect(run.color, run.text).toBeDefined();
      }
    }
  });

  it('joins each line to the pieces that it names', () => {
    for (const type of ['flow', 'architecture', 'er', 'class', 'state']) {
      const { nodes, routes } = of(type).snapshot;
      expect(routes.length, type).toBeGreaterThan(0);
      for (const r of routes) for (const name of [r.from, r.to]) expect(nodes.some((n) => n.name === name), `${type} ${r.id} ${name}`).toBe(true);
    }
  });

  it('puts the pieces in their frames, with their paths in the file', () => {
    const { nodes } = of('architecture').snapshot;
    const inside = nodes.filter((n) => n.parent !== undefined);
    expect(inside.length).toBeGreaterThan(3);
    for (const n of inside) expect(nodes.find((f) => f.id === n.parent)?.kind, n.id).toBe('frame');
    for (const n of nodes) expect(n.path, n.id).toBeDefined();
  });
});

describe('the bodies', () => {
  it('takes the body that is marked, with its border', () => {
    const { nodes } = read(node('a', [10, 20, 100, 60]));
    expect(nodes).toMatchObject([{ id: 'node:a', name: 'a', kind: 'node', box: { x: 10, y: 20, width: 100, height: 60 }, border: 2, opacity: 1 }]);
  });

  it('turns and moves it as the drawing does', () => {
    const [own] = read(`<g transform="translate(100 50) scale(2)">${node('a', [0, 0, 40, 20], '<g transform="rotate(90 20 10)"><rect data-body x="0" y="0" width="40" height="20" style="stroke:#000;stroke-width:1"/></g>', ' data-rotate="90"')}</g>`).nodes;
    expect(own?.box.x).toBeCloseTo(120);
    expect(own?.box.y).toBeCloseTo(30);
    expect(own?.box.width).toBeCloseTo(40);
    expect(own?.box.height).toBeCloseTo(80);
    expect(own?.border).toBeCloseTo(2);
  });

  it('keeps the corners of a diamond', () => {
    const [own] = read(node('a', [0, 0, 100, 60], '<path data-body d="M50 0L100 30L50 60L0 30Z"/>')).nodes;
    expect(regionArea(own?.body ?? [])).toBeCloseTo(3000);
  });

  it('says what is broken, and does not put it in the corner of the page', () => {
    const { nodes, broken } = read(node('a', [10, 20, -1, 60]) + node('b', [10, 100, 50, 50], '<rect data-body x="NaN" y="100" width="50" height="50"/>'));
    expect(broken).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'node:a', what: 'negative' }), expect.objectContaining({ id: 'node:b', what: 'number', attribute: 'x', value: 'NaN' })]));
    expect(nodes.map((n) => n.id)).toEqual(['node:b']);
  });

  it('does not take a text that says NaN as a mistake', () => {
    expect(read(`<text x="10" y="20">NaN</text>${node('a', [0, 0, 10, 10])}`).broken).toEqual([]);
  });

  it('asks for one root and a view with a size', () => {
    const one = svgOf('').svg;
    expect(snapshotOf({ svg: one + one, width: 10, height: 10, legend: '' }, {}).broken).toMatchObject([{ what: 'root', value: '2' }]);
    expect(snapshotOf(svgOf('', 'viewBox="0 0 0 300"'), {}).broken).toMatchObject([{ what: 'viewBox' }]);
    expect(snapshotOf(svgOf('', 'viewBox="-90 -10 400 300"'), {})).toMatchObject({ broken: [], canvas: { x: -90, y: -10 } });
  });
});

describe('the lines and their heads', () => {
  const HEAD = '<defs><marker id="m" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#000"/></marker><marker id="u" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="20" markerHeight="20" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10Z"/></marker></defs>';
  const line = (d: string, more: string): RouteItem => read(HEAD + edge(d, `stroke="#000" stroke-width="2" ${more}`)).routes[0] as RouteItem;

  it('puts the point of the head at the end, with the size of the line', () => {
    const [head] = line('M0 50H100', 'marker-end="url(#m)"').markers;
    expect(head).toMatchObject({ at: 'end', tip: { x: 100, y: 50 }, way: { x: 1, y: 0 }, half: 5 });
    expect(head?.box).toEqual({ x: 90, y: 45, width: 10, height: 10 });
    expect(regionArea(head?.region ?? [])).toBeCloseTo(50);
  });

  it('turns it with the line, and the one at the start looks out', () => {
    expect(line('M50 100V20', 'marker-end="url(#m)"').markers[0]?.box).toMatchObject({ x: 45, y: 20, width: 10, height: 10 });
    const [start] = line('M100 50H200', 'marker-start="url(#m)"').markers;
    expect(start).toMatchObject({ at: 'start', way: { x: -1, y: 0 } });
    expect(start?.box.x).toBeCloseTo(100);
    // One that does not turn at the start goes with the line: its body stays before the end.
    expect(line('M100 50H200', 'marker-start="url(#u)"').markers[0]?.box.x).toBeCloseTo(80);
  });

  it('gives its own size to a head in units of the drawing', () => {
    expect(line('M0 50H100', 'marker-end="url(#u)"').markers[0]?.box).toMatchObject({ x: 80, y: 40, width: 20, height: 20 });
  });

  it('guesses a head that is not defined, and says so', () => {
    expect(line('M0 50H100', 'marker-end="url(#none)"').markers[0]).toMatchObject({ isEstimated: true, tip: { x: 100, y: 50 } });
  });

  it('says that a line without length does not know where its head looks', () => {
    expect(read(HEAD + edge('M5 5L5 5', 'stroke="#000" marker-end="url(#m)"')).broken).toMatchObject([{ what: 'tangent' }]);
  });

  it('has the corners of the whole line and the paint with its round parts', () => {
    const own = read(edge('M0 0H42Q50 0 50 8V50')).routes[0] as RouteItem;
    expect(own).toMatchObject({ from: 'a', to: 'b', contract: 'ortho', width: 2, isDashed: false, path: ['edges', 0] });
    expect(own.corners[0]).toContainEqual({ x: 50, y: 0 });
    const painted = own.subpaths[0]?.points ?? [];
    expect(Math.min(...painted.slice(1).map((q, i) => pointSegment({ x: 50, y: 0 }, painted[i] as Point, q).distance))).toBeGreaterThan(1);
  });

  it('keeps the width of a line painted with a gradient', () => {
    expect(read(edge('M0 0H50', 'stroke="url(#g)" stroke-width="3"')).routes[0]?.width).toBe(3);
  });

  it('knows what each line promises, and which one a person placed', () => {
    const with_ = (extra: object): RouteItem => read(edge('M0 0H50'), { type: 'flow', edges: [{ from: 'a', to: 'b', ...extra }] }).routes[0] as RouteItem;
    expect([with_({}), with_({ route: 'curved' }), with_({ route: 'straight' })].map((r) => r.contract)).toEqual(['ortho', 'curved', 'straight']);
    expect([with_({}), with_({ via: [[1, 2]] })].map((r) => r.isManual)).toEqual([false, true]);
  });
});

describe('the texts', () => {
  it('puts the ink over the baseline, from the side of its anchor', () => {
    const { labels } = read('<text x="100" y="50" font-size="20" text-anchor="middle">Hola</text><text x="100" y="90" font-size="20" text-anchor="end">Hola</text>');
    const [mid, end] = labels.map((l) => l.runs[0]);
    expect(mid?.box.x).toBeLessThan(100);
    expect(((mid?.box.x ?? 0) * 2 + (mid?.box.width ?? 0)) / 2).toBeCloseTo(100, 0);
    expect(mid?.box.y).toBeGreaterThan(30);
    expect((mid?.box.y ?? 0) + (mid?.box.height ?? 0)).toBeLessThan(55);
    expect((end?.box.x ?? 0) + (end?.box.width ?? 0)).toBeLessThanOrEqual(100);
    expect(labels.map((l) => l.role)).toEqual(['loose', 'loose']);
  });

  it('puts the runs of one line one after the other, and the lines one under the other', () => {
    const runs = read('<text x="10" y="50" font-size="10">uno <tspan font-weight="700">dos</tspan><tspan x="10" dy="1.2em">tres</tspan></text>').labels[0]?.runs ?? [];
    expect(runs.map((r) => r.text)).toEqual(['uno', 'dos', 'tres']);
    expect(runs[1]?.start.x).toBeCloseTo(runs[0]?.end.x ?? 0);
    expect(runs[1]?.weight).toBe(700);
    expect(runs[2]?.start).toEqual({ x: 10, y: 62 });
  });

  it('knows the size that the screen shows', () => {
    const own = read('<g transform="scale(.5)"><text x="0" y="0" font-size="20">A</text></g>', {}, { width: 200 }).labels[0]?.runs[0];
    expect([own?.size, own?.shown, own?.thinnest]).toEqual([20, 5, 5]);
  });

  it('has the plate of a label under its letters', () => {
    const { labels } = read(`${edge('M0 50H300')}<g class="oak-elabel" data-index="0"><rect x="100" y="40" width="60" height="20" fill="#fff"/><text x="105" y="54" font-size="12" fill="#000">hola</text></g>`);
    expect(labels).toMatchObject([{ id: 'label:edge:0', role: 'edge', owner: 'edge:0' }]);
    expect(boxOfRegion(labels[0]?.mask ?? [])).toEqual({ x: 100, y: 40, width: 60, height: 20 });
  });

  it('keeps the id of a text when another piece gets one more', () => {
    const text = '<text x="5" y="20" font-size="10">x</text>';
    const ids = (first: string): string[] => read(node('a', [0, 0, 50, 50], first) + node('b', [100, 0, 50, 50], text)).labels.filter((l) => l.owner === 'node:b').map((l) => l.id);
    expect(ids(text)).toEqual(ids(text + text));
  });
});

describe('what holds other things', () => {
  it('cuts the paint with a clip, and leaves out what is all outside', () => {
    const { paints, labels } = read('<defs><clipPath id="c"><rect x="0" y="0" width="100" height="100"/></clipPath></defs><g clip-path="url(#c)"><rect x="50" y="50" width="100" height="20" fill="#f00"/><rect x="200" y="0" width="10" height="10" fill="#f00"/><text x="10" y="20">si</text><text x="300" y="20">no</text></g>');
    expect(paints.map((p) => [p.box, regionArea(p.region)])).toEqual([[{ x: 50, y: 50, width: 50, height: 20 }, 1000]]);
    expect(labels.map((l) => l.runs[0]?.text)).toEqual(['si']);
  });

  it('places a drawing inside another one by its own view', () => {
    const { paints } = read('<svg x="100" y="50" width="50" height="50" viewBox="0 0 10 20"><rect x="0" y="0" width="10" height="20" fill="#f00"/></svg>');
    // It fits by its height, and stays in the middle of its width.
    expect(paints[0]?.box).toEqual({ x: 112.5, y: 50, width: 25, height: 50 });
  });

  it('leaves out what is not seen and what only helps the pointer', () => {
    const { paints } = read('<rect width="10" height="10" style="display:none"/><rect width="10" height="10" visibility="hidden"/><g class="oak-hit"><rect width="10" height="10"/></g><g class="oak-cast"><rect width="10" height="10"/></g><rect width="10" height="10" fill="#f00"/>');
    expect(paints).toHaveLength(1);
  });

  it('counts the opacity of all that is around', () => {
    expect(read(`<g opacity=".5">${node('a', [0, 0, 10, 10], undefined, ' opacity=".5"')}</g>`).nodes[0]?.opacity).toBe(0.25);
  });

  it('paints later what comes later', () => {
    const { nodes } = read(node('a', [0, 0, 10, 10]) + node('b', [20, 0, 10, 10]));
    expect((nodes[1]?.z ?? 0) > (nodes[0]?.z ?? 0)).toBe(true);
  });

  it('gives the same snapshot twice', () => {
    const inside = node('a', [0, 0, 10, 10]) + edge('M0 0H50');
    expect(read(inside)).toEqual(read(inside));
  });

  it('is smaller in a narrow place, and only bigger when it is asked', () => {
    const scale = (options: Parameters<typeof snapshotOf>[2]): number => read('', {}, options).context.scale;
    expect([scale({}), scale({ width: 200 }), scale({ width: 800 }), scale({ width: 800, enlarge: true })]).toEqual([1, 0.5, 1, 2]);
  });
});
