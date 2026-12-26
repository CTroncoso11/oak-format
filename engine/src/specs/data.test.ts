import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { ACTIONS_MAX } from '../model/limits.js';
import type { JsonObject } from '../model/model.js';
import { checkDiagram } from '../read-diagram.js';

const flow = (more: JsonObject): JsonObject => ({ type: 'flow', format: 3, nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }], ...more });
const arch = (node: JsonObject): JsonObject => ({ type: 'architecture', format: 3, nodes: [{ id: 'a', title: 'A', ...node }], edges: [] });
const shape = (more: JsonObject): JsonObject => flow({ shapes: [{ id: 's', x: 0, y: 0, ...more }] });
const many = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));

function pathsOf(doc: JsonObject): string[] {
  try {
    checkDiagram(doc);
    return [];
  } catch (error) {
    if (error instanceof ZodError) return error.issues.map(({ path }) => path.join('.'));
    throw error;
  }
}
const show: JsonObject = { do: 'show', on: ['a'] };

describe('what a file with format 3 refuses, in its place', () => {
  it.each<[string, JsonObject, string[]]>([
    ['a dataset that is not one', flow({ datasets: { d: [] } }), ['datasets.d']],
    ['a cell that is an object', flow({ datasets: { d: { columns: [{ name: 'a', type: 'text' }], rows: [[{}]] } } }), ['datasets.d.rows.0.0']],
    ['too many datasets', flow({ datasets: Object.fromEntries(many(21, (i) => [`d${i}`, { columns: [{ name: 'a', type: 'text' }], rows: [] }])) }), ['datasets.d20']],
    ['a body that is too big', flow({ bodies: { b: { format: 'text', text: 'ñ'.repeat(33_000) } } }), ['bodies.b.text']],
    ['an unknown format of body', flow({ bodies: { b: { format: 'pdf', text: '' } } }), ['bodies.b.format']],
    ['too many fields in a packet', flow({ packets: { p: { fields: many(13, (i) => ({ name: `f${i}`, value: i })) } } }), ['packets.p.fields']],
    ['the same field twice', flow({ packets: { p: { fields: [{ name: 'a', value: 1 }, { name: 'a', value: 2 }] } } }), ['packets.p.fields.1.name']],
    ['a scenario twice', flow({ scenarios: [{ id: 'x', steps: [] }, { id: 'x', steps: [] }] }), ['scenarios.1.id']],
    ['too many scenarios', flow({ scenarios: many(21, (i) => ({ id: `s${i}`, steps: [] })) }), ['scenarios.20']],
    ['a wrong action in a scenario', flow({ scenarios: [{ id: 'x', steps: [{ actions: [{ do: 'count', on: 'a', from: 'x', to: 1 }] }] }] }), ['scenarios.0.steps.0.actions.0.from']],
    ['an empty step in a scenario', flow({ scenarios: [{ id: 'x', steps: [{}] }] }), ['scenarios.0.steps.0.ids']],
    ['too many actions in a tap', flow({ taps: [{ on: 'a', actions: many(ACTIONS_MAX + 1, () => show) }] }), [`taps.0.actions.${ACTIONS_MAX}`]],
    ['two taps on a piece', flow({ taps: [{ on: 'a', actions: [show] }, { on: 'a', actions: [show] }] }), ['taps.1.on']],
    ['a tap without actions', flow({ taps: [{ on: 'a', actions: [] }] }), ['taps.0.actions']],
    ['scenarios that are not a list', flow({ scenarios: { a: 1 } }), ['scenarios']],
    ['a trace without calls', flow({ traces: [{ title: 't', calls: [] }] }), ['traces.0.calls']],
    ['a heat without its column', flow({ heat: { metric: 'm', data: 'd' } }), ['heat.data', 'heat.on']],
    ['a latency that is not a number', flow({ edges: [{ from: 'a', to: 'b', latencyMs: '20' }] }), ['edges.0.latencyMs']],
    ['too many endpoints', arch({ endpoints: many(13, (i) => ({ id: `e${i}`, method: 'GET', path: '/' })) }), ['nodes.0.endpoints.12']],
    ['an endpoint twice', arch({ endpoints: many(2, () => ({ id: 'e', method: 'GET', path: '/' })) }), ['nodes.0.endpoints.1.id']],
    ['a method that does not exist', arch({ endpoints: [{ id: 'e', method: 'TRAER', path: '/' }] }), ['nodes.0.endpoints.0.method']],
    ['a kind of meter that does not exist', arch({ meter: 'cpu', meterAs: 'reloj' }), ['nodes.0.meterAs']],
    ['too many rows at once', arch({ rows: 21 }), ['nodes.0.rows']],
    ['a chart without data', shape({ kind: 'chart', chart: 'bar' }), ['shapes.0.data']],
    ['a chart without its kind', shape({ kind: 'chart', data: { from: 'd', by: 'x' } }), ['shapes.0.data.from', 'shapes.0.chart']],
    ['the data of a chart in a rectangle', shape({ kind: 'rect', chart: 'bar' }), ['shapes.0.chart']],
    ['two measures in a query', shape({ kind: 'chart', chart: 'bar', data: { from: 'd', by: 'x', sum: 'a', avg: 'b' } }), ['shapes.0.data.from', 'shapes.0.data']],
    ['a burst that is too big', flow({ motions: { m: { durationMs: 200, frames: [], burst: 41 } } }), ['motions.m.burst']],
    ['a camera with two places', flow({ animate: { steps: [{ actions: [{ do: 'camera', to: 'a', follow: 'p' }] }] } }), ['animate.steps.0.actions.0.follow']],
  ])('%s', (_, doc, paths) => {
    expect(pathsOf(doc)).toEqual(paths);
  });

  it('a file of before with the same keys is still right', () => {
    expect(pathsOf({ ...arch({ rows: 21, max: 'x' }), format: 2 })).toEqual([]);
  });
});
