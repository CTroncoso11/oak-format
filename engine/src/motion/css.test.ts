import { describe, expect, it } from 'vitest';
import { builtLine, cameraTransform, hoverFocusCss, nodeSelector, timelineCss } from './css.js';
import { CHAIN } from './fixtures/svg.js';
import { motionGraph } from './graph.js';
import { buildTimeline } from './timeline.js';
import type { MotionGraph, Timeline } from './types.js';

const graph = motionGraph(CHAIN);
const NO_MOTION = '@media (prefers-reduced-motion: no-preference){';
const EASE = 'animation-timing-function:cubic-bezier(.215,.61,.355,1)';

/** A round of steps that last `holds` and show these nodes. */
function round(preset: Timeline['preset'], holds: number[], nodes: string[][]): Timeline {
  let startMs = 0;
  const steps = holds.map((holdMs, i) => {
    const step = { nodes: nodes[i] ?? [], edges: [], startMs, holdMs };
    startMs += holdMs;
    return step;
  });
  return { preset, steps, totalMs: startMs, loop: true };
}

/** What `@keyframes name` has inside. */
const framesOf = (css: string, name: string): string | undefined => new RegExp(`@keyframes ${name}\\{(.*?\\})\\}`).exec(css)?.[1];

describe('timelineCss', () => {
  it('build: node pop and fade, edges draw on, all behind no-preference', () => {
    const css = timelineCss(buildTimeline(graph, undefined, 'build'), graph);
    expect(css.startsWith(NO_MOTION)).toBe(true);
    expect(css).toContain('@keyframes oakm-n2{0%{opacity:0;transform:scale(.92)}33.333%{opacity:0;transform:scale(.92);animation-timing-function:cubic-bezier(.215,.61,.355,1)}39.608%{opacity:1;transform:none}100%{opacity:1;transform:none}}');
    expect(css).toContain(`${nodeSelector('b')}{transform-box:fill-box;transform-origin:center;animation:oakm-n2 5100ms linear infinite both}`);
    expect(css).toContain('g.oak-edge[data-index="0"],g.oak-elabel[data-index="0"]{animation:oakm-e0 5100ms linear infinite both}');
    expect(css).toContain('g.oak-edge[data-index="0"]>path[pathLength]{stroke-dasharray:1;animation:oakm-d0 5100ms linear infinite both}');
    expect(css).toContain('@keyframes oakm-d1{0%{stroke-dashoffset:1}66.667%');
  });

  it('plays once when loop is false', () => {
    expect(timelineCss(buildTimeline(graph, { loop: false }, 'build'), graph)).toContain('5100ms linear 1 both');
  });

  it('walkthrough: spotlight runs, dim .25, camera glide on g.oak-cam', () => {
    const t = buildTimeline(graph, { steps: [{ ids: ['a'] }, { ids: ['a', 'b'] }, { ids: ['c'] }] }, 'walkthrough');
    const css = timelineCss(t, graph);
    expect(css).toContain('@keyframes oakm-n1{0%{opacity:1}66.667%{opacity:1;animation-timing-function:cubic-bezier(.215,.61,.355,1)}72.941%{opacity:0.25}100%{opacity:0.25}}');
    expect(css).toContain('@keyframes oakm-n0{0%{opacity:0.25}66.667%{opacity:0.25;animation-timing-function:cubic-bezier(.215,.61,.355,1)}72.941%{opacity:1}100%{opacity:1}}');
    expect(css).toContain('@keyframes oakm-cam{');
    expect(css).toContain('g.oak-cam{transform-box:view-box;transform-origin:0 0;animation:oakm-cam 5100ms linear infinite both}');
  });

  it('walkthrough keeps the nodes of no step at .25, and the lines at .55: thinner, they would not be seen', () => {
    const css = timelineCss(buildTimeline(graph, { steps: [{ ids: ['a'] }] }, 'walkthrough'), graph);
    expect(css).toContain(`${nodeSelector('c')}{opacity:0.25}`);
    expect(css).toContain('g.oak-edge[data-index="1"],g.oak-elabel[data-index="1"]{opacity:0.55}');
  });

  it('walkthrough: a line that waits its turn or had it is still seen', () => {
    const t = buildTimeline(graph, { steps: [{ ids: ['a'] }, { ids: ['a', 'b'] }, { ids: ['c'] }] }, 'walkthrough');
    const line = framesOf(timelineCss(t, graph), 'oakm-e0');
    expect(line).toMatch(/^0%\{opacity:0\.55\}/);
    expect(line).toMatch(/100%\{opacity:0\.55\}$/);
    expect(line).toContain('{opacity:1}');
  });

  it('pulse: quarter-period stagger per edge and no marches under reduced motion', () => {
    const t = buildTimeline(graph, undefined, 'pulse');
    const css = timelineCss(t, graph);
    expect(css).toContain(':is(g.oak-edge[data-index="1"])>.oak-march{animation-delay:-112.5ms}');
    expect(css).not.toContain('data-index="0"');
    expect(css).toContain('@media (prefers-reduced-motion: reduce){.oak-pulse .oak-edge>.oak-march{display:none}}');
  });

  it('build: what runs over a line comes in when the line is drawn, and its period starts then', () => {
    const [first, ...rest] = graph.edges;
    if (!first) throw new Error('the chain has no connection');
    const moved: MotionGraph = { ...graph, edges: [{ ...first, own: { motion: 'dashes', speed: 'normal' } }, ...rest] };
    const t = buildTimeline(graph, undefined, 'build');
    const css = timelineCss(t, moved, new Set([1]));
    const at = (t.steps.find(({ edges }) => edges.includes(0))?.startMs ?? 0) + 480;
    const place = (ms: number): number => Number(((ms / 5100) * 100).toFixed(3));
    expect(framesOf(css, 'oakm-v0')).toBe(`0%{opacity:0}${place(at)}%{opacity:0}${place(at + 320)}%{opacity:1}100%{opacity:1}`);
    expect(css).toContain('g.oak-edge[data-index="0"]>.oak-mv{animation:oakm-v0 5100ms linear infinite both}g.oak-edge[data-index="0"]>.oak-mv>path{animation-delay:-');
    expect(css).toContain('g.oak-cargo[data-index="1"]{animation:oakm-v1 5100ms linear infinite both}');
    expect(css).not.toContain('g.oak-cargo[data-index="0"]');
  });

  it('build: in a round shorter than the change, the end of the round has the last look', () => {
    expect(framesOf(timelineCss(round('build', [200], [['a']]), graph), 'oakm-n1')).toBe(`0%{opacity:0;transform:scale(.92);${EASE}}100%{opacity:1;transform:none}`);
  });

  it('walkthrough: a change ends when the next one starts, if a step is shorter than it', () => {
    const css = timelineCss(round('walkthrough', [1000, 100, 1000, 900], [['a'], ['b'], ['a'], ['c']]), graph);
    const [lit, dark] = ['opacity:1', 'opacity:0.25'];
    expect(framesOf(css, 'oakm-n1')).toBe(`0%{${lit}}33.333%{${lit};${EASE}}36.667%{${dark};${EASE}}47.333%{${lit}}70%{${lit};${EASE}}80.667%{${dark}}100%{${dark}}`);
  });

  it('is empty for an empty timeline', () => {
    expect(timelineCss({ preset: 'build', steps: [], totalMs: 0, loop: true }, graph)).toBe('');
  });
});

describe('helpers', () => {
  it('fits a box into the view with padding and a zoom cap', () => {
    expect(cameraTransform({ x: 0, y: 0, width: 720, height: 320 }, { x: 0, y: 0, width: 800, height: 400 })).toBe('translate(40px,40px) scale(1)');
    expect(cameraTransform({ x: 100, y: 100, width: 10, height: 10 }, { x: 0, y: 0, width: 800, height: 400 })).toBe('translate(190px,-10px) scale(2)');
    expect(cameraTransform({ x: 100, y: 100, width: 10, height: 10 }, { x: -10, y: 5, width: 800, height: 400 })).toBe('translate(180px,-5px) scale(2)');
    expect(cameraTransform(undefined, { x: 0, y: 0, width: 800, height: 400 })).toBe('translate(0px,0px) scale(1)');
    expect(cameraTransform({ x: 100, y: 100, width: 10, height: 10 }, { x: 0, y: 0, width: 0, height: 400 })).toBe('translate(0px,0px) scale(1)');
  });

  it('gives what `build` plays in a line, and nothing for another preset or a connection of no step', () => {
    const t = buildTimeline(graph, undefined, 'build');
    expect(builtLine(t, 1)).toEqual({ line: 'oakm-d1 5100ms linear infinite both', layer: 'oakm-v1 5100ms linear infinite both' });
    expect(builtLine(t, 9)).toEqual({});
    expect(builtLine({ ...t, preset: 'walkthrough' }, 1)).toEqual({});
  });

  it('escapes keys for CSS strings inside XML', () => {
    expect(nodeSelector('a"b<&')).toBe('g.oak-node:is([data-id="a\\"b\\3c \\26 "],[data-path="a\\"b\\3c \\26 "])');
  });
});

describe('hoverFocusCss', () => {
  it('dims everything but the node, its neighbours, its edges and labels, and marches its edges', () => {
    const css = hoverFocusCss(graph);
    const hovered = `svg:has(${nodeSelector('b')}:hover)`;
    expect(css).toContain(`${hovered} :is(g.oak-node:not(.oak-node .oak-node),g.oak-edge,g.oak-elabel):not([data-id="a"],[data-path="a"],[data-id="b"],[data-path="b"],[data-id="c"],[data-path="c"],[data-index="0"],[data-index="1"]){filter:opacity(0.3)}`);
    expect(css).toContain(`${hovered} :is(g.oak-edge[data-index="0"])>.oak-march{display:inline;animation:oak-march .45s linear infinite}`);
    expect(css).toContain(`${hovered} :is(g.oak-edge[data-index="1"])>.oak-march{display:inline;animation:oak-march-both 1.2s linear infinite alternate}`);
    expect(css.indexOf('oak-march{display')).toBeGreaterThan(css.indexOf(NO_MOTION));
  });

  it('skips edges without ends', () => {
    const css = hoverFocusCss({ nodes: [{ key: 'a', box: { x: 0, y: 0, width: 1, height: 1 } }], edges: [{ index: 0, both: false }], width: 1, height: 1 });
    expect(css).not.toContain('data-index');
    expect(css).not.toContain('oak-march');
  });
});
