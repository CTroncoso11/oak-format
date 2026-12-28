import { describe, expect, it } from 'vitest';
import { readDiagram } from '../read-diagram.js';
import type { JsonObject } from '../model/model.js';
import { renderDiagram } from './index.js';
import { withPalette } from './palette.js';

const MIX = 'color-mix(in srgb, #7fd1de var(--oak-dark, 0%), #0b4f59)';
const svgOf = async (type: string, more: JsonObject, palette: JsonObject = { teal: ['#0B4F59', '#7fd1de'] }): Promise<string> =>
  (await renderDiagram(readDiagram({ type, format: 4, packages: { 'one/brand': { version: 1, order: 1, palette } }, ...more }).spec)).svg;

describe('the palette of a package', () => {
  it('draws a box with both colours, and changes its ink with them', async () => {
    const svg = await svgOf('flow', { nodes: [{ id: 'a', label: 'A', fill: 'teal' }], edges: [] });
    expect(svg).toContain(`--nf:${MIX}`);
    expect(svg).toContain('data-ink="light-dark"');
  });

  it('leaves alone a colour written by hand that is the same as one of the palette', async () => {
    const svg = await svgOf('flow', { nodes: [{ id: 'a', label: 'A', fill: '#4a4a4a', textColor: '#ffffff' }, { id: 'b', label: 'B', fill: 'gray' }, { id: 'c', label: 'C', fill: '#0B4F59' }], edges: [] }, { gray: ['#ffffff', '#1e1e1e'], teal: ['#0b4f59', '#7fd1de'] });
    expect(svg).toContain('color-mix(in srgb, #1e1e1e var(--oak-dark, 0%), #fffffe)');
    expect(svg).not.toMatch(/#ffffff\)/i);
    expect(svg).toMatch(/--nf:#0b4f59[;"]/i);
  });

  it('gives the names of the theme their new colours in a free shape', async () => {
    const svg = await svgOf('flow', { nodes: [], edges: [], shapes: [{ id: 's', kind: 'rect', x: 0, y: 0, w: 80, h: 40, color: 'teal' }] });
    expect(svg).toMatch(/^<svg style="--c-teal:color-mix\([^"]+;--c-teal-soft:color-mix\(/);
    expect(svg).toContain(`--c-teal:${MIX}`);
  });

  it('never changes an id nor a text', () => {
    const svg = '<svg><linearGradient id="oak-g-0b4f59-ffffff-90"><stop stop-color="#0b4f59"/></linearGradient><text>#0b4f59</text><g fill="url(#oak-g-0b4f59-ffffff-90)"/></svg>';
    const painted = withPalette(svg, { teal: ['#0b4f59', '#7fd1de'] });
    expect(painted).toContain('id="oak-g-0b4f59-ffffff-90"');
    expect(painted).toContain('url(#oak-g-0b4f59-ffffff-90)');
    expect(painted).toContain('<text>#0b4f59</text>');
    expect(painted).toContain(`stop-color="${MIX}"`);
  });

  it('draws the same without a palette', () => {
    const svg = '<svg><g fill="#0b4f59"/></svg>';
    expect(withPalette(svg)).toBe(svg);
  });
});
