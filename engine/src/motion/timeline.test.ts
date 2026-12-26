import { describe, expect, it } from 'vitest';
import { CHAIN } from './fixtures/svg.js';
import { motionGraph } from './graph.js';
import { buildTimeline } from './timeline.js';

const graph = motionGraph(CHAIN);

describe('buildTimeline', () => {
  it('times automatic steps at 1700 ms and loops by default', () => {
    const t = buildTimeline(graph, undefined, 'build');
    expect(t.steps.map((s) => [s.startMs, s.holdMs])).toEqual([[0, 1700], [1700, 1700], [3400, 1700]]);
    expect(t.totalMs).toBe(5100);
    expect(t.loop).toBe(true);
  });

  it('lets explicit steps win, infers edges from shown ends and keeps labels and holds', () => {
    const t = buildTimeline(graph, { loop: false, steps: [{ ids: ['a', 'b'], label: 'Entrada' }, { ids: ['c', 'zz'], holdMs: 900 }] }, 'walkthrough');
    expect(t.steps).toEqual([
      { nodes: ['a', 'b'], edges: [0], label: 'Entrada', startMs: 0, holdMs: 2600 },
      { nodes: ['c'], edges: [1], startMs: 2600, holdMs: 900 },
    ]);
    expect(t.loop).toBe(false);
  });

  it('matches listed edges in either direction', () => {
    const t = buildTimeline(graph, { steps: [{ ids: ['c'], edges: [{ from: 'c', to: 'b' }] }] }, 'walkthrough');
    expect(t.steps[0]?.edges).toEqual([1]);
  });

  it('gives a later step the edges that a listed step left out, in the order of the graph', () => {
    const t = buildTimeline(graph, { steps: [{ ids: ['a', 'b', 'c'], edges: [{ from: 'c', to: 'b' }] }, { ids: ['a'] }] }, 'walkthrough');
    expect(t.steps.map((s) => s.edges)).toEqual([[1], [0]]);
  });

  it('gives the spare ms of rounding to the last step, and no step under 1 ms', () => {
    expect(buildTimeline(graph, { durationMs: 1000 }, 'build').steps.map((s) => s.holdMs)).toEqual([333, 333, 334]);
    expect(buildTimeline(graph, { durationMs: 2 }, 'build').steps.map((s) => s.holdMs)).toEqual([1, 1, 1]);
  });

  it('shares durationMs by the written lengths, each part rounded on its own', () => {
    const spec = { durationMs: 1000, steps: [{ ids: ['a'], holdMs: 100 }, { ids: ['b'], holdMs: 500 }, { ids: ['c'], holdMs: 100 }] };
    const t = buildTimeline(graph, spec, 'walkthrough');
    expect(t.steps.map((s) => [s.startMs, s.holdMs])).toEqual([[0, 143], [143, 714], [857, 143]]);
    expect(t.totalMs).toBe(1000);
  });

  it('appends what no step named in build, so the end is complete', () => {
    const t = buildTimeline(graph, { steps: [{ ids: ['a'] }] }, 'build');
    expect(t.steps.map((s) => s.nodes)).toEqual([['a'], ['c', 'b']]);
    expect(t.steps[1]?.edges).toEqual([0, 1]);
  });

  it('scales the whole timeline to durationMs', () => {
    const t = buildTimeline(graph, { durationMs: 1000 }, 'build');
    expect(t.totalMs).toBe(1000);
    expect(t.steps.map((s) => s.startMs)).toEqual([0, 333, 666]);
  });

  it('plays pulse as one step of whole march periods with edges in sequence order', () => {
    const t = buildTimeline(graph, { durationMs: 1000 }, 'pulse');
    expect(t.totalMs).toBe(900);
    expect(t.steps).toEqual([{ nodes: ['c', 'a', 'b'], edges: [0, 1], startMs: 0, holdMs: 900 }]);
    expect(buildTimeline(graph, undefined, 'pulse').totalMs).toBe(1800);
  });

  it('is empty for an empty graph', () => {
    expect(buildTimeline({ nodes: [], edges: [], width: 0, height: 0 }, undefined, 'build')).toEqual({ preset: 'build', steps: [], totalMs: 0, loop: true });
  });
});
