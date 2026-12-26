import { describe, expect, it } from 'vitest';
import { bodyGap, boxesOf, first, last, onBorder, routeMeta, svgFrame } from './test-helpers.js';
import { parseDiagram, renderDiagram } from './index.js';
import { linePoints } from '../scene/line.js';
import type { Box, Point } from './geometry.js';

interface Drawn {
  svg: string;
  lines: Point[][];
  api: Box;
  row: (id: string) => Box;
}

const API = { id: 'api', title: 'API', endpoints: [{ id: 'a', method: 'GET', path: '/a' }, { id: 'b', method: 'POST', path: '/b', status: 201, note: '"<b>"' }] };
const boxIn = (svg: string, id: string): Box => {
  const found = new RegExp(`data-id="${id.replace('.', '\\.')}" data-x="([^"]+)" data-y="([^"]+)" data-w="([^"]+)" data-h="([^"]+)"`).exec(svg);
  if (!found) throw new Error(`no ${id}`);
  const [x = 0, y = 0, width = 0, height = 0] = found.slice(1).map(Number);
  return { x, y, width, height };
};

async function draw(edges: object[], look: object = {}, more: object = {}): Promise<Drawn> {
  const { svg } = await renderDiagram(parseDiagram({ type: 'architecture', format: 3, nodes: [{ id: 'c', title: 'Cliente' }, { ...API, ...look }, { id: 'z', title: 'Base' }], edges, ...more }), { editor: true });
  const lines = [...svg.matchAll(/<path class="oak-hit" d="([^"]*)"/g)].map((found) => linePoints(found[1] ?? ''));
  return { svg, lines, api: boxIn(svg, 'api'), row: (id) => boxIn(svg, id) };
}
const inRow = ({ y }: Point, row: Box): boolean => y >= row.y - 1 && y <= row.y + row.height + 1;
const line = (drawn: Drawn, at = 0): Point[] => drawn.lines[at] ?? [];

describe('a connection to an endpoint row', () => {
  it.each(['right', 'down'])('touches the side of the box at the height of the row: %s', async (direction) => {
    const drawn = await draw([{ from: 'c', to: 'api.a' }, { from: 'c', to: 'api.b', label: 'crea' }, { from: 'api.b', to: 'z' }], {}, { direction });
    for (const [at, id] of ['api.a', 'api.b'].entries()) {
      expect(inRow(last(line(drawn, at)), drawn.row(id))).toBe(true);
      expect(onBorder(last(line(drawn, at)), drawn.api)).toBe(true);
    }
    expect(inRow(first(line(drawn, 2)), drawn.row('api.b'))).toBe(true);
    const { viewBox: [x, y, w, h] } = svgFrame(drawn.svg);
    for (const p of drawn.lines.flat()) expect(p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h).toBe(true);
  });

  it('says the box and the row', async () => {
    const { svg } = await draw([{ from: 'c', to: 'api.a' }]);
    expect(svg).toContain('data-from="c" data-to="api" data-to-row="api.a"');
    expect(routeMeta(svg)?.edges[0]).toMatchObject({ from: 'c', to: 'api' });
    expect([...boxesOf(svg, 'oak-node').keys()]).toEqual(['c', 'api', 'z']);
    expect(svg).toContain('<title>&quot;&lt;b&gt;&quot;</title>');
  });

  it.each([{ rotate: 30 }, { rotate: 90 }, { radius: 60 }, { box3d: true }, { kind: 'person' }, { kind: 'database', rotate: 200 }])('ends on the body of a box with %o', async (look) => {
    const drawn = await draw([{ from: 'c', to: 'api.a' }, { from: 'api.b', to: 'z' }], look);
    const turn = routeMeta(drawn.svg)?.turns?.api;
    for (const p of [last(line(drawn, 0)), first(line(drawn, 1))]) expect(bodyGap(p, drawn.api, turn)).toBeLessThanOrEqual(3);
  });

  it('keeps the side and the points that the file asks', async () => {
    const drawn = await draw([{ from: 'c', to: 'api.a', enter: 'right' }, { from: 'c', to: 'api.b', enter: 'top' }, { from: 'c', to: 'api.b', via: [{ x: 900, y: 0 }] }]);
    expect(last(line(drawn, 0)).x).toBe(drawn.api.x + drawn.api.width);
    expect(inRow(last(line(drawn, 1)), drawn.row('api.b'))).toBe(true);
    expect(last(line(drawn, 2)).x).toBe(drawn.api.x + drawn.api.width);
  });

  it('works inside the box, and with fixed positions', async () => {
    const drawn = await draw([{ from: 'api.a', to: 'api.b' }, { from: 'api.a', to: 'api.a' }, { from: 'api', to: 'api.b' }, { from: 'c', to: 'api.b' }], {}, { positions: { c: { x: 600, y: 0 }, api: { x: 0, y: -300 }, z: { x: 0, y: 300 } } });
    expect(inRow(first(line(drawn, 0)), drawn.row('api.a'))).toBe(true);
    expect(inRow(last(line(drawn, 0)), drawn.row('api.b'))).toBe(true);
    expect(last(line(drawn, 3)).x).toBe(drawn.api.x + drawn.api.width);
    expect(drawn.lines.every((points) => points.length > 1)).toBe(true);
  });

  it('gives near lines a lane each', async () => {
    const drawn = await draw([{ from: 'c', to: 'api.a' }, { from: 'c', to: 'api.b' }], { lines: ['uno', 'dos', 'tres', 'cuatro', 'cinco'] });
    const lanes = drawn.lines.filter((points) => points.length === 4).map((points) => points[1]?.x);
    expect(new Set(lanes).size).toBe(lanes.length);
  });

  it('ends at the box when its row is not there', async () => {
    const drawn = await draw([{ from: 'c', to: 'api.nada' }]);
    expect(onBorder(last(line(drawn)), drawn.api)).toBe(true);
    expect(drawn.svg).not.toContain('data-to-row');
  });
});
