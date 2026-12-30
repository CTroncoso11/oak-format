import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../model/model.js';
import { applyMotion } from '../motion/apply.js';
import { attributeOf, classesOf, elementsIn, hasClass, readMarkup, type MarkupElement } from '../motion/markup.js';
import { motionOptionsOf, pageMotionOf } from '../motion/options.js';
import { pagesHtml } from '../page.js';
import { parseDiagram, renderDiagram } from '../render/index.js';
import { GROUND_RULE } from './boxes.js';
import { PRINT_RULE } from './usual-look.js';

/* What a scene puts in the drawing, on real drawings. */

type Piece = Record<string, unknown>;

async function drawn(doc: Piece, page = false): Promise<{ still: string; svg: string; all: MarkupElement[] }> {
  const spec = parseDiagram({ type: 'flow', format: 2, edges: [], ...doc });
  const { svg: still } = await renderDiagram(spec);
  const svg = applyMotion(still, page ? pageMotionOf(spec) : motionOptionsOf(spec, { hover: false }));
  return { still, svg, all: [...elementsIn(readMarkup(svg))] };
}

const oneBox = (frame: Piece, look: Piece = {}): Piece => ({ motions: { m: { durationMs: 1000, frames: [{ at: 50, ...frame }] } }, nodes: [{ id: 'a', label: 'A', motion: 'm', ...look }] });
const AB: Piece = { nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b', label: 'x' }] };
const acting = (...actions: Piece[]): Piece => ({ ...AB, packets: { p: { size: 12 }, tail: { size: 12, trail: true } }, animate: { preset: 'scene', steps: [{ holdMs: 2000, actions }] } });

const withClass = (all: readonly MarkupElement[], name: string): MarkupElement[] => all.filter((el) => hasClass(el, name));
const box = (all: readonly MarkupElement[], id: string): MarkupElement => all.find((el) => hasClass(el, 'oak-node') && attributeOf(el, 'data-id') === id) ?? readMarkup('');
const inside = (el: MarkupElement | undefined, name: string): MarkupElement[] => (el ? withClass([...elementsIn(el)], name) : []);

/** The frames that an element plays. */
function framesOf(svg: string, el: MarkupElement | undefined): string {
  const rule = (el ? classesOf(el) : []).map((name) => new RegExp(`:is\\(#oak,\\.${name}\\)\\{animation:([^}]*)\\}`).exec(svg)?.[1]).find((found) => found !== undefined) ?? '';
  return [...rule.matchAll(/oaks-k\d+/g)].map(([name]) => new RegExp(`@keyframes ${name}\\{((?:[^{}]*\\{[^{}]*\\})*)\\}`).exec(svg)?.[1] ?? '').join('|');
}

describe('a file without a scene', () => {
  it('is the same drawing, in a page and by itself', async () => {
    const { still, svg } = await drawn(AB);
    expect(svg).toBe(still);
    expect((await drawn(AB, true)).svg).toBe(still);
  });
});

describe('the layers of a box', () => {
  it('has only those that it uses', async () => {
    const { all } = await drawn(oneBox({ scale: 1.2 }));
    expect(inside(box(all, 'a'), 'oak-own')).toHaveLength(1);
    expect(inside(box(all, 'a'), 'oak-spin')).toHaveLength(0);
    const spun = await drawn(oneBox({ rotate: 90 }));
    expect(inside(box(spun.all, 'a'), 'oak-own')).toHaveLength(0);
    expect(inside(box(spun.all, 'a'), 'oak-spin')).toHaveLength(1);
  });

  it('turns the drawing inside its shadow, and the shadow with it', async () => {
    const { all, svg } = await drawn(oneBox({ rotate: 90 }, { shadow: 'deep', rotate: 20 }));
    const [cast] = inside(box(all, 'a'), 'oak-cast');
    const [copy] = inside(cast, 'oak-spin');
    expect(framesOf(svg, copy)).toContain('rotate:90deg');
    expect(framesOf(svg, cast)).toBe('');
    const [turned] = inside(box(all, 'a'), 'oak-rot');
    expect(attributeOf(turned ?? readMarkup(''), 'transform')).toMatch(/^rotate\(20 /);
  });

  it('puts two sides that move at different moments in two layers', async () => {
    const together = await drawn(oneBox({ x: 10, y: 5 }));
    expect(inside(box(together.all, 'a'), 'oak-own')).toHaveLength(1);
    expect(together.svg).toContain('translate:10px 5px');
    const apart = await drawn({ ...oneBox({}), motions: { m: { durationMs: 1000, frames: [{ at: 30, x: 10 }, { at: 60, y: 5 }] } } });
    expect(inside(box(apart.all, 'a'), 'oak-own')).toHaveLength(2);
  });

  it('writes its rules only for who wants movement', async () => {
    const { svg } = await drawn(oneBox({ scale: 1.2 }));
    const [, style = ''] = /<style>([^<]*oaks-[^<]*)<\/style>/.exec(svg) ?? [];
    expect(style).toMatch(/^@media \(prefers-reduced-motion: no-preference\)\{.*\}$/);
  });
});

describe('a shadow that moves', () => {
  it('blurs by steps between filters, and has no drop-shadow()', async () => {
    const { all, svg } = await drawn(oneBox({ shadowBlur: 20, shadowX: 10, shadowY: 10 }));
    const [cast] = inside(box(all, 'a'), 'oak-cast');
    const [inner] = inside(cast, 'oak-cast-y');
    expect(framesOf(svg, inner)).toMatch(/filter:url\(#oaks-d\d+\);animation-timing-function:step-end/);
    expect(framesOf(svg, inner)).not.toContain('drop-shadow');
    for (const [, id] of framesOf(svg, inner).matchAll(/url\(#([^)]+)\)/g)) expect(svg).toContain(`<filter id="${id ?? ''}"`);
  });

  it('is not seen inside a body that lets see what is under it, and has room for its blur in WebKit', async () => {
    const { all } = await drawn({ ...AB, motions: { m: { durationMs: 1000, frames: [{ at: 50, shadowX: 30, shadowBlur: 20 }] } }, shapes: [{ id: 's', kind: 'rect', x: 0, y: 200, width: 100, height: 50, motion: 'm' }] });
    const [out] = withClass(all, 'oak-cast-out');
    expect(attributeOf(out ?? readMarkup(''), 'mask')).toMatch(/^url\(#oaks-d\d+\)$/);
    const [room] = inside(out, 'oak-cast-room');
    expect(Number(attributeOf(room ?? readMarkup(''), 'width'))).toBeGreaterThan(100 + 2 * 30);
  });

  it('shows one that a step brings at once and keeps', async () => {
    const { all, svg } = await drawn(acting({ do: 'set', on: 'a', look: { shadow: 'deep' } }));
    expect(framesOf(svg, inside(box(all, 'a'), 'oak-cast')[0])).toContain('opacity:var(--cast-deep)');
  });

  it('has the opacity of the theme for the one by its name, also next to a number', async () => {
    const { all, svg } = await drawn(oneBox({ shadowOpacity: 1 }, { shadow: 'deep' }));
    const frames = framesOf(svg, inside(box(all, 'a'), 'oak-cast')[0]);
    expect(frames).toContain('0%{opacity:var(--cast-deep)');
    expect(frames).toContain('50%{opacity:1');
  });

  it('keeps the number that the file writes for its opacity in every theme', async () => {
    const { all, svg } = await drawn(acting({ do: 'set', on: 'a', look: { shadow: 'deep', shadowOpacity: 0.5 } }));
    expect(framesOf(svg, inside(box(all, 'a'), 'oak-cast')[0])).toContain('opacity:0.5');
  });
});

describe('the paint of a box', () => {
  it('moves the two colours of its background apart', async () => {
    const { svg } = await drawn(oneBox({ fill: '#112233' }, { fill: '#ffffff', fillTo: '#000000' }));
    expect(svg).toMatch(/<linearGradient id="oaks-d\d+"/);
    expect(svg).toContain('stop-color:#112233');
  });

  it('writes in the colour that reads over the background', async () => {
    const { all, svg } = await drawn(oneBox({ fill: '#112233' }));
    expect(framesOf(svg, inside(box(all, 'a'), 't-lbl')[0])).toContain('fill:#ffffff');
  });

  /** The first colour of each text of a box, before anything changes it. */
  async function startOf(doc: Piece, id = 'a'): Promise<Record<string, string>> {
    const { all, svg } = await drawn(doc);
    const texts = [...elementsIn(box(all, id))].filter((el) => el.name === 'text');
    return Object.fromEntries(texts.map((el) => [classesOf(el)[0] ?? '', /fill:([^;}]+)/.exec(framesOf(svg, el))?.[1] ?? '']));
  }
  const set = (look: Piece): Piece => ({ animate: { steps: [{ actions: [{ do: 'set', on: 'a', look, delayMs: 500 }] }] } });

  it('starts each text of a class in its colour, and its title white over the band', async () => {
    const start = await startOf({ type: 'class', edges: undefined, relations: [], classes: [{ id: 'a', label: 'Pago', stereotype: 'service' }], ...set({ fill: '#88ccee' }) });
    expect(start).toMatchObject({ 'cls-stereo': 'var(--on-head)', 'cls-name': '#FFFFFF' });
  });

  it('starts the small texts of a dark box white, and those over a gradient in the colour of the theme for them', async () => {
    const arch = (look: Piece): Piece => ({ type: 'architecture', nodes: [{ id: 'a', title: 'Core', stereotype: 'servicio', ...look }], ...set({ fill: 'green' }) });
    expect(await startOf(arch({ variant: 'dark' }))).toEqual({ 't-title': '#FFFFFF', 't-sm': '#FFFFFF' });
    expect(await startOf(arch({}))).toEqual({ 't-title': 'var(--ink)', 't-sm': 'var(--muted)' });
    expect(await startOf(arch({ fill: '#fde8e8', fillTo: '#c33c00' }))).toEqual({ 't-title': 'var(--ink)', 't-sm': 'var(--ink)' });
  });

  it('starts the lines of a state in ink, and leaves the texts of one with others inside alone', async () => {
    const state = (look: Piece): Piece => ({ type: 'state', nodes: undefined, edges: undefined, states: [{ id: 'a', label: 'A', entry: 'algo', ...look }], transitions: [], ...set({ fill: '#123456' }) });
    expect(await startOf(state({}))).toEqual({ 'sm-name': 'var(--ink)', 't-sm': 'var(--ink)' });
    expect((await drawn(state({ states: [{ id: 'b', label: 'B' }] }))).svg).not.toContain('{fill:#ffffff}');
  });

  it('leaves the icons with a colour of their own as they are', async () => {
    const { all, svg } = await drawn({ type: 'architecture', nodes: [{ id: 'a', title: 'A', icon: 'db', variant: 'risk' }, { id: 'b', title: 'B', icon: 'db' }], animate: { steps: [{ actions: ['a', 'b'].map((on) => ({ do: 'set', on, look: { fill: '#123456' } })) }] } });
    const icons = ['a', 'b'].map((id) => framesOf(svg, [...elementsIn(box(all, id))].find((el) => el.name === 'use')));
    expect(icons[0]).toBe('');
    expect(icons[1]).toContain('color:#ffffff');
  });

  it('does not paint the area of a figure without a body', async () => {
    const { all, svg } = await drawn({ ...oneBox({ fill: '#ff0000', stroke: '#00ff00', shadowOpacity: 1 }, { kind: 'annotation' }) });
    const [area] = inside(box(all, 'a'), 'oak-ann-hit');
    expect(framesOf(svg, area)).toBe('');
    expect(svg).not.toContain('fill:#ff0000');
    expect(withClass(all, 'oak-cast-out')).toHaveLength(1);
  });

  it('keeps the band of a title with its size when the corners of its table move, so its gradient is the same', async () => {
    const { all, svg } = await drawn({ type: 'class', edges: undefined, nodes: undefined, relations: [], motions: { m: { durationMs: 1000, frames: [{ at: 50, radius: 30 }] } }, classes: [{ id: 'a', label: 'A', attributes: ['+id: int'], motion: 'm', fill: '#fde8e8', fillTo: '#c33c00' }] });
    const node = box(all, 'a');
    const [band] = inside(node, 'cls-head');
    expect(Number(attributeOf(band ?? readMarkup(''), 'height'))).toBeLessThan(Number(attributeOf(node, 'data-h')));
    const id = /url\(#([^)]+)\)/.exec(attributeOf(band ?? readMarkup(''), 'clip-path') ?? '')?.[1];
    const cut = all.find((el) => el.name === 'clipPath' && attributeOf(el, 'id') === id);
    const [table] = [...elementsIn(cut ?? readMarkup(''))];
    expect(attributeOf(table ?? readMarkup(''), 'height')).toBe(attributeOf(node, 'data-h'));
    expect(framesOf(svg, table)).toContain('rx:24px');
  });

  it('keeps the text of a free text in the colour of its shape', async () => {
    const { all, svg } = await drawn({ ...acting({ do: 'set', on: 's', look: { color: '#aa2200' } }), shapes: [{ id: 's', kind: 'text', x: 0, y: 200, width: 100, height: 50, fill: true, color: 'green', text: 'T' }] });
    expect(framesOf(svg, withClass(all, 'sh-t')[0])).toBe('');
  });

  it('keeps the text of a free shape dark over a light colour in any theme', async () => {
    const { all, svg } = await drawn({ ...acting({ do: 'set', on: 's', look: { color: '#aa2200' } }), shapes: [{ id: 's', kind: 'ellipse', x: 0, y: 200, width: 100, height: 50, fill: true, color: 'green', text: 'T' }] });
    expect(framesOf(svg, withClass(all, 'sh-t')[0])).toBe('');
    expect(framesOf(svg, withClass(all, 'oak-ground')[0])).toContain('--ink:#1E1A16');
    expect(svg).toContain(GROUND_RULE);
  });
});

/** The last value of a property that an element plays, or undefined when nothing moves it. */
const lastOf = (svg: string, el: MarkupElement | undefined, property: string): string | undefined => [...framesOf(svg, el).matchAll(new RegExp(`[{;]${property}:([^;}]+)`, 'g'))].at(-1)?.[1];
const firstOf = (svg: string, el: MarkupElement | undefined, property: string): string | undefined => new RegExp(`[{;]${property}:([^;}]+)`).exec(framesOf(svg, el))?.[1];
const changed = (look: Piece): Piece => ({ animate: { preset: 'scene', loop: false, steps: [{ holdMs: 2000, actions: [{ do: 'set', on: 'a', look }] }] } });
const ARCH: Piece = { type: 'architecture', format: 2 };
const STATES: Piece = { type: 'state', nodes: undefined, edges: undefined, transitions: [] };
const WHITE_TILE = 'rgba(255, 255, 255, .14)';

describe('what is over the background of a box that changes', () => {
  const tiled = (tile: string, look: Piece, change: Piece): Promise<string | undefined>[] =>
    [{ ...changed(change), nodes: [{ id: 'a', title: 'A', icon: 'db', ...look }] }, { motions: { m: { durationMs: 1000, frames: [{ at: 0, ...change }, { at: 100, ...change }] } }, nodes: [{ id: 'a', title: 'A', icon: 'db', motion: 'm', ...look }] }].map(async (doc) => {
      const { all, svg } = await drawn({ ...ARCH, ...doc });
      return lastOf(svg, inside(box(all, 'a'), tile)[0], 'fill');
    });

  it('lets the dark through the tile of its icon, by a step and by an own animation', async () => {
    expect(await Promise.all(tiled('ic-tile', {}, { fill: '#2e7d4f' }))).toEqual([WHITE_TILE, WHITE_TILE]);
    expect(await Promise.all(tiled('ic-tile-ext', { variant: 'ext' }, { fill: '#2e7d4f' }))).toEqual([WHITE_TILE, WHITE_TILE]);
  });

  it('brings the tile and the icon of the theme back over a light colour', async () => {
    const { all, svg } = await drawn({ ...ARCH, ...changed({ fill: '#fde8e8' }), nodes: [{ id: 'a', title: 'A', icon: 'db', fill: '#123456' }] });
    const [tile] = inside(box(all, 'a'), 'ic-tile');
    expect([firstOf(svg, tile, 'fill'), lastOf(svg, tile, 'fill')]).toEqual([WHITE_TILE, 'var(--tile)']);
    expect(lastOf(svg, inside(box(all, 'a'), 'ic')[0], 'color')).toBe('var(--blue)');
  });

  it('leaves the white tile of a logo as it is', async () => {
    const { all, svg } = await drawn({ ...ARCH, ...changed({ fill: '#2e7d4f' }), iconColor: 'brand', nodes: [{ id: 'a', title: 'A', tech: 'postgres' }] });
    const [tile] = inside(box(all, 'a'), 'ic-tile-logo');
    expect(tile).toBeDefined();
    expect(framesOf(svg, tile)).toBe('');
  });

  it('follows the background and not the colour of the text that somebody chose', async () => {
    const { all, svg } = await drawn({ ...ARCH, ...changed({ fill: '#2e7d4f' }), nodes: [{ id: 'a', title: 'A', icon: 'db', textColor: '#ffff00' }] });
    expect(framesOf(svg, inside(box(all, 'a'), 't-title')[0])).toBe('');
    expect(lastOf(svg, inside(box(all, 'a'), 'ic-tile')[0], 'fill')).toBe(WHITE_TILE);
  });

  it('writes the words of a state in white too', async () => {
    const { all, svg } = await drawn({ ...STATES, ...changed({ fill: '#2e7d4f' }), states: [{ id: 'a', label: 'A', entry: 'algo' }] });
    expect(lastOf(svg, inside(box(all, 'a'), 'sm-kw')[0], 'fill')).toBe('#ffffff');
  });

  it('is what the drawing of each kind of box does with that background', async () => {
    const last = async (doc: Piece, name: string): Promise<string | undefined> => {
      const { all, svg } = await drawn(doc);
      return lastOf(svg, inside(box(all, 'a'), name)[0], 'fill');
    };
    const dark = changed({ fill: '#123456' });
    const twoDark = changed({ fill: '#123456', fillTo: '#331100' });
    const er = (more: Piece): Piece => ({ type: 'er', nodes: undefined, edges: undefined, relations: [], entities: [{ id: 'a', label: 'A', kind: 'attribute' }], ...more });
    expect(await last(er(dark), 't-lbl')).toBeUndefined();
    expect(await last(er(twoDark), 't-lbl')).toBe('#ffffff');
    const pin = { nodes: [{ id: 'a', label: 'A', kind: 'pin' }] };
    expect(await last({ ...pin, ...twoDark }, 't-lbl')).toBeUndefined();
    expect(await last({ ...ARCH, ...twoDark, nodes: [{ id: 'a', title: 'A', icon: 'db' }] }, 'ic-tile')).toBe(WHITE_TILE);
    const c4 = { ...ARCH, nodes: [{ id: 'a', kind: 'system', title: 'A' }] };
    expect(await last({ ...c4, ...changed({ fill: '#fde8e8' }) }, 'c4-title')).toBeUndefined();
    expect(await last({ ...c4, ...changed({ fill: '#fde8e8', fillTo: '#ffffff' }) }, 'c4-title')).toBe('#1e1a16');
  });

  it('has the inks of the light theme on a light colour, and nothing for them on the others', async () => {
    const light = await drawn({ ...changed({ fill: '#fde8e8' }), nodes: [{ id: 'a', label: 'A' }] });
    const [ground] = inside(box(light.all, 'a'), 'oak-ground');
    expect([firstOf(light.svg, ground, '--ink'), lastOf(light.svg, ground, '--ink')]).toEqual(['#F6F3EF', '#1E1A16']);
    expect(light.svg).toContain(GROUND_RULE);
    const { all, svg } = await drawn({ ...changed({ fill: '#123456' }), nodes: [{ id: 'a', label: 'A' }] });
    expect(withClass(all, 'oak-ground')).toHaveLength(0);
    expect(svg).not.toContain(GROUND_RULE);
  });
});

describe('the parts of a figure', () => {
  it('leaves the band of the title of a state with others inside, by a step and by an own animation', async () => {
    const state = (look: Piece): Piece => ({ ...STATES, states: [{ id: 'a', label: 'A', states: [{ id: 'b', label: 'B' }], ...look }] });
    const [byStep, byItself] = [await drawn({ ...state({}), ...changed({ fill: 'red', stroke: '#00aa44' }) }), await drawn({ ...state({ motion: 'm' }), motions: { m: { durationMs: 1000, frames: [{ at: 50, fill: 'red' }] } } })];
    for (const { all, svg } of [byStep, byItself]) {
      const [under, outline] = withClass(all, 'sm-comp');
      expect(lastOf(svg, under, 'fill')).toBeDefined();
      expect(hasClass(outline ?? readMarkup(''), 'sm-outline')).toBe(true);
      expect(lastOf(svg, outline, 'fill')).toBeUndefined();
    }
    expect(lastOf(byStep.svg, withClass(byStep.all, 'sm-outline')[0], 'stroke')).toBe('#00aa44');
  });

  const widths = async (doc: JsonObject, name: string): Promise<(string | undefined)[]> => {
    const { all, svg } = await drawn({ ...doc, ...changed({ weight: 4 }) });
    const [el] = inside(box(all, 'a'), name);
    return [firstOf(svg, el, 'stroke-width'), lastOf(svg, el, 'stroke-width')];
  };
  it('gives the width of the border to its lines, which start with theirs', async () => {
    expect(await widths({ nodes: [{ id: 'a', label: 'A', kind: 'database' }] }, 'oak-detail')).toEqual(['1', '4']);
    expect(await widths({ type: 'architecture', nodes: [{ id: 'a', title: 'A', kind: 'mobile' }] }, 'c4-detail')).toEqual(['1.5', '4']);
    expect(await widths({ type: 'architecture', nodes: [{ id: 'a', title: 'A', kind: 'mobile' }] }, 'c4-light')).toEqual(['1', '4']);
  });

  it('gives the colour of the border to its solids, which start without a line', async () => {
    for (const [look, first] of [[{}, 'none'], [{ stroke: '#112233' }, '#112233']] as const) {
      const { all, svg } = await drawn({ ...STATES, ...changed({ stroke: '#00aa44' }), states: [{ id: 'a', label: 'A', kind: 'deep-history', ...look }] });
      const [letter] = inside(box(all, 'a'), 'oak-glyph');
      expect([firstOf(svg, letter, 'stroke'), lastOf(svg, letter, 'stroke')]).toEqual([first, '#00aa44']);
    }
  });

  it('rounds what goes along its corners, and not a figure that has none', async () => {
    const rounded = async (doc: Piece, name: string): Promise<string | undefined> => {
      const { all, svg } = await drawn({ ...doc, ...changed({ radius: 20 }) });
      return lastOf(svg, inside(box(all, 'a'), name)[0], 'rx');
    };
    expect(await rounded({ nodes: [{ id: 'a', label: 'A', kind: 'bpmn-call' }] }, 'oak-detail')).toBe('18px');
    expect(await rounded({ nodes: [{ id: 'a', kind: 'fork' }] }, 'bar')).toBeUndefined();
    const { all } = await drawn({ ...ARCH, ...changed({ radius: 20 }), nodes: [{ id: 'a', kind: 'webapp', title: 'A' }] });
    expect(attributeOf(inside(box(all, 'a'), 'oak-shade')[0] ?? readMarkup(''), 'clip-path')).toMatch(/^url\(#oaks-d/);
    const group = await drawn({ ...STATES, ...changed({ radius: 20 }), states: [{ id: 'a', label: 'A', states: [{ id: 'b', label: 'B' }] }] });
    const outlines = withClass(group.all, 'sm-comp');
    expect(outlines.map((el) => [firstOf(group.svg, el, 'rx'), lastOf(group.svg, el, 'rx')])).toEqual([['12px', '20px'], ['12px', '20px']]);
    expect(attributeOf(withClass(group.all, 'sm-band')[0] ?? readMarkup(''), 'clip-path')).toMatch(/^url\(#oaks-d/);
  });

  it('dashes only the outline of a free shape', async () => {
    const { all, svg } = await drawn({ ...acting({ do: 'set', on: 's', look: { line: 'dashed' } }), shapes: [{ id: 's', kind: 'person', x: 0, y: 200, width: 100, height: 100 }] });
    const dashed = withClass(all, 'sh-body').map((el) => [/ data-body[\s/>]/.test(el.open), lastOf(svg, el, 'stroke-dasharray') !== undefined]);
    expect(dashed.length).toBeGreaterThan(1);
    for (const [isOutline, moves] of dashed) expect(moves).toBe(isOutline);
  });
});

describe('the print theme', () => {
  it('keeps its thin lines, its small heads and its bands until something changes them', async () => {
    const { all, svg } = await drawn(acting({ do: 'set', on: 'a', look: { weight: 4 } }, { do: 'set', on: { from: 'a', to: 'b' }, look: { weight: 4 } }));
    expect(svg).toContain(PRINT_RULE);
    const [border] = inside(box(all, 'a'), 'act');
    const line = withClass(all, 'oak-edge').flatMap((group) => [...elementsIn(group)]).find(({ name }) => name === 'path');
    expect([border, line].map((el) => [firstOf(svg, el, 'stroke-width'), lastOf(svg, el, 'stroke-width')])).toEqual([['var(--oak-w,1.5)', '4'], ['var(--oak-w,1.4)', '4']]);
    expect(firstOf(svg, withClass(all, 'oak-head')[0], 'scale')).toBe('calc(var(--oak-w,1.4)/1.4)');
    const table = await drawn({ type: 'class', nodes: undefined, edges: undefined, relations: [], ...changed({ fill: '#00aa44' }), classes: [{ id: 'a', label: 'A', status: 'risk' }] });
    expect(firstOf(table.svg, inside(box(table.all, 'a'), 'cls-head')[0], 'fill')).toBe('var(--oak-risk,#B5123E)');
  });

  it('leaves alone a width that the file has', async () => {
    const { svg } = await drawn({ ...acting({ do: 'set', on: 'a', look: { weight: 4 } }, { do: 'set', on: { from: 'a', to: 'b' }, look: { weight: 4 } }), nodes: [{ id: 'a', label: 'A', weight: 2 }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b', weight: 2 }] });
    expect(svg).not.toContain('--oak-');
  });

  it('gives a head that only changes of colour the size of its line', async () => {
    const { all } = await drawn(acting({ do: 'set', on: { from: 'a', to: 'b' }, look: { color: '#00aa44' } }));
    const head = all.find((el) => el.name === 'marker' && attributeOf(el, 'id')?.startsWith('oaks-'));
    expect(head && attributeOf(head, 'markerUnits')).toBeUndefined();
  });
});

describe('the dashes', () => {
  const ON_LINE = { do: 'set', on: { from: 'a', to: 'b' }, delayMs: 500 };
  const dashes = async (doc: Piece, find: (all: readonly MarkupElement[]) => MarkupElement | undefined): Promise<string[]> => {
    const { all, svg } = await drawn(doc);
    const el = find(all);
    return ([firstOf, lastOf] as const).map((read) => `${read(svg, el, 'stroke-dasharray') ?? ''} ${read(svg, el, 'stroke-linecap') ?? ''}`);
  };

  it('of a box start as the ones of its class, and change as those of a still drawing', async () => {
    const ofBox = (look: Piece, own: Piece = { variant: 'ext' }): Promise<string[]> => dashes({ ...ARCH, ...acting({ do: 'set', on: 'a', look, delayMs: 500 }), nodes: [{ id: 'a', title: 'A', ...own }], edges: [] }, (all) => inside(box(all, 'a'), 'n-ext')[0] ?? inside(box(all, 'a'), 'n')[0]);
    expect(await ofBox({ line: 'dashed' })).toEqual(['2 2 butt', '6 4 round']);
    expect(await ofBox({ weight: 4 })).toEqual(['2 2 butt', '6 8 round']);
    expect(await ofBox({ line: 'dotted' })).toEqual(['2 2 butt', '0.1 3.6 round']);
    expect(await ofBox({ line: 'dashed', weight: 'thick' }, {})).toEqual(['none round', '6 4 round']);
  });

  it('of a connection keep those of its kind while it has no line of its own', async () => {
    const ofLine = (look: Piece, edge: Piece = {}): Promise<string[]> => dashes({ ...acting({ ...ON_LINE, look }), edges: [{ from: 'a', to: 'b', ...edge }] }, (all) => withClass(all, 'oak-edge').flatMap((group) => [...elementsIn(group)]).find(({ name }) => name === 'path'));
    expect(await ofLine({ line: 'dashed' })).toEqual(['none round', '6 4 round']);
    expect(await ofLine({ line: 'dashed', weight: 'thick' })).toEqual(['none round', '9 5 round']);
    expect(await ofLine({ weight: 4 }, { kind: 'ret' })).toEqual(['5 3 round', '6 8 round']);
    expect(await ofLine({ weight: 'thin' }, { kind: 'association', weight: 'thick' })).toEqual(['0.1 5.4 round', '0.1 3.6 round']);
  });
});

describe('a connection that changes', () => {
  it('has its own head with its colour, and the others keep the shared one', async () => {
    const { all, svg } = await drawn({ ...acting({ do: 'set', on: { from: 'a', to: 'b' }, look: { color: '#00aa44', weight: 4 } }), nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }] });
    const lines = withClass(all, 'oak-edge').map((group) => [...elementsIn(group)].find(({ name }) => name === 'path'));
    const id = /marker-end:url\(#([^)]+)\)/.exec(attributeOf(lines[0] ?? readMarkup(''), 'style') ?? '')?.[1];
    const head = all.find((el) => el.name === 'marker' && attributeOf(el, 'id') === id);
    expect(attributeOf(head ?? readMarkup(''), 'markerUnits')).toBe('userSpaceOnUse');
    expect(framesOf(svg, head)).toContain('color:#00aa44');
    expect(framesOf(svg, lines[0])).toContain('stroke-width:4');
    expect(attributeOf(lines[1] ?? readMarkup(''), 'style') ?? '').not.toContain('oaks-');
  });

  const headOf = (all: readonly MarkupElement[]): MarkupElement | undefined => all.find((el) => el.name === 'marker' && attributeOf(el, 'id')?.startsWith('oaks-'));

  it('has a head that grows with its line, except for a width by its name on the heads that have one size for them', async () => {
    const growth = async (weight: Piece['weight'], edge: Piece = {}): Promise<string | undefined> => {
      const { all, svg } = await drawn({ ...acting({ do: 'set', on: { from: 'a', to: 'b' }, look: { weight } }), edges: [{ from: 'a', to: 'b', ...edge }] });
      return lastOf(svg, inside(headOf(all), 'oak-head')[0], 'scale');
    };
    expect(await growth(5.6)).toBe('2');
    expect(await growth('thick')).toBe('1.309');
    expect(await growth(5.6, { end: 'diamond' })).toBe('2');
    expect(await growth('thick', { end: 'diamond' })).toBe('1');
  });

  it('has a head that starts in the colour of the drawing, also when its line has another one in a dark theme', async () => {
    const { all, svg } = await drawn({ ...AB, ...acting({ do: 'set', on: { from: 'a', to: 'b' }, look: { color: '#00aa44' } }) });
    expect([firstOf(svg, headOf(all), 'color'), lastOf(svg, headOf(all), 'color')]).toEqual(['#C33C00', '#00aa44']);
  });

  it('has the colour of the theme in a free arrow whose colour is one of the palette, line and head', async () => {
    const { all, svg } = await drawn({ ...acting({ do: 'set', on: 'f', look: { color: 'green' } }), shapes: [{ id: 'f', kind: 'arrow', x: 0, y: 200, x2: 100, y2: 200 }] });
    const line = withClass(all, 'sh-arrow')[0];
    expect([lastOf(svg, line, 'color'), lastOf(svg, headOf(all), 'color')]).toEqual(['var(--c-green)', 'var(--c-green)']);
  });

  it('is uncovered by a mask, so its dashes and its head stay', async () => {
    const { svg } = await drawn(acting({ do: 'show', on: [{ from: 'a', to: 'b' }], with: 'draw' }));
    expect(svg).toMatch(/<mask id="oaks-d\d+"[^>]*><path [^>]*pathLength="1"/);
    expect(svg).toContain('stroke-dashoffset:0');
  });

  it('fades with its texts, and with those of its ends', async () => {
    const spec = parseDiagram({ type: 'class', format: 2, classes: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], relations: [{ from: 'a', to: 'b', label: 'x', toCard: '*' }], animate: { preset: 'scene', steps: [{ actions: [{ do: 'set', on: { from: 'a', to: 'b' }, look: { opacity: 0.2 } }] }] } });
    const svg = applyMotion((await renderDiagram(spec)).svg, motionOptionsOf(spec, { hover: false }));
    const all = [...elementsIn(readMarkup(svg))];
    for (const name of ['oak-elabel', 'oak-ecard']) expect(framesOf(svg, inside(withClass(all, name)[0], 'oak-own')[0]), name).toContain('opacity:0.2');
  });
});

describe('the packets', () => {
  const send = (more: Piece = {}): Piece => ({ do: 'send', packet: 'p', path: ['a', 'b'], ...more });

  it('go between the lines and the boxes, and are hidden until their rules show them', async () => {
    const { all, svg, still } = await drawn(acting(send()));
    const order = all.filter((el) => ['oak-edge', 'oak-packets', 'oak-node'].some((name) => hasClass(el, name))).map((el) => classesOf(el)[0]);
    expect(order).toEqual(['oak-edge', 'oak-packets', 'oak-node', 'oak-node']);
    const [packet] = withClass(all, 'oak-packet');
    expect(attributeOf(packet ?? readMarkup(''), 'opacity')).toBe('0');
    expect(framesOf(svg, packet)).toMatch(/translate:[\d.]+px [\d.]+px/);
    expect(framesOf(svg, packet)).toContain('0%{opacity:0;');
    expect(svg).toContain('@media print{.oak-packets{display:none}}');
    expect(svg).not.toContain('offset-path');
    expect(still).not.toContain('oak-packet');
  });

  it('go when they arrive with the end of the round, unless it starts again', async () => {
    const only = async (loop: boolean): Promise<string> => {
      const { all, svg } = await drawn({ ...acting(), animate: { preset: 'scene', loop, steps: [{ actions: [send()] }] } });
      return framesOf(svg, withClass(all, 'oak-packet')[0]);
    };
    expect(await only(false)).toMatch(/opacity:1;[^}]*\}100%\{opacity:0\}$/);
    expect(await only(true)).toMatch(/100%\{opacity:1\}$/);
  });

  it('are followed by four smaller ones when they have a trail', async () => {
    expect(withClass((await drawn(acting(send({ packet: 'tail' })))).all, 'oak-packet')).toHaveLength(5);
  });

  it('have a trail that ends with the round, and one that always passes is there from the start', async () => {
    const late = await drawn(acting(send({ packet: 'tail', overMs: 1000, delayMs: 1000 })));
    const seen = withClass(late.all, 'oak-packet').map((el) => {
      const [name = ''] = classesOf(el).filter((one) => one.startsWith('oaks-'));
      const rule = new RegExp(`\\.${name}\\)\\{animation:([^}]*)`).exec(late.svg)?.[1] ?? '';
      const delay = Number(/linear ([\d.]+)ms/.exec(rule)?.[1]);
      const hidden = Number(/([\d.]+)%\{opacity:0\}$|([\d.]+)%\{opacity:0\}100%/.exec(framesOf(late.svg, el).split('|')[1] ?? '')?.slice(1).find(Boolean));
      return delay + (hidden / 100) * 2000;
    });
    expect(seen).toHaveLength(5);
    for (const end of seen) expect(end).toBeLessThanOrEqual(2000.1);
    const always = await drawn({ ...AB, edges: [{ from: 'a', to: 'b', carry: 'tail', every: 400 }], packets: { tail: { size: 12, trail: true } } });
    expect(always.svg).not.toMatch(/linear [\d.]+ms infinite both/);
  });

  it('that are many share their frames', async () => {
    const { all, svg } = await drawn(acting(send({ count: 5, everyMs: 100 })));
    expect(withClass(all, 'oak-packet')).toHaveLength(5);
    expect(svg.match(/@keyframes oaks-k/g)).toHaveLength(2);
  });

  it('that always pass start before the drawing, all along the line', async () => {
    const { all, svg } = await drawn({ ...AB, edges: [{ from: 'a', to: 'b', carry: 'p', every: 400, travel: 'both' }], packets: { p: { size: 12 } } });
    const [cargo] = withClass(all, 'oak-cargo');
    expect(attributeOf(cargo ?? readMarkup(''), 'data-index')).toBe('0');
    expect(inside(cargo, 'oak-packet').length).toBeGreaterThan(1);
    expect(svg).toMatch(/linear -400ms infinite both/);
  });
});

describe('a page', () => {
  it('plays the steps of a file only when they have actions', async () => {
    const steps = { ...oneBox({ scale: 1.2 }), animate: { preset: 'walkthrough', steps: [{ ids: ['a'], label: 'uno' }] } };
    const quiet = (await drawn(steps, true)).svg;
    expect(quiet).toContain('scale:1.2');
    expect(quiet).not.toContain('oak-cam');
    expect((await drawn(acting({ do: 'hide', on: ['a'] }), true)).svg).toContain('opacity:0');
  });

  it('with others has its own names and its own rules', async () => {
    const spec = parseDiagram({ type: 'flow', format: 2, edges: [], ...oneBox({ fill: '#112233' }, { fill: '#ffffff', fillTo: '#000000' }) });
    const rendered = await renderDiagram(spec);
    const page = (n: number) => ({ id: `s${n}`, name: `S${n}`, spec, rendered: { ...rendered, svg: applyMotion(rendered.svg, { ...pageMotionOf(spec), scope: `oak-p${n}` }) } });
    const html = pagesHtml('T', [page(1), page(2)]);
    const twice = (names: RegExp): string[] => [...html.matchAll(names)].map((m) => m[1] ?? '').filter((name, i, all) => name.startsWith('oak') && all.indexOf(name) !== i);
    expect(html).toMatch(/\sid="oaks-oak-p2-d\d+/);
    expect(twice(/\sid="([^"]+)"/g)).toEqual([]);
    expect(twice(/@keyframes (oak[sm]-[\w-]+)/g)).toEqual([]);
    for (const [, id = ''] of html.matchAll(/url\(#(oaks-[^)]+)\)/g)) expect(html).toContain(`id="${id}"`);
  });
});
