import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FONT_LINKS, htmlDoc, theme, withoutIdleRules } from './theme.js';
import { ROOT } from './platform/root.js';

const asset = (...parts: string[]): string => readFileSync(join(ROOT, 'assets', ...parts), 'utf8');

describe('theme', () => {
  it('concatenates theme.css and then every assets/types/*.css in name order', () => {
    const types = readdirSync(join(ROOT, 'assets', 'types')).filter((f) => f.endsWith('.css')).sort();
    expect(types.length).toBeGreaterThan(0);
    expect(theme().css).toBe([asset('theme.css'), ...types.map((f) => asset('types', f))].join('\n'));
  });

  it('loads the shared SVG defs', () => {
    expect(theme().defs).toBe(asset('defs.svg'));
    expect(theme().defs).toContain('<marker id="arr"');
  });

  it('is cached', () => {
    expect(theme()).toBe(theme());
  });
});

describe('withoutIdleRules', () => {
  const file = (drawing: string): string => `<style>${theme().css}</style>${drawing}`;

  it('takes out what only a look of format 2 reads from a file without it', () => {
    const plain = withoutIdleRules(file('<g class="oak-node" data-ink="light"/>'));
    for (const rule of ['look:start', '--cast', 'oak-bw', 'data-format']) expect(plain, rule).not.toContain(rule);
    expect(plain).toContain('svg .n ');
  });

  it('keeps the tile of the icons of a dark box only for a drawing that has one', () => {
    expect(withoutIdleRules(file('<g class="oak-node" data-ink="light"/>'))).toContain('[data-ink="light"] :is(.ic-tile');
    for (const drawing of ['<g class="oak-node"/>', '<g class="oak-node" data-ink="dark"/>']) expect(withoutIdleRules(file(drawing))).not.toContain('[data-ink="light"] :is(.ic-tile');
  });

  it('keeps the text of a transparent box only for a drawing that has one', () => {
    expect(withoutIdleRules(file('<g class="oak-node" style="--nf:rgba(15,118,110,.35)"/>'))).toContain('glass:start');
    expect(withoutIdleRules(file('<g class="oak-node" style="--nf:#0F766E"/>'))).not.toContain('glass:start');
  });

  it('keeps the rules of a format, without the ones of what the drawing does not use', () => {
    const styled = withoutIdleRules(file('<svg data-format="2"/>'));
    expect(styled).toContain('look:start');
    expect(styled).not.toMatch(/own:start|--cast|oak-flow-own/);
  });

  it('keeps the rules of the new charts only for a drawing with one', () => {
    expect(withoutIdleRules(file('<g class="ch-funnel"/>'))).toContain('chart:start');
    expect(withoutIdleRules(file('<path class="ch-bar"/>'))).not.toContain('chart:start');
  });

  it('keeps the inks of a page only for a drawing with its own', () => {
    expect(withoutIdleRules(file('<svg class="oak-page oak-page-light"/>'))).toContain('page:start');
    expect(withoutIdleRules(file('<svg data-format="5"/>'))).not.toContain('page:start');
  });

  it.each([
    ['a shadow', '<g style="filter:url(#oak-sh-c33c00-0-2-6-soft)"/>'],
    ['a gradient', '<g style="--nf:url(#oak-g-c33c00-ffffff-90)"/>'],
    ['the shadow of a step', '<style>.a{filter:drop-shadow(0px 2px 3px color-mix(in srgb, var(--cast) 22%, transparent))}</style>'],
    ['the dash of a border', '<g style="--nd:2 1;--nc:butt"/>'],
    ['the dash of a shape', '<g class="oak-shape sh-rect sh-dash"/>'],
    ['the dash of a line', '<path class="e-flow el-dashed el-own"/>'],
  ])('keeps all of them for %s with values of its own', (_what, drawing) => {
    const whole = file(`<svg class="oak-page" data-format="2"><g class="oak-screen-own"/><g data-ink="light"/><g class="oak-node" style="--nf:rgba(15,118,110,.35)"/><path class="ch-mark" stroke="color-mix(in srgb, #7fd1de var(--oak-dark, 0%), #0b4f59)"/>${drawing}</svg>`);
    expect(withoutIdleRules(whole)).toBe(whole);
  });
});

describe('htmlDoc', () => {
  it('builds a Spanish page with fonts, theme CSS, defs and body in order', () => {
    const html = htmlDoc({ title: 'Mi página', body: '<main>hola</main>', bodyClass: 'oak-diagram', extraCss: '.x{color:red}' });
    const { css, defs } = theme();
    expect(html.startsWith('<!doctype html>\n<html lang="es"><head><meta charset="utf-8"><title>Mi página</title>\n')).toBe(true);
    expect(html).toContain(FONT_LINKS);
    expect(html).toContain(`<style>${css}.x{color:red}</style></head>`);
    expect(html).toContain(`<body class="oak-diagram">${defs}<main>hola</main></body></html>`);
    expect(html).not.toContain('<script>');
  });

  it('defaults to an empty body class and appends the script at the end of the body', () => {
    const html = htmlDoc({ title: 't', body: '', script: 'console.log(1)' });
    expect(html).toContain('<body class="">');
    expect(html.endsWith('<script>console.log(1)</script></body></html>')).toBe(true);
  });
});
