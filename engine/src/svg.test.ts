import { describe, expect, it } from 'vitest';
import type { RouteContext } from './render/route.js';
import {
  box3d,
  dataBox,
  EDGE_CLASS,
  EDGE_LABEL,
  edgeLabel,
  esc,
  icon, iconTileClass,
  legendBox,
  legendEdge,
  legendHtml,
  path,
  r,
  roundedPathData,
  statusTag,
  svgDoc,
  text,
  withPageIds,
} from './svg.js';
import { STATUS_LABEL, TAG_HEIGHT, tagWidth } from './size/tag.js';
import { EdgeKindSchema, StatusSchema } from './types.js';

describe('esc', () => {
  it('escapes the four XML-sensitive characters without double escaping', () => {
    expect(esc('<a href="x">&amp;</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;amp;&lt;/a&gt;');
  });

  it('leaves single quotes and plain text alone', () => {
    expect(esc("l'été")).toBe("l'été");
    expect(esc('')).toBe('');
  });
});

describe('r', () => {
  it.each([
    [1.24, 1.2],
    [1.25, 1.3],
    [3, 3],
    [-1.26, -1.3],
    [0.04, 0],
  ])('rounds %d to one decimal → %d', (v, expected) => {
    expect(r(v)).toBe(expected);
  });
});

describe('roundedPathData', () => {
  it('draws a straight segment for two points', () => {
    expect(roundedPathData([{ x: 0, y: 0 }, { x: 10.04, y: 0 }])).toBe('M0 0L10 0');
  });

  it('rounds each inner corner with a quadratic curve of the given radius', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    expect(roundedPathData(pts)).toBe('M0 0L94 0Q100 0 100 6L100 100');
    expect(roundedPathData(pts, 10)).toBe('M0 0L90 0Q100 0 100 10L100 100');
  });

  it('uses sharp corners when the radius is zero', () => {
    expect(roundedPathData([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], 0)).toBe('M0 0L100 0L100 100');
  });

  it('shrinks the radius to half of a short segment', () => {
    expect(roundedPathData([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 100 }])).toBe('M0 0L2 0Q4 0 4 2L4 100');
  });

  it('handles a zig-zag with several corners', () => {
    const d = roundedPathData([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 50 }]);
    expect(d.match(/Q/g)).toHaveLength(2);
    expect(d.endsWith('L100 50')).toBe(true);
  });

  it('does not produce NaN for repeated points', () => {
    expect(roundedPathData([{ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 20 }])).not.toContain('NaN');
  });
});

describe('primitives', () => {
  it('path() needs at least two points', () => {
    expect(path([{ x: 0, y: 0 }], 'e-flow')).toBe('');
    expect(path([{ x: 0, y: 0 }, { x: 5, y: 0 }], 'e-flow')).toBe('<path class="e-flow" d="M0 0L5 0"/>');
  });

  it('text() escapes content and only writes a non-default anchor', () => {
    expect(text(1.26, 2, 'a<b', 't')).toBe('<text x="1.3" y="2" class="t">a&lt;b</text>');
    expect(text(0, 0, 'x', 't', 'middle', true)).toBe('<text x="0" y="0" class="t" text-anchor="middle"><tspan font-weight="600">x</tspan></text>');
  });

  it('icon() references the resolved symbol and colors brands only on request', () => {
    expect(icon('db', 1, 2, 16)).toBe('<use href="#i-db" x="1" y="2" width="16" height="16" class="ic"/>');
    expect(icon('si:postgresql', 0, 0, 16)).not.toContain('style=');
    expect(icon('si:postgresql', 0, 0, 16, 'ic', true)).toBe('<use href="#sl-postgresql" x="0" y="0" width="16" height="16" class="ic"/>');
    expect(icon('si:minio', 0, 0, 16, 'ic', true)).toMatch(/href="#si-minio".*style="color:#[0-9A-Fa-f]{6}"/);
    expect(icon('db', 0, 0, 16, 'ic', true)).not.toContain('style=');
    expect(icon('nope', 0, 0, 16)).toBe('');
  });

  it('iconTileClass() puts a logo in its own colours on white', () => {
    expect(iconTileClass('si:typescript', true, 'ic-tile')).toBe('ic-tile-logo');
    expect(iconTileClass('si:typescript', false, 'ic-tile')).toBe('ic-tile');
    expect(iconTileClass('cloud:gcp-cloudrun', false, 'ic-tile')).toBe('ic-tile-logo');
    expect(iconTileClass('db', true, 'ic-tile')).toBe('ic-tile');
  });

  it('dataBox() writes rounded data attributes', () => {
    expect(dataBox({ x: 1.234, y: 2, width: 30.06, height: 4 })).toBe('data-x="1.2" data-y="2" data-w="30.1" data-h="4"');
  });

  it('box3d() draws a top and a side face behind the front rectangle', () => {
    const out = box3d(0, 10, 50, 20, 'n-box', 4);
    expect(out.match(/<path class="n-soft"/g)).toHaveLength(2);
    expect(out.endsWith('<rect class="n-box" x="0" y="10" width="50" height="20"/>')).toBe(true);
    expect(out).toContain('M0 10L4 6H54L50 10Z');
  });

  it('edgeLabel() stacks lines and adds a background only when asked', () => {
    const plain = edgeLabel(50, 20, ['uno', 'dos']);
    expect(plain.match(/<text /g)).toHaveLength(2);
    expect(plain).toContain('y="32"');
    expect(plain).not.toContain('edge-bg');
    expect(edgeLabel(50, 20, ['uno'], 'start', true)).toMatch(/^<rect class="edge-bg" x="47" y="10"/);
  });
});

describe('statusTag', () => {
  it.each(StatusSchema.options)('draws the %s tag with its label and width', (status) => {
    const out = statusTag(status, 10, 20);
    expect(out).toContain(`class="tg-${status}"`);
    expect(out).toContain(`height="${TAG_HEIGHT}"`);
    expect(out).toContain(`width="${r(tagWidth(status))}"`);
    expect(out).toContain(`>${STATUS_LABEL[status]}</text>`);
    expect(out).toContain(`x="${r(10 + tagWidth(status) / 2)}"`);
  });

  it('makes longer labels wider', () => {
    expect(tagWidth('exist')).toBeGreaterThan(tagWidth('risk'));
  });
});

describe('legend helpers', () => {
  it('has a class and label for every edge kind', () => {
    for (const kind of EdgeKindSchema.options) {
      expect(EDGE_CLASS[kind]).toMatch(/^e-/);
      expect(EDGE_LABEL[kind].length).toBeGreaterThan(0);
    }
  });

  it('legendEdge() leaves room for the start arrow only on two-way edges', () => {
    expect(legendEdge('both').html).toContain('d="M5 6H31"');
    expect(legendEdge('flow')).toEqual({ html: '<svg viewBox="0 0 36 12"><path class="e-flow" d="M1 6H31"/></svg>', label: 'Flujo de datos' });
  });

  it('legendBox() draws a swatch with the given class', () => {
    expect(legendBox('n-prop', 'Propuesta').html).toContain('<rect class="n-prop"');
  });

  it('legendHtml() is empty without items and escapes labels', () => {
    expect(legendHtml([])).toBe('');
    const html = legendHtml([legendBox('a', 'A & B'), legendEdge('risk')]);
    expect(html).toMatch(/^<div class="legend"><span>/);
    expect(html).toContain('A &amp; B');
    expect(html.match(/<span>/g)).toHaveLength(2);
  });
});

describe('svgDoc', () => {
  it('writes the viewBox, size and optional origin', () => {
    expect(svgDoc(100.04, 50, '<g/>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" width="100" height="50" preserveAspectRatio="xMidYMid meet"><g/></svg>',
    );
    expect(svgDoc(10, 10, '', { x: -5, y: 2.25 })).toContain('viewBox="-5 2.3 10 10"');
  });

  it('adds data-oak only when a kind is given', () => {
    expect(svgDoc(1, 1, '', { kind: 'flow' })).toContain(' data-oak="flow"');
    expect(svgDoc(1, 1, '')).not.toContain('data-oak');
  });

  it('embeds escaped route metadata only when a route is given', () => {
    const route: RouteContext = { edges: [], leaves: { 'a"b': { x: 0, y: 0, width: 1, height: 1 } }, obstacles: [], centered: ['<x>'] };
    const out = svgDoc(1, 1, '', { route });
    const meta = /<metadata class="oak-route">([^<]*)<\/metadata>/.exec(out)?.[1];
    expect(meta).toBeDefined();
    expect(meta).not.toContain('"');
    expect(JSON.parse((meta ?? '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'))).toEqual(route);
    expect(svgDoc(1, 1, '')).not.toContain('<metadata');
  });

  it('adds <defs> with only the brand and vendor symbols used in the body', () => {
    const body = `${icon('si:postgresql', 0, 0, 16)}${icon('cloud:gcp-cloudrun', 0, 0, 16)}${icon('db', 0, 0, 16)}`;
    const out = svgDoc(1, 1, body);
    expect(out.match(/<symbol /g)).toHaveLength(2);
    expect(out).toContain('<symbol id="si-postgresql"');
    expect(out).toContain('<symbol id="vi-gcp-cloudrun"');
    expect(out).not.toContain('id="i-db"');
    expect(svgDoc(1, 1, icon('db', 0, 0, 16))).not.toContain('<defs>');
  });
});

describe('withPageIds', () => {
  it('marks the ids of the drawing and what refers to them, and leaves what is of the theme or of a person', () => {
    const drawing = (page: string): string =>
      `<svg><defs><symbol id="oi-1${page}"><linearGradient id="oi-1-0${page}"/><path fill="url(#oi-1-0${page})"/></symbol></defs><g data-id="oi-1" style="filter:url(#s${page})"><use href="#oi-1${page}"/><use href="#i-db"/><text>oi-1</text></g><filter id="s${page}"/></svg>`;
    expect(withPageIds(drawing(''), 2)).toBe(drawing('-p2'));
  });

  it('is not misled by a name or a text that looks like an attribute', () => {
    const drawing = (page: string): string =>
      `<svg><style>.a{fill:url(#s${page})}</style><g data-id="g id=" data-title="url(#s)" class="a" id="s${page}"><text x="1"> id="s" url(#s)</text><rect fill="url(#s${page})"/></g></svg>`;
    expect(withPageIds(drawing(''), 2)).toBe(drawing('-p2'));
  });
});
