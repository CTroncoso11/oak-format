import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';
import { applyMotion, motionTimeline, playedMotion, timelineDurationMs } from './apply.js';
import { CHAIN, fixtureSvg } from './fixtures/svg.js';
import { motionGraph } from './graph.js';
import { motionOptionsOf } from './options.js';
import { MOTION_PRESETS } from './types.js';

const marches = (svg: string): number => (svg.match(/class="oak-march"/g) ?? []).length;

describe('applyMotion', () => {
  it('returns the input unchanged when nothing is asked', () => {
    expect(applyMotion(CHAIN, {})).toBe(CHAIN);
    expect(applyMotion(CHAIN, { hover: false })).toBe(CHAIN);
  });

  it('hover only: march as the last child of every edge plus hover CSS, drawing untouched', () => {
    const out = applyMotion(CHAIN, { hover: true });
    expect(out).toContain('<path class="oak-hit" d="M0 0L50 0"/><path class="oak-march" d="M0 0L50 0"/></g>');
    expect(marches(out)).toBe(2);
    expect(out).not.toContain('pathLength');
    expect(out).not.toContain('oak-cam');
    expect(out).toMatch(/<style>svg:has\([^<]*<\/style><\/svg>$/);
    expect(motionGraph(out)).toEqual(motionGraph(CHAIN));
  });

  it('is idempotent on marches', () => {
    expect(marches(applyMotion(applyMotion(CHAIN, { hover: true }), { hover: true }))).toBe(2);
  });

  it('build: pathLength on solid visible paths only, hover on by default', () => {
    const svg = fixtureSvg([{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 200, y: 0 }], [{ from: 'a', to: 'b' }, { from: 'b', to: 'a', kind: 'ret', cls: 'e-ret' }]);
    const out = applyMotion(svg, { preset: 'build' });
    expect(out).toContain('<path pathLength="1" class="e-flow" d="M0 0L50 0"/>');
    expect(out).toContain('<path class="e-ret" d="M10 0L60 0"/>');
    expect(out).toContain('@keyframes oakm-n0');
    expect(out).toContain('svg:has(');
  });

  it('takes the preset from the spec and honours hover: false', () => {
    const out = applyMotion(CHAIN, { spec: { preset: 'build' }, hover: false });
    expect(out).toContain('@keyframes oakm-d0');
    expect(out).not.toContain('svg:has(');
  });

  it('walkthrough wraps the drawing but not style, defs, metadata or the backdrop', () => {
    const svg = CHAIN.replace(/(<svg[^>]*>)/, '$1<style>.x{}</style><defs><symbol id="i"/></defs><rect class="oak-bg" x="0" y="0" width="800" height="400"/>');
    const out = applyMotion(svg, { preset: 'walkthrough' });
    expect(out).toContain('<rect class="oak-bg" x="0" y="0" width="800" height="400"/><g class="oak-cam"><g class="oak-edge"');
    expect(out).toMatch(/<\/g><\/g><style>[^<]*oakm-cam[^<]*<\/style><\/svg>$/);
  });

  it('walkthrough leaves whole an icon that has its own defs', () => {
    const defs = '<defs><symbol id="i"><defs><linearGradient id="g"/></defs><g><path d="M0 0"/></g></symbol></defs>';
    const out = applyMotion(CHAIN.replace(/(<svg[^>]*>)/, `$1<defs/>${defs}`), { preset: 'walkthrough' });
    expect(out).toContain(`<defs/>${defs}<g class="oak-cam"><g class="oak-edge"`);
  });

  it('leaves whole every icon of AWS in each preset', async () => {
    const icons: unknown = JSON.parse(readFileSync(new URL('../../assets/vendor-icons.json', import.meta.url), 'utf8'));
    const names = Object.keys(icons ?? {}).filter((name) => name.startsWith('aws-')).map((name) => name.replace('-', '.'));
    const { svg } = await renderDiagram(readDiagram({ type: 'architecture', nodes: names.map((tech, i) => ({ id: `n${i}`, tech })), edges: [{ from: 'n0', to: 'n1' }] }).spec);
    const symbols = svg.match(/<symbol\b[^]*?<\/symbol>/g) ?? [];
    expect(symbols.filter((symbol) => symbol.includes('<defs>')).length).toBeGreaterThan(30);
    for (const preset of MOTION_PRESETS) {
      const out = applyMotion(svg, { preset });
      expect(symbols.filter((symbol) => !out.includes(symbol)), preset).toEqual([]);
    }
  });

  it('walkthrough leaves the background still, with groups inside groups', () => {
    const back = '<g class="oak-page-back" aria-hidden="true"><defs><pattern id="p"><g><g><path d="M0 0"/></g></g></pattern></defs><g><g><rect/></g></g></g>';
    const out = applyMotion(CHAIN.replace(/(<svg[^>]*>)/, `$1${back}`), { preset: 'walkthrough' });
    expect(out).toContain(`${back}<g class="oak-cam">`);
  });

  it('puts what moves over a connection as its last child, also when its line is in a group, as in a sankey', async () => {
    const { svg } = await renderDiagram(readDiagram({ type: 'sankey', links: [{ from: 'a', to: 'b', value: 2 }, { from: 'a', to: 'c', value: 1 }] }).spec);
    const out = applyMotion(svg, { preset: 'pulse' });
    expect(out.match(/<\/g><path class="oak-march" d="[^"]+"\/><\/g>/g)).toHaveLength(2);
    expect(marches(out)).toBe(2);
  });

  it('writes the text of each step in a band under the drawing, shown while the step lasts', () => {
    const steps = [{ ids: ['a'], label: 'Primero <a>' }, { ids: ['b'] }, { ids: ['c'], label: 'Al final' }];
    const out = applyMotion(CHAIN, { preset: 'walkthrough', spec: { steps }, hover: false });
    expect(out).toContain('viewBox="0 0 800 442" width="800" height="442"');
    expect(out).toContain('<clipPath id="oak-stage"><rect x="0" y="0" width="800" height="400"/></clipPath><g clip-path="url(#oak-stage)"><g class="oak-cam">');
    expect(out).toContain('<g class="oak-caption" data-step="0" opacity="0"><text x="400" y="426">Primero &lt;a&gt;</text></g>');
    expect(out).toContain('@keyframes oakm-c0{0%{opacity:1}');
    expect(out).toContain('g.oak-caption[data-step="2"]{animation:oakm-c2 6900ms linear infinite both}');
    expect(out).toMatch(/@keyframes oakm-c2\{0%\{opacity:0\}[^}]*\}[^}]*\}100%\{opacity:1\}\}/);
    expect(out).not.toContain('data-step="1"');
    expect(motionGraph(out).nodes).toEqual(motionGraph(CHAIN).nodes);
  });

  it('leaves the size alone when no step has a text, and for pulse', () => {
    expect(applyMotion(CHAIN, { preset: 'build', spec: { steps: [{ ids: ['a'] }] } })).toContain('viewBox="0 0 800 400"');
    expect(applyMotion(CHAIN, { preset: 'pulse', spec: { steps: [{ ids: ['a'], label: 'x' }] } })).not.toContain('oak-caption');
  });

  it('pulse adds the root class and merges with an existing one', () => {
    expect(applyMotion(CHAIN, { preset: 'pulse' })).toMatch(/^<svg class="oak-pulse" xmlns=/);
    const themed = CHAIN.replace('<svg ', '<svg class="oak-theme-dark" ');
    expect(applyMotion(themed, { preset: 'pulse' })).toMatch(/^<svg class="oak-theme-dark oak-pulse" xmlns=/);
  });
});

describe('timelineDurationMs', () => {
  it('is the timeline length, 0 without a preset', () => {
    expect(timelineDurationMs(CHAIN, { preset: 'build' })).toBe(5100);
    expect(timelineDurationMs(CHAIN, { preset: 'pulse' })).toBe(1800);
    expect(timelineDurationMs(CHAIN, {})).toBe(0);
  });
});

describe('playedMotion', () => {
  it('gives the drawing and the time of the two functions that it joins', async () => {
    const { spec } = readDiagram(parseOak('flow right format 3\nanimate [steps: [{ focus: a }, { focus: b }]]\na "One"\nb "Two"\na -> b\n').data);
    const { svg } = await renderDiagram(spec);
    for (const options of [{}, { hover: true }, ...(['pulse', 'build', 'walkthrough', 'scene'] as const).map((preset) => motionOptionsOf(spec, { motion: preset, hover: true }))])
      expect(playedMotion(svg, options)).toEqual({ svg: applyMotion(svg, options), timeline: motionTimeline(svg, options) });
  });
});
