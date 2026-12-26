import { describe, expect, it } from 'vitest';
import type { ResolvedDoc } from '../model/look/resolve.js';
import type { JsonObject } from '../model/model.js';
import { applyMotion } from '../motion/apply.js';
import { attributeOf, elementsIn, hasClass, isElement, readMarkup, unescapeXml, writeMarkup, type MarkupElement } from '../motion/markup.js';
import { parseDiagram, renderDiagram } from '../render/index.js';
import { scenariosIn, startDataOf, tapsIn } from './content/given.js';
import type { ContentSource } from './content/types.js';
import { applyScene, buildScene, compileTap, readScene, sceneSourceOf } from './index.js';
import type { Action } from '../model/scene/data.js';

/* The new actions on a real drawing. */

const BASE: JsonObject = { type: 'flow', format: 2, nodes: [{ id: 'a', label: 'Web' }, { id: 'b', label: 'Pedidos' }, { id: 'c', label: 'C' }], edges: [{ from: 'a', to: 'b', label: 'x' }, { from: 'b', to: 'c' }] };
const drawing = (async () => (await renderDiagram(parseDiagram(BASE))).svg)();

const MORE: JsonObject = {
  motions: { squash: { durationMs: 800, frames: [{ at: 0, scaleX: 1 }, { at: 50, scaleX: 1.5, scaleY: 0.5 }, { at: 100, scaleX: 1, scaleY: 1 }], burst: 6 } },
  packets: { order: { label: 'POST <b>&"', color: '#0b4f59', fields: [{ name: '"><script>', value: '</text>' }, { name: 'token', value: 'S3CR3T', private: true }] } },
  datasets: { orders: { columns: [{ name: 'id', type: 'number' }], rows: [[1]] } },
};
/** Its definitions are read as they are written: these files name no styles. */
const asDoc = (doc: JsonObject): ResolvedDoc => doc as ResolvedDoc;
const docOf = (actions: readonly Action[], more: JsonObject = {}): ResolvedDoc => asDoc({ ...BASE, ...MORE, format: 3, animate: { preset: 'scene', steps: [{ actions: [...actions] as unknown as JsonObject[] }] }, ...more });

async function play(actions: readonly Action[], sources: readonly ContentSource[] = []): Promise<{ svg: string; all: MarkupElement[] }> {
  const source = sceneSourceOf(docOf(actions));
  if (!source) throw new Error('without a scene');
  const svg = applyMotion(await drawing, { spec: source.animate, scene: { ...source, data: { ...source.data, sources } }, hover: false });
  return { svg, all: [...elementsIn(readMarkup(svg))] };
}
const classed = (all: readonly MarkupElement[], name: string): MarkupElement[] => all.filter((el) => hasClass(el, name));
const textOf = (el: MarkupElement): string => el.children.map((child) => (isElement(child) ? textOf(child) : unescapeXml(child))).join('');
const reduced = (svg: string): string => svg.split('@media (prefers-reduced-motion: reduce){')[1] ?? '';

describe('texts that change', () => {
  it('stay in the drawing, hidden until their rules show them, as text', async () => {
    const { svg, all } = await play([{ do: 'write', on: 'a', part: 'title', text: '<img onerror=x>', with: 'flip' }]);
    const slots = classed(all, 'oak-slot');
    expect(slots).toHaveLength(1);
    expect(slots.map((el) => attributeOf(el, 'opacity'))).toEqual(['0']);
    expect(svg).not.toContain('<img');
    expect(textOf(slots[0] ?? readMarkup(''))).toContain('<img');
    expect(svg).toContain('transform-origin:0 ');
  });

  it('turn as many columns as digits, and end at the number', async () => {
    const { all, svg } = await play([{ do: 'count', on: 'b', from: 0, to: 408, with: 'wheel' }]);
    const wheels = classed(all, 'oak-wheel');
    expect(wheels.map((el) => textOf(el).at(-1))).toEqual(['4', '0', '8']);
    expect(svg).toContain('<clipPath id="oaks-d');
  });

  it('take the place of a text that is too long without going out of the box', async () => {
    const { all } = await play([{ do: 'write', on: 'c', part: 'title', text: 'palabra '.repeat(60), overMs: 0 }]);
    const [slot] = classed(all, 'oak-slot');
    expect(textOf(slot ?? readMarkup(''))).toMatch(/…$/);
    expect(slot?.children.length).toBeLessThan(5);
  });

  it('change at once for who asks for less motion', async () => {
    const { svg } = await play([{ do: 'count', on: 'b', from: 0, to: 1000 }]);
    const calm = reduced(svg);
    expect(calm).toContain('opacity:1');
    expect((calm.match(/animation:/g) ?? []).length).toBeLessThanOrEqual(2);
  });
});

describe('the camera', () => {
  it('moves everything but the rules inside its frame, and only cuts with less motion', async () => {
    const { svg, all } = await play([{ do: 'camera', to: 'b', zoom: 2, delayMs: 100 }]);
    const [shot] = classed(all, 'oak-shot');
    expect(classed([...elementsIn(shot ?? readMarkup(''))], 'oak-node')).toHaveLength(3);
    expect([...elementsIn(shot ?? readMarkup(''))].some(({ name }) => name === 'style')).toBe(false);
    expect(svg).toMatch(/transform:translate\(-?[\d.]+px,-?[\d.]+px\) scale\(2\)/);
    expect(reduced(svg)).toContain('step-end');
  });

  it('is the only one in a walkthrough', async () => {
    const source = sceneSourceOf(docOf([{ do: 'camera', to: 'b' }]));
    const svg = applyMotion(await drawing, { preset: 'walkthrough', ...(source ? { spec: source.animate, scene: source } : {}) });
    expect(svg).toContain('class="oak-shot');
    expect(svg).not.toContain('class="oak-cam"');
  });
});

describe('what a packet carries', () => {
  it('goes over the boxes, escaped and without the private value', async () => {
    const { svg, all } = await play([{ do: 'send', packet: 'order', path: ['a', 'b'], then: [{ do: 'data', packet: 'order', fields: { token: 'OTHER', password: 'NEW' } }] }]);
    expect(classed(all, 'oak-card')).toHaveLength(1);
    expect(svg).not.toMatch(/S3CR3T|OTHER|NEW|<script>/);
    expect(svg).toContain('•••');
    expect(svg.indexOf('class="oak-cards"')).toBeGreaterThan(svg.lastIndexOf('data-id="c"'));
    expect(classed(all, 'oak-card-at').map((el) => attributeOf(el, 'opacity'))).toEqual(['0']);
  });
});

describe('sides and sparks', () => {
  it('scales each side and throws its sparks from the piece', async () => {
    const { svg, all } = await play([{ do: 'play', motion: 'squash', on: 'a' }]);
    expect(svg).toContain('scale:1.5 0.5');
    expect(classed(all, 'oak-spark')).toHaveLength(6);
    expect(classed(all, 'oak-spark').every((el) => attributeOf(el, 'opacity') === '0')).toBe(true);
  });
});

describe('a drawing that follows the data', () => {
  const meter: ContentSource = {
    piece: 'a',
    slot: 'rows',
    reads: { data: ['orders'], metrics: ['cpu'] },
    draw: ({ rows, metric }) => `<rect class="fake" width="${metric('cpu') ?? 0}" height="${rows('orders')?.set.rows.length ?? 0}"/>`,
  };
  const actions: Action[] = [{ do: 'insert', data: 'orders', row: [2], delayMs: 100 }, { do: 'set', on: 'a', look: {}, metrics: { cpu: 50 }, delayMs: 600, overMs: 400 }];

  it('is drawn at each change next to its group, which goes away', async () => {
    const source = sceneSourceOf(docOf(actions));
    if (!source) throw new Error('without a scene');
    const slot = `<g data-slot="rows"><rect class="fake" width="0" height="1"/></g>`;
    const still = (await drawing).replace(/(<g [^>]*data-id="a"[^>]*>)/, `$1${slot}`);
    const svg = applyMotion(still, { spec: source.animate, scene: { ...source, data: { ...source.data, sources: [meter] } }, hover: false });
    const all = [...elementsIn(readMarkup(svg))];
    const sizes = classed(all, 'fake').map((el) => [attributeOf(el, 'width'), attributeOf(el, 'height')]);
    expect(sizes[0]).toEqual(['0', '1']);
    expect(sizes[1]).toEqual(['0', '2']);
    expect(sizes.at(-1)).toEqual(['50', '2']);
    expect(all.find((el) => attributeOf(el, 'data-slot') === 'rows')?.open).toMatch(/class="oaks-/);
  });

  it('leaves the drawing alone when the slot is not there', async () => {
    expect(classed((await play(actions, [meter])).all, 'fake')).toHaveLength(0);
  });
});

describe('a tap and a scenario', () => {
  it('are read from the diagram, and what is badly written is left out', () => {
    const tap = { on: 'a', hint: 'hand', actions: [{ do: 'write', on: 'a', text: 'x' }] };
    const doc = docOf([], { animate: {}, taps: [tap, { on: 3, actions: [] }, null, { on: 'b' }], scenarios: [{ id: 'x', expect: 503, steps: [{ actions: tap.actions }] }, { id: 'y' }] });
    expect(tapsIn(doc)).toEqual([tap]);
    expect(scenariosIn(doc)).toMatchObject([{ id: 'x', expect: 503 }]);
    expect(sceneSourceOf(doc)?.data?.writes).toBe(true);
  });

  it('plays a tap over the still drawing', async () => {
    const source = sceneSourceOf(docOf([], { animate: {}, taps: [{ on: 'a', actions: [{ do: 'write', on: 'a', text: 'x' }] }] }));
    if (!source) throw new Error('without a scene');
    const svg = await drawing;
    const [tap] = tapsIn(docOf([], { taps: [{ on: 'a', actions: [{ do: 'write', on: 'a', part: 'title', text: 'Tocado' }] }] }));
    if (!tap) throw new Error('without a tap');
    expect(applyScene(svg, compileTap(tap, { input: readScene(svg, source) }))).toContain('Tocado');
  });
});

describe('a file of format 2', () => {
  it('gives no data to its scene, and its drawing has none of the new layers', async () => {
    const doc = asDoc({ ...BASE, motions: { m: { durationMs: 500, frames: [{ at: 50, scale: 1.2 }] } }, lang: 'es', animate: { steps: [{ actions: [{ do: 'play', motion: 'm', on: 'a' }] }] } });
    expect(startDataOf(doc, [])).toBeUndefined();
    const source = sceneSourceOf(doc);
    expect(source).not.toHaveProperty('data');
    if (!source) throw new Error('without a scene');
    const svg = applyScene(await drawing, buildScene(await drawing, source, 'scene'));
    expect(svg).not.toMatch(/oak-(slot|shot|card|spark)|prefers-reduced-motion: reduce/);
    expect(writeMarkup(readMarkup(svg))).toBe(svg);
  });
});
