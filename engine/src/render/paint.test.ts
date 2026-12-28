import { describe, expect, it } from 'vitest';
import { lookTexts } from '../i18n/look.js';
import { ArchSpecSchema, FlowSpecSchema, StateSpecSchema } from '../types.js';
import { parseDiagram, renderDiagram } from './index.js';
import { edgeLook, isDark, nodeLook, paintHex, tint } from './paint.js';
import { boxesOf, routeMeta } from './test-helpers.js';

describe('paintHex', () => {
  it('maps palette names and lower-cases free colours', () => {
    expect(paintHex('red')).toBe('#b23a48');
    expect(paintHex('#AABBCC')).toBe('#aabbcc');
    expect(paintHex(undefined)).toBeUndefined();
    expect(paintHex('#2F6DB580')).toBe('#2f6db580');
    expect(paintHex('#ABCF')).toBe('#aabbcc');
  });

  it('drops anything that is not a palette name or #rrggbb, so it never reaches the SVG', () => {
    for (const bad of ['#fffff', 'red;stroke:url(x)', '"><script>', 'toString', 'constructor']) expect(paintHex(bad), bad).toBeUndefined();
  });
});

describe('tint / isDark', () => {
  it('mixes with white', () => {
    expect(tint('#000000', 0.5)).toBe('#808080');
    expect(tint('#2f6db5', 0)).toBe('#2f6db5');
    expect(tint('#2f6db5', 1)).toBe('#ffffff');
  });

  it('tells dark fills from light ones', () => {
    expect(isDark('#0b4f59')).toBe(true);
    expect(isDark('#fde68a')).toBe(false);
    expect(isDark('#ffffff')).toBe(false);
  });
});

describe('edgeLook', () => {
  it('adds nothing for a plain edge', () => {
    expect(edgeLook({ kind: 'flow' })).toEqual({ cls: '', style: '' });
  });

  it('adds line and weight classes and a marker sized for the weight', () => {
    const look = edgeLook({ kind: 'flow', line: 'dashed', weight: 'thick' });
    expect(look.cls).toBe('el-dashed ew-thick em');
    expect(look.marker?.svg).toContain('fill="#c33c00"');
    expect(look.style).toContain(`--em:url(#${look.marker?.id})`);
  });

  it('colours the line and its arrow head; an open head for async', () => {
    const look = edgeLook({ kind: 'async', color: '#123456' });
    expect(look.cls).toBe('ec em');
    expect(look.style).toContain('--ec:#123456');
    expect(look.marker?.svg).toContain('stroke="#123456"');
    expect(look.marker?.svg).toContain('fill="none"');
  });

  it('never adds a head to plain associations', () => {
    const look = edgeLook({ kind: 'plain', color: 'red', weight: 'thick' });
    expect(look.marker).toBeUndefined();
    expect(look.cls).toBe('ew-thick ec');
  });
});

describe('nodeLook', () => {
  it('is empty without colours', () => {
    const look = nodeLook({});
    expect(look.attrs).toBe('');
    expect(look.body('act')).toBe('act');
  });

  it('sets the colour variables and the text tone that reads on the fill', () => {
    const dark = nodeLook({ fill: '#0B4F59', stroke: '#b23a48' });
    expect(dark.attrs).toBe(' style="--nf:#0b4f59;--ns:#b23a48" data-ink="light"');
    expect(dark.body('act')).toBe('act oak-bf oak-bs');
    expect(dark.body('sm-comp', 'fill')).toBe('sm-comp oak-bf');
    expect(dark.body('sm-outline', 'stroke')).toBe('sm-outline oak-bs');
    expect(nodeLook({ fill: '#fde68a' }).attrs).toContain('data-ink="dark"');
  });

  it('writes a colour with transparency as rgba, with the text of the page when the paper is seen under it', () => {
    expect(nodeLook({ fill: '#0B4F5933', stroke: '#b238' }).attrs).toBe(' style="--nf:rgba(11, 79, 89, 0.2);--ns:rgba(187, 34, 51, 0.533)"');
    expect(nodeLook({ fill: '#0b4f59e6' }).attrs).toContain('data-ink="light"');
    expect(nodeLook({ fill: '#00000000' }).attrs).toBe(' style="--nf:rgba(0, 0, 0, 0)"');
  });

  it('draws a colour that ends in ff as the one without it', () => {
    expect(nodeLook({ fill: '#0B4F59FF', stroke: '#abcf' }).attrs).toBe(nodeLook({ fill: '#0b4f59', stroke: '#aabbcc' }).attrs);
    expect(nodeLook({ fill: '#0b4f59ff', fillTo: '#ffff' })).toMatchObject({ attrs: nodeLook({ fill: '#0b4f59', fillTo: '#ffffff' }).attrs, defs: nodeLook({ fill: '#0b4f59', fillTo: '#ffffff' }).defs });
  });
});

describe('rendered styles', () => {
  const flow = parseDiagram({
    type: 'flow',
    nodes: [
      { id: 'a', label: 'A', fill: '#0b4f59' },
      { id: 'b', label: 'B', stroke: '#b23a48' },
      { id: 'c', label: 'C' },
    ],
    edges: [
      { from: 'a', to: 'b', route: 'curved', line: 'dotted', color: 'blue' },
      { from: 'b', to: 'c', route: 'straight', weight: 'thick' },
      { from: 'a', to: 'c' },
    ],
    shapes: [{ id: 's1', kind: 'rect', x: 0, y: 200, color: '#7c3aed', fill: true }],
  });

  it('draws connector styles, their markers and the free colours of nodes and shapes', async () => {
    const { svg } = await renderDiagram(flow);
    expect(svg).toContain('class="e-flow el-dotted ec em"');
    expect(svg).toContain('class="e-flow ew-thick em"');
    expect(svg).toMatch(/<defs><marker id="oak-m-solid-2f6db5-/);
    expect(svg).toContain('<path class="e-flow" d=');
    expect(svg).toContain('style="--nf:#0b4f59" data-ink="light"');
    expect(svg).toContain('class="act oak-bf"');
    expect(svg).toContain('class="act oak-bs"');
    expect(svg).toContain('style="--sh:#7c3aed;--sh-soft:');
    expect(boxesOf(svg, 'oak-node').size).toBe(3);
  });

  it('keeps the route of each edge in the live-route metadata, so dragging redraws the same style', async () => {
    const { svg } = await renderDiagram(flow, { editor: true });
    expect(routeMeta(svg)?.edges.map((e) => e.route)).toEqual(['curved', 'straight', undefined]);
  });

  it('applies the same fields to architecture edges and state transitions', async () => {
    const arch = ArchSpecSchema.parse({ type: 'architecture', nodes: [{ id: 'a', title: 'A', fill: '#fde68a' }, { id: 'b', title: 'B' }], edges: [{ from: 'a', to: 'b', line: 'dashed', color: 'amber' }] });
    expect((await renderDiagram(arch)).svg).toContain('class="e-flow el-dashed ec em"');
    const state = StateSpecSchema.parse({ type: 'state', states: [{ id: 'a', stroke: '#123456' }, { id: 'b' }], transitions: [{ from: 'a', to: 'b', weight: 'thin' }] });
    const out = (await renderDiagram(state)).svg;
    expect(out).toContain('class="e-flow ew-thin em"');
    expect(out).toContain('class="sm-state oak-bs"');
  });

  it('rejects a colour that is neither a palette name nor #rrggbb', () => {
    const bad = FlowSpecSchema.safeParse({ type: 'flow', nodes: [{ id: 'a', fill: 'red' }], edges: [{ from: 'a', to: 'a', color: '#fffff' }] });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues.map((i) => i.path.join('.'))).toEqual(['nodes.0.fill', 'edges.0.color']);
  });

  it('takes transparency in the fill and the border of a JSON file, and in nothing else', async () => {
    const doc = { type: 'flow', nodes: [{ id: 'a', fill: '#2F6DB580', stroke: '#abc8' }], edges: [{ from: 'a', to: 'a' }] };
    expect((await renderDiagram(parseDiagram(doc))).svg).toContain('style="--nf:rgba(47, 109, 181, 0.502);--ns:rgba(170, 187, 204, 0.533)"');
    const bad = FlowSpecSchema.safeParse({ type: 'flow', nodes: [{ id: 'a', textColor: '#2f6db580', shadowColor: '#0008' }], edges: [{ from: 'a', to: 'a', color: '#2f6db580' }], shapes: [{ id: 's', kind: 'rect', x: 0, y: 0, color: '#0008' }] });
    expect(bad.error?.issues.map(({ path, message }) => [path.join('.'), message])).toEqual(['shapes.0.color', 'nodes.0.shadowColor', 'nodes.0.textColor', 'edges.0.color'].map((path) => [path, lookTexts().solidPaint]));
  });
});
