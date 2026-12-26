import { describe, expect, it } from 'vitest';
import { parseDiagram, renderDiagram } from './render/index.js';
import { standaloneSvg } from './standalone-svg.js';
import { theme } from './theme.js';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 120"><rect/></svg>';

describe('standaloneSvg', () => {
  it('inlines the theme styles and defs without classes or a backdrop by default', () => {
    const out = standaloneSvg(SVG, {});
    expect(out).toMatch(/^<svg[^>]*><style>/);
    expect(out).not.toMatch(/^<svg[^>]*class=/);
    expect(out).not.toContain('<rect class="oak-bg"');
    expect(out).not.toContain('@page');
    expect(out).toContain('<marker id="arr"');
    expect(out.match(/<svg\b/g)).toHaveLength(1);
    expect(out).toContain(theme().defs.replace(/<svg[^>]*>|<\/svg>/g, ''));
  });

  it('adds the look classes and a solid backdrop sized from the viewBox', () => {
    const out = standaloneSvg(SVG, { theme: 'dark', background: 'solid', animated: true });
    expect(out).toMatch(/^<svg[^>]*class="oak-theme-dark oak-animated"/);
    expect(out).toContain('<rect class="oak-bg" x="0" y="0" width="300" height="120"/>');
    expect(out).toContain('.oak-theme-dark {');
  });

  it('keeps a transparent background free of the backdrop and adds to an existing class', () => {
    const withClass = '<svg class="oak-own" viewBox="0 0 300 120"></svg>';
    const out = standaloneSvg(withClass, { theme: 'print', background: 'transparent' });
    expect(out).toMatch(/^<svg class="oak-own oak-theme-print oak-bg-transparent"/);
    expect(out).not.toContain('<rect class="oak-bg"');
  });

  it('fills the whole viewport when the SVG has no usable viewBox', () => {
    const out = standaloneSvg('<svg><rect/></svg>', { theme: 'dark', background: 'solid' });
    expect(out).toContain('<rect class="oak-bg" width="100%" height="100%"/>');
  });

  it('gives a value to the marks that have none, which XML asks for, and leaves the texts alone', () => {
    const svg = standaloneSvg('<svg viewBox="0 0 9 9"><rect class="a b" data-body/><path data-body d="M0 0"/><text>x data-body y</text><g data-label="a data-body b"/></svg>', {});
    expect(svg).toContain('<rect class="a b" data-body=""/><path data-body="" d="M0 0"/><text>x data-body y</text><g data-label="a data-body b"/>');
  });
});

describe('the rules of the styles', () => {
  const drawn = async (fields: { weight?: number; line?: 'dashed' }): Promise<string> => {
    const spec = parseDiagram({ type: 'flow', nodes: [{ id: 'a', ...fields }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }] });
    return (await renderDiagram(spec)).svg;
  };

  it('travel with a drawing that uses them, and with no other', async () => {
    expect(standaloneSvg(await drawn({ weight: 5 }), {})).toContain('.oak-bw {');
    expect(standaloneSvg(await drawn({ line: 'dashed' }), {})).toContain('.oak-bd');
    const plain = standaloneSvg(await drawn({}), {});
    for (const rule of ['look:', 'oak-bw', 'oak-bd', 'oak-wide', 'ew-wide', 'sh-w-n .', 'sh-wide', 'data-format']) expect(plain, rule).not.toContain(rule);
  });

  it('keep the light inks on a light colour in the dark theme, only for a file with a format', async () => {
    const doc = { type: 'flow', nodes: [{ id: 'a', fill: '#dfe8ff' }], edges: [] };
    const light = '[data-format] :is([data-ink="dark"]';
    const old = (await renderDiagram(parseDiagram(doc))).svg;
    const styled = (await renderDiagram(parseDiagram({ ...doc, format: 2 }))).svg;
    expect(styled).toMatch(/^<svg[^>]* data-oak="flow" data-format="2"/);
    expect(styled.replace(' data-format="2"', '')).toBe(old);
    expect(standaloneSvg(styled, { theme: 'dark' })).toContain(light);
    expect(standaloneSvg(old, { theme: 'dark' })).not.toContain(light);
  });
});
