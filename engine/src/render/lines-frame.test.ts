import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../model/model.js';
import { readDiagram } from '../read-diagram.js';
import { linePoints } from '../scene/line.js';
import { EDGE_TEXT, viewBoxOf } from '../svg.js';
import { measure } from '../text.js';
import { boxAround, grown, type Box } from './geometry.js';
import { renderDiagram } from './index.js';
import { withLinesFrame } from './lines-frame.js';

const LABEL = /<g class="oak-elabel" data-index="\d+" data-x="([-\d.]+)" data-y="([-\d.]+)" data-w="([\d.]+)" data-h="([\d.]+)"/g;

const flow = (edges: JsonObject[], more: JsonObject = {}): JsonObject => ({ type: 'flow', format: 2, nodes: [...new Set(edges.flatMap(({ from, to }) => [from, to]))].map((id) => ({ id: String(id) })), edges, ...more });
const drawn = async (doc: JsonObject): Promise<string> => (await renderDiagram(readDiagram(doc).spec)).svg;

/** The free pixels between a box and the border of the drawing. */
function roomIn(svg: string, { x, y, width, height }: Box): number {
  const frame = viewBoxOf(svg) ?? { x: 0, y: 0, width: 0, height: 0 };
  return Math.min(x - frame.x, y - frame.y, frame.x + frame.width - x - width, frame.y + frame.height - y - height);
}

const roomsOf = (svg: string): number[] =>
  [...svg.matchAll(LABEL)].map(([, ...box]) => {
    const [x = 0, y = 0, width = 0, height = 0] = box.map(Number);
    return roomIn(svg, { x, y, width, height });
  });

const THREE = (weight: number, long: string): JsonObject[] => [{ from: 'a', to: 'b', label: 'no' }, { from: 'b', to: 'c', label: 'cobra' }, { from: 'b', to: 'a', label: long }].map((e) => ({ ...e, route: 'straight', weight }));
const TWO: JsonObject[] = [{ from: 'a', to: 'b', label: 'guarda el pedido' }, { from: 'b', to: 'a', label: 'no' }, { from: 'b', to: 'a', label: 'responde' }];

describe('the frame of a drawing with connections', () => {
  it.each<[string, JsonObject]>([
    ['three straight lines of 10', flow(THREE(10, 'pide el pago'))],
    ['three straight lines of 7', flow(THREE(7, 'consulta el saldo'))],
    ['three curves of 14', flow(TWO.map((e) => ({ ...e, route: 'curved', weight: 14 })))],
    ['three curves of the usual width', flow(TWO.map((e) => ({ ...e, route: 'curved' })))],
    ['placed boxes', flow(THREE(10, 'pide el pago'), { positions: { a: { x: 0, y: 0 }, b: { x: 200, y: 0 }, c: { x: 400, y: 0 } } })],
  ])('holds the labels of %s', async (_name, doc) => {
    const rooms = roomsOf(await drawn(doc));
    expect(rooms).toHaveLength(3);
    for (const room of rooms) expect(room).toBeGreaterThanOrEqual(0);
  });

  const LINE: JsonObject = { from: 'a', to: 'b' };
  const FLAT: JsonObject = { positions: { a: { x: 0, y: 0 }, b: { x: 300, y: 0 } } };
  const wholeLines = (svg: string): Box[] => [...svg.matchAll(/<path class="oak-hit" d="([^"]+)"/g)].map(([, d = '']) => boxAround(linePoints(d)));

  it('holds a wide line without a label', async () => {
    const svg = await drawn(flow([{ ...LINE, weight: 20, via: [{ x: 150, y: -4 }] }], FLAT));
    for (const box of wholeLines(svg)) expect(roomIn(svg, grown(box, 10))).toBeGreaterThanOrEqual(0);
  });

  it.each([undefined, 2])('holds a line that goes round a box, in a file of format %s', async (format) => {
    const column = Object.fromEntries(['a', 'b', 'c', 'd'].map((id, i) => [id, { x: 0, y: i * 150 }]));
    const { format: _format, ...doc } = flow([{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'd', label: 'si' }, { from: 'a', to: 'c' }], { direction: 'down', positions: column });
    const svg = await drawn({ ...doc, ...(format === undefined ? {} : { format }) });
    const lines = wholeLines(svg);
    expect(lines).toHaveLength(4);
    for (const box of lines) expect(roomIn(svg, box)).toBeGreaterThanOrEqual(0);
  });

  it.each<[string, JsonObject]>([
    ['a connection', flow([{ ...LINE, weight: 10, headSize: 4, end: 'triangle' }])],
    ['a relation', { type: 'er', format: 2, entities: [{ id: 'a' }, { id: 'b' }], relations: [{ ...LINE, fromCard: 'one', toCard: 'zero-many', weight: 14, headSize: 2 }] }],
  ])('holds the big heads of %s', async (_name, doc) => {
    const svg = await drawn(doc);
    const high = Math.max(...[...svg.matchAll(/<marker [^>]*markerHeight="([\d.]+)"/g)].map(([, height]) => Number(height)));
    for (const box of wholeLines(svg)) expect(roomIn(svg, { ...box, y: box.y - high / 2, height: box.height + high })).toBeGreaterThanOrEqual(0);
  });

  it.each<[string, JsonObject, number]>([
    ['cardinality', { type: 'class', classes: [{ id: 'a' }, { id: 'b' }], relations: [{ ...LINE, kind: 'association', fromCard: 'uno o ninguno por pedido' }] }, 10.5],
    ['role', flow([{ ...LINE, fromRole: 'solicitante principal del pago' }], { direction: 'down' }), EDGE_TEXT.size],
  ])('holds a long %s, with a format and without it', async (_name, { format: _format, ...doc }, size) => {
    const roomOf = async (more: JsonObject): Promise<number> => {
      const svg = await drawn({ ...doc, ...more });
      const [, x, y, rest = '', content = ''] = /<g class="oak-e(?:end|card)"[^>]*><text x="([-\d.]+)" y="([-\d.]+)"([^>]*)>([^<]*)</.exec(svg) ?? [];
      const width = measure(content, { size });
      return roomIn(svg, { x: Number(x) - (rest.includes('"end"') ? width : 0), y: Number(y), width, height: 0 });
    };
    expect(await roomOf({})).toBeGreaterThanOrEqual(0);
    expect(await roomOf({ format: 2 })).toBeGreaterThanOrEqual(0);
  });

  it('is the same object when everything is in it already', async () => {
    const out = await renderDiagram(readDiagram(flow([{ from: 'a', to: 'b', label: 'no' }])).spec);
    expect(withLinesFrame(out)).toBe(out);
  });

  it('is the same in a file without a format', async () => {
    const { format: _format, ...old } = flow([{ from: 'a', to: 'b', label: 'consulta el saldo', route: 'curved' }], { direction: 'down' });
    const [now, before] = [await drawn({ ...old, format: 2 }), await drawn(old)];
    expect(viewBoxOf(before)).toEqual(viewBoxOf(now));
    expect(Math.min(...roomsOf(before))).toBeGreaterThanOrEqual(0);
  });
});
