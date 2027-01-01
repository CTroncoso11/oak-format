import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../model/model.js';
import { readDiagram } from '../read-diagram.js';
import { linePoints } from '../scene/line.js';
import { EDGE_TEXT } from '../svg.js';
import { measure } from '../text.js';
import { routeDrawing } from './corner-loops.js';
import { boxAround, type Box, type Point } from './geometry.js';
import { renderDiagram } from './index.js';
import { headLength } from './line-ends.js';
import { labelBoxAt } from './route-manual.js';
import { boxesOf, edgeOf, overlaps, pathCrosses, routeMeta, svgFrame } from './test-helpers.js';

/* A wide line is counted from its edge, not from its middle: its label is as far from it as the one of a usual line. */

const LONG = 'una etiqueta larga que ocupa varias líneas';
const USUAL = 1.4;
const WIDTHS = [7, 14] as const;
/** A label is at whole units, so over a line it can be half of one nearer, and half of one farther under it. A line in the middle of a box can be at a quarter. */
const ROUNDING = 1.25;

const drawn = async (doc: JsonObject): Promise<string> => (await renderDiagram(readDiagram({ format: 2, ...doc }).spec, { editor: true })).svg;

const TEXT = /<text x="([-\d.]+)" y="([-\d.]+)"([^>]*)>([^<]*)</g;

/** What the letters of a label take, as `measure` counts them. */
function textBox(group: string, size: number = EDGE_TEXT.size): Box {
  const corners = [...group.matchAll(TEXT)].flatMap(([, x, y, rest = '', content = '']): Point[] => {
    const width = measure(content, { size });
    const left = Number(x) - (rest.includes('middle') ? width / 2 : 0);
    return [{ x: left, y: Number(y) - size * 0.75 }, { x: left + width, y: Number(y) + size * 0.2 }];
  });
  return boxAround(corners);
}

const outside = (v: number, from: number, length: number): number => Math.max(from - v, 0, v - from - length);

/** The free pixels between a line of this width and a box. */
function gapOf(points: readonly Point[], box: Box, width: number): number {
  const all = points.slice(1).flatMap((b, i) => {
    const a = points[i] ?? b;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    return Array.from({ length: steps + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps }));
  });
  return Math.min(...all.map((p) => Math.hypot(outside(p.x, box.x, box.width), outside(p.y, box.y, box.height)))) - width / 2;
}

const wholeLine = (svg: string, index: string): Point[] => linePoints(new RegExp(`<g class="oak-edge" data-index="${index}".*?<path class="oak-hit" d="([^"]+)"`, 's').exec(svg)?.[1] ?? '');

/** The index of each connection with a label, and what the letters of the label take. */
const labelsIn = (svg: string): [string, Box][] => [...svg.matchAll(/<g class="oak-elabel" data-index="(\d+)"[^>]*>(.*?)<\/g>/g)].map(([, index = '', group = '']) => [index, textBox(group)]);

const gapsIn = (svg: string, width: number): number[] => labelsIn(svg).map(([index, box]) => gapOf(wholeLine(svg, index), box, width));

/** How far the only loop of a drawing gets to the right of its box and over it. */
function reachOf(svg: string): [number, number] {
  const [line, box] = [boxAround(wholeLine(svg, '0')), boxesOf(svg, 'oak-node').get('a')];
  return [line.x + line.width - (box?.x ?? 0) - (box?.width ?? 0), (box?.y ?? 0) - line.y];
}

type Edge = { from: string; to: string } & JsonObject;
const EDGES: Edge[] = [
  { from: 'a', to: 'b', label: 'envía' },
  { from: 'a', to: 'c', label: LONG },
  { from: 'b', to: 'd', label: 'pide' },
  { from: 'd', to: 'a', label: 'vuelve' },
  { from: 'c', to: 'c', label: 'solo' },
];
const IDS = ['a', 'b', 'c', 'd'];
const DOCS: Record<string, (edges: JsonObject[]) => JsonObject> = {
  flow: (edges) => ({ type: 'flow', nodes: IDS.map((id) => ({ id })), edges }),
  architecture: (edges) => ({ type: 'architecture', nodes: IDS.map((id) => ({ id, title: id })), edges }),
  state: (edges) => ({ type: 'state', states: IDS.map((id) => ({ id })), transitions: edges }),
  er: (edges) => ({ type: 'er', entities: IDS.map((id) => ({ id, columns: [{ name: 'id', type: 'int' }] })), relations: edges.map((e) => ({ ...e, fromCard: 'one', toCard: 'many' })) }),
  class: (edges) => ({ type: 'class', classes: IDS.map((id) => ({ id })), relations: edges.map((e) => ({ ...e, kind: 'association' })) }),
};
const PLACES = { a: { x: 0, y: 0 }, b: { x: 320, y: 60 }, c: { x: 40, y: 260 }, d: { x: 440, y: 330 } };
const docWith = (type: string, look: JsonObject, more: JsonObject = {}): JsonObject => ({ ...DOCS[type]?.(EDGES.map((e) => ({ ...e, ...look }))), ...more });

describe.each(Object.keys(DOCS))('the labels of the connections of %s', (type) => {
  it.each(['right', 'down'])('keep off wide lines that go %s', async (direction) => {
    const usual = gapsIn(await drawn(docWith(type, {}, { direction })), USUAL);
    expect(usual).toHaveLength(EDGES.length);
    for (const weight of WIDTHS) {
      gapsIn(await drawn(docWith(type, { weight }, { direction })), weight).forEach((gap, i) => expect(gap).toBeGreaterThanOrEqual((usual[i] ?? 0) - ROUNDING));
    }
  });

  it.each(['ortho', 'straight', 'curved'])('keep off wide lines of the route %s between placed boxes', async (route) => {
    for (const weight of WIDTHS) {
      for (const gap of gapsIn(await drawn(docWith(type, { route, weight }, { positions: PLACES })), weight)) expect(gap).toBeGreaterThan(2.5);
    }
  });

  it.each(['straight', 'curved'])('stay beside the point where they are fixed on a wide line of the route %s', async (route) => {
    for (const weight of WIDTHS) {
      for (const gap of gapsIn(await drawn(docWith(type, { route, weight, labelAt: 0.3 }, { positions: PLACES })), weight)) {
        expect(gap).toBeGreaterThan(2.5);
        expect(gap).toBeLessThan(25);
      }
    }
  });

  it('are where the editor lays them again', async () => {
    const svg = await drawn(docWith(type, { weight: 14 }, { positions: PLACES }));
    const context = routeMeta(svg);
    const laid = context && routeDrawing(context, type, true);
    for (const [, index, x, y] of [...svg.matchAll(/<g class="oak-elabel" data-index="(\d+)" data-x="([-\d.]+)" data-y="([-\d.]+)"/g)]) {
      expect(laid && edgeOf(laid, `e${index ?? ''}`).label).toMatchObject({ x: Number(x), y: Number(y) });
    }
  });
});

describe('a width by name', () => {
  it.each(Object.keys(DOCS))('leaves the labels of %s where they were', async (type) => {
    const labels = async (look: JsonObject): Promise<string[]> => (await drawn(docWith(type, look))).match(/<g class="oak-elabel".*?<\/g>/g) ?? [];
    expect(await labels({ weight: 'thick' })).toEqual(await labels({}));
  });
});

describe('the labels between other wide lines', () => {
  const ENDS = [['a', 'b'], ['b', 'c'], ['a', 'c'], ['c', 'd'], ['d', 'a'], ['b', 'b'], ['b', 'a']] as const;
  const WORDS = ['ok', 'llama al servicio', 'una etiqueta bastante larga que ocupa dos líneas', 'si', 'vuelve a empezar', 'otra vez', 'no'];
  const CARDS = ['one', 'zero-one', 'many', 'zero-many'];
  const KINDS = ['association', 'inheritance', 'composition', 'dependency'];
  const docs = {
    er: (look: JsonObject): JsonObject => ({
      type: 'er',
      entities: IDS.map((id) => ({ id, columns: [{ name: 'id', type: 'int' }, { name: 'nombre', type: 'text' }] })),
      relations: ENDS.map(([from, to], i) => ({ from, to, label: WORDS[i] ?? '', fromCard: CARDS[i % 3] ?? 'one', toCard: CARDS[(i + 2) % 4] ?? 'one', ...look })),
    }),
    class: (look: JsonObject): JsonObject => ({
      type: 'class',
      classes: IDS.map((id) => ({ id, attributes: ['x: int'] })),
      relations: ENDS.map(([from, to], i) => ({ from, to, label: WORDS[i] ?? '', kind: KINDS[i % 4] ?? 'association', ...look })),
    }),
  };

  it.each([
    ['er', 'right', 'ortho'],
    ['er', 'right', 'curved'],
    ['er', 'down', 'ortho'],
    ['class', 'down', 'curved'],
    ['class', 'down', 'ortho'],
  ] as const)('of %s that go %s, %s, keep off them and off their loops', async (type, direction, route) => {
    const svg = await drawn({ ...docs[type]({ weight: 14, route }), direction });
    for (const [index, box] of labelsIn(svg)) {
      ENDS.forEach((_ends, i) => {
        if (String(i) !== index) expect(gapOf(wholeLine(svg, String(i)), box, 14), `label ${index}, line ${i}`).toBeGreaterThan(0);
      });
    }
  });
});

describe('the loop of a relation', () => {
  const drawLoop = (type: 'er' | 'class', look: JsonObject): Promise<string> => {
    const doc: JsonObject = type === 'er' ? { type, entities: [{ id: 'a' }], relations: [{ from: 'a', to: 'a', fromCard: 'zero-many', toCard: 'many', ...look }] } : { type, classes: [{ id: 'a' }], relations: [{ from: 'a', to: 'a', kind: 'inheritance', ...look }] };
    return drawn(doc);
  };
  const loopOf = async (type: 'er' | 'class', look: JsonObject): Promise<Point[]> => wholeLine(await drawLoop(type, look), '0');
  const sizeOf = (points: Point[]): number => boxAround(points).height;

  it.each(['er', 'class'] as const)('of %s has room for the marks of a wide line, and stays as it was for the others', async (type) => {
    const [usual, named, wide] = [await loopOf(type, {}), await loopOf(type, { weight: 'thick' }), await loopOf(type, { weight: 14 })];
    expect(named).toEqual(usual);
    const mark = type === 'er' ? 'cf-zero-many' : 'triangle';
    expect(sizeOf(wide)).toBeGreaterThan(sizeOf(usual));
    expect(sizeOf(wide)).toBeGreaterThan(headLength(mark, 14, 14, 1));
  });

  it.each([
    ['er', 'cf-zero-many'],
    ['class', 'triangle'],
  ] as const)('of %s has room for big marks on a line of the usual width', async (type, mark) => {
    expect(await loopOf(type, { headSize: 1 })).toEqual(await loopOf(type, {}));
    for (const headSize of [1.5, 3]) {
      for (const leg of reachOf(await drawLoop(type, { headSize }))) expect(leg).toBeGreaterThan(headLength(mark, undefined, USUAL, headSize));
    }
  });
});

describe('the loops of relations', () => {
  const PAIRS = [['c', 'b'], ['c', 'c'], ['a', 'c'], ['b', 'a']] as const;
  const related = (type: string, ends: readonly (readonly [string, string])[], looks: readonly JsonObject[], more: JsonObject = {}): JsonObject => {
    const relations = ends.map(([from, to], i) => ({ from, to, ...(type === 'er' ? { fromCard: 'one', toCard: 'zero-many' } : { kind: from === to ? 'composition' : 'association' }), ...looks[i] }));
    const ids = [...new Set(ends.flat())];
    return type === 'er' ? { type, entities: ids.map((id) => ({ id, columns: [{ name: 'id', type: 'int' }] })), relations, ...more } : { type, classes: ids.map((id) => ({ id, attributes: ['x: int'] })), relations, ...more };
  };
  const apart = (boxes: readonly Box[]): boolean => boxes.every((a, i) => boxes.slice(i + 1).every((b) => !overlaps(a, b)));

  it.each([
    ['er', 5, 'ortho'],
    ['er', 3, 'straight'],
    ['class', 8, 'ortho'],
    ['class', 5, 'curved'],
  ] as const)('of %s have their label off the ones of the others: width %d, route %s', async (type, weight, route) => {
    for (const text of ['ok', 'pide el pago', 'consulta el saldo del cliente']) {
      const looks = PAIRS.map(([from, to]) => ({ label: from === to ? 'una etiqueta bastante larga que ocupa dos líneas o más' : text, weight, route }));
      const labels = labelsIn(await drawn(related(type, PAIRS, looks, { direction: 'down' })));
      expect(labels).toHaveLength(PAIRS.length);
      expect(apart(labels.map(([, box]) => box)), text).toBe(true);
    }
  });

  it.each([
    ['class', [{ kind: 'aggregation', label: 'padre' }, { kind: 'association', label: 'siguiente' }]],
    ['er', [{ toCard: 'one', label: 'padre' }, { toCard: 'zero-many', label: 'siguiente' }]],
  ] as const)('of one box of %s go one around the other, with both labels free', async (type, kinds) => {
    const looks: JsonObject[] = [{ weight: 8 }, { weight: 5 }, { weight: 3 }, { headSize: 3 }, {}];
    for (const look of looks) {
      const svg = await drawn(related(type, [['n', 'n'], ['n', 'n']], kinds.map((kind) => ({ ...kind, ...look }))));
      const [inner, outer] = ['0', '1'].map((index) => boxAround(wholeLine(svg, index)));
      expect(outer?.y).toBeLessThan(inner?.y ?? 0);
      expect((outer?.x ?? 0) + (outer?.width ?? 0)).toBeGreaterThan((inner?.x ?? 0) + (inner?.width ?? 0));
      expect(wholeLine(svg, '1')[0]?.x).toBeLessThan(wholeLine(svg, '0')[0]?.x ?? 0);
      const width = typeof look.weight === 'number' ? look.weight : USUAL;
      for (const [, label] of labelsIn(svg)) for (const index of ['0', '1']) expect(gapOf(wholeLine(svg, index), label, width), `${JSON.stringify(look)} ${index}`).toBeGreaterThan(0);
    }
  });

  it.each(['er', 'class'])('of %s do not reach the box beside them or over them', async (type) => {
    for (const direction of ['right', 'down']) {
      const look = { weight: 14, headSize: 2 };
      const svg = await drawn(related(type, [['a', 'b'], ['a', 'c'], ['b', 'b'], ['c', 'c'], ['b', 'b'], ['c', 'c']], [{}, {}, look, look, look, look], { direction }));
      for (const [index, own] of [['2', 'b'], ['3', 'c'], ['4', 'b'], ['5', 'c']] as const) {
        for (const [id, box] of boxesOf(svg, 'oak-node')) if (id !== own) expect(pathCrosses(wholeLine(svg, index), box), `${direction} ${index} ${id}`).toBe(false);
      }
    }
  });

  it('of classes in the same namespace do not reach the other one', async () => {
    const looks: JsonObject[] = [{ weight: 3 }, { headSize: 1.5 }, { weight: 8 }];
    for (const look of looks) {
      for (const direction of ['right', 'down']) {
        const svg = await drawn(related('class', [['c', 'b'], ['b', 'b'], ['c', 'c']], [{}, look, look], { direction, namespaces: [{ id: 'n', title: 'P', classes: ['b', 'c'] }] }));
        const boxes = boxesOf(svg, 'oak-node');
        for (const [index, other] of [['1', 'c'], ['2', 'b']] as const) {
          const box = boxes.get(other);
          expect(box && pathCrosses(wholeLine(svg, index), box), `${JSON.stringify(look)} ${direction} ${other}`).toBe(false);
        }
      }
    }
  });

  it('leave a label where it is fixed', async () => {
    const at = async (labelAt?: number): Promise<Box | undefined> => labelsIn(await drawn(related('er', [['n', 'n']], [{ label: 'padre', weight: 5, ...(labelAt === undefined ? {} : { labelAt }) }])))[0]?.[1];
    const [free, start, end] = [await at(), await at(0.1), await at(0.9)];
    expect(start?.x).toBeLessThan(free?.x ?? 0);
    expect(end?.y).toBeGreaterThan(free?.y ?? 0);
  });
});

describe('the loop of a connection', () => {
  const alone = (edge: JsonObject, more: JsonObject = {}): Promise<string> => drawn({ type: 'flow', nodes: [{ id: 'a' }], edges: [{ from: 'a', to: 'a', label: 'solo', ...edge }], ...more });
  const heightOf = async (edge: JsonObject): Promise<number> => svgFrame(await alone(edge)).height;

  it('leaves a big head under the label', async () => {
    const [usual, wide, bigger] = [await heightOf({}), await heightOf({ weight: 14 }), await heightOf({ weight: 14, headSize: 2 })];
    expect(wide).toBeGreaterThan(usual + 25);
    expect(bigger).toBeGreaterThan(wide + 25);
    expect(await heightOf({ headSize: 2 })).toBeGreaterThan(usual);
    expect(await heightOf({ headSize: 1 })).toBe(usual);
  });

  it.each(['flow', 'architecture', 'state'])('of %s knows the size of its head when its box is fixed', async (type) => {
    const legs = async (look: JsonObject): Promise<[number, number]> => reachOf(await drawn({ ...DOCS[type]?.([{ from: 'a', to: 'a', ...look }]), positions: PLACES }));
    expect(await legs({})).toEqual([28, 22]);
    for (const [weight, headSize] of [[10, 2], [undefined, 4]] as const) {
      const head = headLength('kind-solid', weight, weight ?? USUAL, headSize);
      for (const leg of await legs({ headSize, ...(weight === undefined ? {} : { weight }) })) expect(leg).toBeGreaterThan(head);
    }
  });

  it.each(['flow', 'architecture', 'state'])('of %s goes around a label with a place of its own, the same with fixed boxes and without', async (type) => {
    const looks: JsonObject[] = [{ weight: 3 }, { headSize: 2 }];
    for (const look of looks) {
      const placeIn = async (more: JsonObject): Promise<{ gap: number; from: Point }> => {
        const svg = await drawn({ ...DOCS[type]?.([{ from: 'a', to: 'a', label: 'consulta el saldo', labelAt: 0.2, ...look }]), ...more });
        const [[, label] = []] = labelsIn(svg);
        const box = boxesOf(svg, 'oak-node').get('a');
        if (!label || !box) throw new Error('no label');
        return { gap: gapOf(wholeLine(svg, '0'), label, typeof look.weight === 'number' ? look.weight : USUAL), from: { x: label.x - box.x, y: label.y - box.y } };
      };
      const [free, fixed] = [await placeIn({}), await placeIn({ positions: PLACES })];
      expect(free.gap, JSON.stringify(look)).toBeGreaterThan(0);
      expect(free.from).toEqual(fixed.from);
    }
  });

  it.each(['straight', 'curved'])('of the route %s has its own place beside another one', async (route) => {
    const svg = await drawn({ type: 'flow', nodes: [{ id: 'a' }], edges: ['uno', 'otra vez'].map((label) => ({ from: 'a', to: 'a', label, weight: 5, route })) });
    expect(wholeLine(svg, '0')).not.toEqual(wholeLine(svg, '1'));
  });
});

describe('the label of a free arrow', () => {
  const boxes: JsonObject[] = [{ id: 'p', kind: 'rect', x: 400, y: 0, width: 80, height: 50 }, { id: 'q', kind: 'rect', x: 640, y: 300, width: 80, height: 50 }];
  const arrows: Record<string, JsonObject> = {
    flat: { x2: 200, y2: 0 },
    upright: { x2: 0, y2: 160 },
    slanted: { x2: 150, y2: 140 },
    ortho: { x2: 180, y2: 120, route: 'ortho' },
    curved: { x2: 180, y2: 80, route: 'curved' },
    tied: { x2: 9, y2: 9, from: 'p', to: 'q' },
    'tied by corners': { x2: 9, y2: 9, from: 'p', to: 'q', route: 'ortho' },
    'tied by a curve': { x2: 9, y2: 9, from: 'p', to: 'q', route: 'curved' },
  };
  const gap = async (arrow: JsonObject, weight?: number): Promise<number> => {
    const svg = await drawn({ type: 'flow', nodes: [], edges: [], shapes: [...boxes, { id: 'f', kind: 'arrow', x: 0, y: 0, text: 'una nota', ...arrow, ...(weight === undefined ? {} : { weight }) }] });
    const [, d = '', label = ''] = /<path class="sh-body" d="([^"]+)" fill="none".*?<g class="oak-arrow-label"[^>]*>(.*?)<\/g>/s.exec(svg) ?? [];
    return gapOf(linePoints(d), textBox(label, 11.5), weight ?? 1.5);
  };

  it.each(Object.entries(arrows))('keeps off a wide one that is %s', async (_name, arrow) => {
    const least = Math.min(await gap(arrow), 3);
    for (const weight of WIDTHS) {
      expect(await gap(arrow, weight)).toBeGreaterThanOrEqual(least - 0.5);
      expect(await gap(arrow, weight)).toBeLessThan(40);
    }
  });
});

describe('labelBoxAt', () => {
  const size = { width: 60, height: 20 };
  const line: Point[] = [{ x: 0, y: 0 }, { x: 200, y: 100 }];
  const bend: Point[] = Array.from({ length: 21 }, (_, i) => ({ x: i * 5, y: 50 - 50 * Math.cos((Math.PI * i) / 20) }));

  it('puts it over a slanted line, or beside it where that is nearer', () => {
    expect(labelBoxAt(line, 0.5, size)).toMatchObject({ x: 70, y: 26 });
    expect(gapOf(line, labelBoxAt(line, 0.5, size, 'straight'), 0)).toBeGreaterThan(3);
    expect(labelBoxAt(line, 0.5, { width: 150, height: 20 }, 'straight')).toMatchObject({ x: 124, y: 40 });
  });

  it('keeps off all of a curve', () => {
    for (const share of [0, 0.1, 0.3, 0.5, 0.8, 1]) expect(gapOf(bend, labelBoxAt(bend, share, size, 'curved'), 0)).toBeGreaterThan(1.5);
  });

  it('is the same on a flat and on an upright line', () => {
    for (const points of [[{ x: 0, y: 0 }, { x: 200, y: 0 }], [{ x: 0, y: 0 }, { x: 0, y: 200 }]]) expect(labelBoxAt(points, 0.4, size, 'straight')).toEqual(labelBoxAt(points, 0.4, size));
  });
});
