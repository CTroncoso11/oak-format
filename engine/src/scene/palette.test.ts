import { describe, expect, it } from 'vitest';
import type { Action } from '../model/scene/data.js';
import type { JsonObject } from '../model/model.js';
import { applyMotion } from '../motion/apply.js';
import { motionOptionsOf } from '../motion/options.js';
import { parseDiagram, renderDiagram } from '../render/index.js';

const [LIGHT, DARK] = ['#123456', '#9fe0d0'];
const MIX = `color-mix(in srgb, ${DARK} var(--oak-dark, 0%), ${LIGHT})`;

async function moving(actions: Action[], more: JsonObject = {}, palette: JsonObject = { teal: [LIGHT, DARK] }): Promise<string> {
  const spec = parseDiagram({
    type: 'flow',
    format: 4,
    packages: { 'one/brand': { version: 1, order: 1, palette } },
    nodes: [{ id: 'a', label: 'A' }],
    edges: [],
    animate: { preset: 'scene', steps: [{ actions }] },
    ...more,
  });
  return applyMotion((await renderDiagram(spec)).svg, motionOptionsOf(spec, { hover: false }));
}
const rulesOf = (svg: string): string => /<style>.*?<\/style>/s.exec(svg)?.[0] ?? '';

describe('the palette of a package in what moves', () => {
  it('paints a box with both colours, and its text with the ink that reads on each', async () => {
    const rules = rulesOf(await moving([{ do: 'set', on: 'a', look: { fill: 'teal' } }]));
    expect(rules).toContain(`fill:${MIX}`);
    expect(rules).toMatch(/fill:color-mix\(in srgb, var\(--ink\) var\(--oak-dark, 0%\), #FFFFFF\)/i);
    expect(rules.replaceAll(MIX, '')).not.toContain(LIGHT);
  });

  it('paints packets, sparks and glows with both', async () => {
    const svg = await moving(
      [{ do: 'play', motion: 'boom', on: 'a' }, { do: 'send', packet: 'box', path: ['a', 'b'] }, { do: 'set', on: 'b', look: { stroke: 'teal', glow: 8 } }],
      {
        nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
        edges: [{ from: 'a', to: 'b' }],
        packets: { box: { label: 'Box', color: 'teal' } },
        motions: { boom: { durationMs: 600, frames: [], burst: 6, burstColor: 'teal' } },
      },
    );
    expect(svg).toContain('oak-spark');
    expect(svg).toContain(`fill="${MIX}"`);
    expect(svg.replaceAll(MIX, '')).not.toContain(LIGHT);
  });

  it('gives a free shape the soft tone of each page', async () => {
    const svg = await moving([{ do: 'set', on: 's', look: { color: 'teal' } }], { shapes: [{ id: 's', kind: 'rect', x: 0, y: 200, width: 80, height: 40, fill: true }] });
    expect(rulesOf(svg)).toContain(`color:${MIX}`);
    expect(rulesOf(svg)).toMatch(/fill:color-mix\(in srgb, #[\da-f]{6} var\(--oak-dark, 0%\), #[\da-f]{6}\)/);
  });

  it('moves as always without a palette', async () => {
    const actions: Action[] = [{ do: 'set', on: 'a', look: { fill: LIGHT } }];
    expect(await moving(actions, { packages: {} })).not.toContain('--oak-dark');
  });
});
