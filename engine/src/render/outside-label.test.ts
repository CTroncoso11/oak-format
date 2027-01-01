import { describe, expect, it } from 'vitest';
import { catalogFor } from '../model/catalog.js';
import { FLOW_KINDS, type FlowKind } from '../model/kinds.js';
import { flowMetrics } from '../size/flow.js';
import { FlowSpecSchema, type FlowNode, type FlowSpec } from '../types.js';
import { renderFlow } from './flow.js';
import { outlineLines } from './geometry/outline.js';
import type { Point } from './geometry.js';
import { closestOnSegment } from './route-manual.js';
import { routeFromContext, type RouteStyle, type Side } from './route.js';
import { drawGeometry, recipeOf } from './shape-geometry.js';
import { touchesBody } from './turn.js';
import { turnOf, TurnsSchema } from './turned.js';
import { boxesOf, edgeOf, first, isOrthogonal, last, routeMeta } from './test-helpers.js';

const spec = (input: unknown): FlowSpec => FlowSpecSchema.parse(input);
/** The first and the last point of each drawn line. */
const ENDS = /<g class="oak-edge" data-index="(\d+)"[^>]*><path class="[^"]*"[^>]*? d="M(-?[\d.]+) (-?[\d.]+)[^"]*?L(-?[\d.]+) (-?[\d.]+)"/g;

interface Line {
  start: Point;
  end: Point;
}
const linesOf = (svg: string): Line[] =>
  [...svg.matchAll(ENDS)].map((m) => ({ start: { x: Number(m[2]), y: Number(m[3]) }, end: { x: Number(m[4]), y: Number(m[5]) } }));

const LABELLED: FlowKind[] = [
  ...new Set(catalogFor('flow').filter(({ geometry }) => recipeOf(geometry).fit.mode === 'caption').flatMap(({ match }) => FLOW_KINDS.filter((kind) => kind === match.kind))),
];

/** How far a point is from the drawn figure of a node, without its label. `fan`: the most lines that enter it or leave it. */
function gapTo(svg: string, node: FlowNode, p: Point, fan = 1): number {
  const box = boxesOf(svg, 'oak-node').get(node.id);
  if (!box) throw new Error(`${node.id} is not drawn`);
  const { fit, geom, params } = flowMetrics(node, true, fan);
  const { outline } = drawGeometry(geom, { ...fit.figure, x: box.x + fit.figure.x, y: box.y + fit.figure.y }, { params });
  return Math.min(...outlineLines(outline).flatMap((line) => line.slice(1).map((q, i) => closestOnSegment(line[i] ?? q, q, p).dist)));
}

/** An event or a gateway without a marker is drawn as a box. */
const MARKERS: Partial<Record<FlowKind, string>> = { 'bpmn-event': 'end-message', 'bpmn-gateway': 'exclusive' };
const labelled = (kind: FlowKind, label: string): Record<string, unknown> => ({ id: 'it', kind, label, ...(MARKERS[kind] ? { marker: MARKERS[kind] } : {}) });

const TOUCH = 0.75;
const task = { id: 'task', kind: 'action', label: 'Do it' };

async function toSide(kind: FlowKind, side: Side, route: RouteStyle): Promise<{ svg: string; node: FlowNode; end: Point; start: Point }> {
  const at = { left: { x: -300, y: 90 }, right: { x: 400, y: 90 }, top: { x: 60, y: -200 }, bottom: { x: 60, y: 300 } }[side];
  const parsed = spec({
    type: 'flow',
    nodes: [task, labelled(kind, 'Customer told')],
    edges: [{ from: 'task', to: 'it', enter: side, route }, { from: 'it', to: 'task', exit: side, route }],
    positions: { task: at, it: { x: 0, y: 0 } },
  });
  const { svg } = await renderFlow(parsed);
  const [there, back] = linesOf(svg);
  const node = parsed.nodes.find(({ id }) => id === 'it');
  if (!there || !back || !node) throw new Error('two lines were expected');
  return { svg, node, end: there.end, start: back.start };
}

describe('a figure with its label under it', () => {
  it('is known: events, gateways, data and the small marks', () => {
    expect(LABELLED).toEqual(expect.arrayContaining(['start', 'end', 'pin', 'accept-time', 'flow-final', 'bpmn-event', 'bpmn-gateway', 'bpmn-data-object', 'bpmn-data-store']));
  });

  describe.each(LABELLED)('%s', (kind) => {
    it.each(['ortho', 'curved', 'straight'] as const)('is touched at its left, right and top by a line that is %s', async (route) => {
      for (const side of (['left', 'right', 'top'] as const)) {
        const { svg, node, end, start } = await toSide(kind, side, route);
        expect(gapTo(svg, node, end), `to the ${side}`).toBeLessThan(TOUCH);
        expect(gapTo(svg, node, start), `from the ${side}`).toBeLessThan(TOUCH);
      }
    });

    it('is reached from below under its label, which no line crosses', async () => {
      const { svg, end, start } = await toSide(kind, 'bottom', 'ortho');
      const box = boxesOf(svg, 'oak-node').get('it');
      expect(end.y).toBe((box?.y ?? 0) + (box?.height ?? 0));
      expect(start.y).toBe(end.y);
    });

    it.each(['One', 'The customer is told about the whole refund of the order'])('is touched in a drawing without positions, with the label "%s"', async (label) => {
      const parsed = spec({
        type: 'flow',
        nodes: [task, labelled(kind, label), { ...task, id: 'other' }, { ...task, id: 'last' }],
        edges: [{ from: 'task', to: 'it' }, { from: 'other', to: 'it' }, { from: 'it', to: 'last', label: 'yes' }],
      });
      const { svg } = await renderFlow(parsed);
      const node = parsed.nodes.find(({ id }) => id === 'it') as FlowNode;
      const lines = linesOf(svg);
      expect(lines).toHaveLength(3);
      for (const p of [lines[0]?.end, lines[1]?.end, lines[2]?.start]) expect(gapTo(svg, node, p as Point, 2)).toBeLessThan(TOUCH);
    });
  });

  it('leaves a line straight when its box is only a little higher than the figure', async () => {
    const { svg } = await renderFlow(spec({ type: 'flow', nodes: [task, labelled('bpmn-event', 'Told')], edges: [{ from: 'task', to: 'it' }] }));
    const [line] = linesOf(svg);
    expect(line?.start.y).toBe(line?.end.y);
  });

  it('opens the lines of a long side in front of the figure, in their order', async () => {
    const parsed = spec({
      type: 'flow',
      nodes: [...['a', 'b', 'c', 'd'].map((id) => ({ ...task, id })), labelled('bpmn-event', 'The customer knows the end of the whole story')],
      edges: ['a', 'b', 'c', 'd'].map((from) => ({ from, to: 'it' })),
    });
    const { svg } = await renderFlow(parsed);
    const nodes = boxesOf(svg, 'oak-node');
    const ends = linesOf(svg).map(({ end }, i) => ({ y: end.y, from: nodes.get(['a', 'b', 'c', 'd'][i] ?? '')?.y ?? 0 }));
    const inOrder = [...ends].sort((one, other) => one.from - other.from).map(({ y }) => y);
    expect(inOrder).toEqual([...inOrder].sort((one, other) => one - other));
    expect(new Set(inOrder).size).toBe(4);
  });

  it('keeps a loop open, with both ends at the figure', async () => {
    const parsed = spec({ type: 'flow', nodes: [labelled('bpmn-gateway', 'Is the reason of the customer fair enough?'), task], edges: [{ from: 'it', to: 'it' }, { from: 'it', to: 'task' }] });
    const { svg } = await renderFlow(parsed);
    const [loop] = linesOf(svg);
    const node = parsed.nodes[0] as FlowNode;
    expect(loop && gapTo(svg, node, loop.start)).toBeLessThan(TOUCH);
    expect(loop && gapTo(svg, node, loop.end)).toBeLessThan(TOUCH);
    expect(Math.abs((loop?.start.x ?? 0) - (loop?.end.x ?? 0))).toBeGreaterThan(20);
  });

  it('is touched by the lines between lanes', async () => {
    const parsed = spec({
      type: 'flow',
      nodes: [labelled('bpmn-event', 'The customer asks for the whole refund'), { ...task, id: 'below' }, task],
      edges: [{ from: 'it', to: 'task' }, { from: 'it', to: 'below' }],
      lanes: [{ id: 'one', title: 'One', nodes: ['it', 'below'] }, { id: 'two', title: 'Two', nodes: ['task'] }],
    });
    const { svg } = await renderFlow(parsed);
    const box = boxesOf(svg, 'oak-node').get('it');
    for (const { start } of linesOf(svg)) expect(Math.min(gapTo(svg, parsed.nodes[0] as FlowNode, start), Math.abs(start.y - (box?.y ?? 0) - (box?.height ?? 0)))).toBeLessThan(TOUCH);
  });

  it('is aimed at its middle by the lines of a drawing with positions, which the editor lays the same way', async () => {
    const { svg } = await renderFlow(
      spec({ type: 'flow', nodes: [task, labelled('bpmn-event', 'Customer told')], edges: [{ from: 'task', to: 'it' }], positions: { task: { x: 0, y: 200 }, it: { x: 500, y: 0 } } }),
    );
    const route = routeMeta(svg);
    if (!route) throw new Error('the drawing has no route');
    const { points } = edgeOf(routeFromContext(route), 'e0');
    expect(isOrthogonal(points)).toBe(true);
    expect(last(points).y).toBe(20);
    expect(linesOf(svg)[0]).toEqual({ start: first(points), end: last(points) });
  });

  it('is a box for its lines when it is drawn with open lines, as a person, and stays so in the drawing', () => {
    const turn = turnOf({}, { width: 100, height: 100 }, { geom: 'actor', fit: { size: { w: 100, h: 100 }, figure: { x: 30, y: 0, width: 40, height: 80 }, textBox: { x: 10, y: 86, width: 80, height: 12 }, lines: [['Buyer']], truncated: false } });
    expect(turn?.figure).toEqual({ x: 0.3, y: 0, width: 0.4, height: 0.8 });
    expect(turn?.outline).toHaveLength(2);
    expect(TurnsSchema.parse({ buyer: turn })).toEqual({ buyer: turn });
    const box = { x: 0, y: 0, width: 100, height: 100 };
    if (!turn) throw new Error('the figure has no outline');
    expect(touchesBody({ x: 75, y: 40, width: 10, height: 10 }, box, turn)).toBe(false);
    expect(touchesBody({ x: 75, y: 85, width: 10, height: 10 }, box, turn)).toBe(true);
  });
});
