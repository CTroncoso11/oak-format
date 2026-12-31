import { describe, expect, it } from 'vitest';
import { diagramHeader, diagramPageHtml, pagesHtml, type SheetPage } from './page.js';
import type { DiagramSpec, RenderedDiagram } from './types.js';
import { parseOak } from './dsl/index.js';
import { readDiagram } from './read-diagram.js';
import { parseDiagram, renderDiagram } from './render/index.js';

const rendered: RenderedDiagram = { svg: '<svg data-test="1"></svg>', width: 420, height: 200, legend: '<div class="legend">L</div>' };
const flow = (extra: Record<string, string> = {}): DiagramSpec => parseDiagram({ type: 'flow', nodes: [{ id: 'a' }], edges: [], ...extra });

describe('diagramHeader', () => {
  it('is empty without kicker, title or lead', () => {
    expect(diagramHeader({})).toBe('');
  });

  it('renders only the parts that are set, escaped', () => {
    expect(diagramHeader({ kicker: '01 · <b>', title: 'A & B', lead: '"quoted"' })).toBe(
      '<header class="page-header"><div class="kicker">01 · &lt;b&gt;</div><h1>A &amp; B</h1><div class="lead">&quot;quoted&quot;</div></header>',
    );
    expect(diagramHeader({ title: 'Solo título' })).toBe('<header class="page-header"><h1>Solo título</h1></header>');
  });
});

describe('diagramPageHtml', () => {
  it('wraps header, svg and legend in a sheet at least 600px wide', () => {
    const html = diagramPageHtml(flow({ title: 'Mi flujo', kicker: 'K' }), rendered);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<body class="oak-diagram">');
    expect(html).toContain('<div class="oak-sheet" style="width:676px"><header class="page-header"><div class="kicker">K</div><h1>Mi flujo</h1></header><svg data-test="1"></svg><div class="legend">L</div></div>');
    expect(html).toContain('<title>Mi flujo</title>');
  });

  it('grows the sheet with wide diagrams and falls back to the type as title', () => {
    const html = diagramPageHtml(flow(), { ...rendered, width: 1000 });
    expect(html).toContain('style="width:1076px"');
    expect(html).toContain('<title>flow</title>');
  });

  it('escapes the diagram title in the document <title>', () => {
    const html = diagramPageHtml(flow({ title: '</title><script>x</script>' }), rendered);
    expect(html).not.toContain('<script>x</script>');
  });
});

describe('pagesHtml', () => {
  const pagesOf = async (input: Record<string, unknown>): Promise<SheetPage[]> => {
    const spec = parseDiagram({ type: 'flow', edges: [], ...input });
    const drawn = await renderDiagram(spec);
    return ['uno', 'dos', 'tres'].map((id) => ({ id, name: id, spec, rendered: drawn }));
  };
  const idsOf = (html: string): string[] => [...html.slice(html.indexOf('<section')).matchAll(/ id="([^"]+)"/g)].map((m) => m[1] ?? '');

  it('gives the shadows and gradients of each page ids of their own, and every use finds its own', async () => {
    const html = pagesHtml('x', await pagesOf({ format: 2, nodes: [{ id: 'a', fillTo: '#ffd9a8', shadowColor: 'red', shadowX: 0 }] }));
    const ids = idsOf(html);
    expect(ids.filter((id) => id.startsWith('oak-g-'))).toHaveLength(3);
    expect(ids.filter((id) => id.startsWith('oak-sh-'))).toHaveLength(3);
    expect(new Set(ids).size).toBe(ids.length);
    for (const page of html.split('<section').slice(1)) for (const [, used] of page.matchAll(/url\(#(oak-(?:g|sh)-[^)]+)\)/g)) expect(page).toContain(` id="${used}"`);
  });

  it('leaves the drawings of a file without format as they are, when nothing is painted by id', async () => {
    const pages = await pagesOf({ nodes: [{ id: 'a', icon: 'db' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }] });
    expect(pagesHtml('x', pages).split(pages[0]?.rendered.svg ?? '-')).toHaveLength(4);
  });

  it('gives each page its own arrow heads, also without format', async () => {
    const page = async (id: string, end: string, color: string): Promise<SheetPage> => {
      const spec = parseDiagram({ type: 'flow', nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b', end, color }] });
      return { id, name: id, spec, rendered: await renderDiagram(spec) };
    };
    const first = await page('uno', 'diamond', 'red');
    const html = pagesHtml('x', [first, await page('dos', 'circle', 'green')]);
    expect(html).toContain(first.rendered.svg);
    const ids = idsOf(html);
    expect(new Set(ids).size).toBe(ids.length);
    for (const drawing of html.split('<section').slice(1)) for (const [, used] of drawing.matchAll(/url\(#([^)]+)\)/g)) expect(drawing).toContain(` id="${used}"`);
  });
});

describe('the heading and the legend in the style of the page', () => {
  const sheet = async (page: string): Promise<string> => {
    const { spec } = readDiagram(parseOak(`flow format 5\ntitle "My flow"\n${page === '' ? '' : `style page [${page}]\n`}a "A"\n`).data);
    return diagramPageHtml(spec, { ...(await renderDiagram(spec)), legend: '<div class="legend">L</div>' });
  };

  it('is as always without a page', async () => {
    const html = await sheet('');
    expect(html).not.toContain('oak-page-sheet');
    expect(html).toContain('<header class="page-header"><h1>');
  });

  it('has its background, its colours and its font', async () => {
    const html = await sheet('fill: "#05080f", fillTo: "#101c33", fillAngle: 0, textColor: "#e6edf7", subColor: "#7f93b2", accent: "#22d3ee", font: mono');
    expect(html).toMatch(/<div class="oak-sheet oak-page-sheet" style="width:\d+px;background:linear-gradient\(90deg,#05080f,#101c33\)">/);
    for (const part of ['page-header', 'legend']) expect(html).toMatch(new RegExp(`class="${part}" style="[^"]*--navy:#e6edf7[^"]*--muted:#7f93b2[^"]*font-family:`));
  });

  it('gives its main colour to the heads of the lines, also in the legend', async () => {
    const html = await sheet('accent: "#22d3ee"');
    expect(html).toMatch(/<marker id="oak-head-22d3ee"[^>]*><path[^>]*fill="#22d3ee"/);
    for (const holder of ['<svg class="oak-page"', 'class="legend"']) expect(html).toMatch(new RegExp(`${holder}[^>]*--head:url\\(#oak-head-22d3ee\\)`));
  });

  it('has the light texts over a dark page that says no colour for them', async () => {
    expect(await sheet('fill: "#05080f"')).toMatch(/class="page-header" style="[^"]*--ink:#F6F3EF/i);
    expect(await sheet('fill: "#fdf6e3"')).toMatch(/class="page-header" style="[^"]*--ink:#1E1A16/i);
  });
});
