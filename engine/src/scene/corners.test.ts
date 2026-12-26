import { describe, expect, it } from 'vitest';
import type { JsonObject } from '../model/model.js';
import { FREE_SHAPE_KINDS } from '../model/kinds.js';
import { applyMotion } from '../motion/apply.js';
import { attributeOf, classesOf, elementsIn, hasClass, isElement, readMarkup, type MarkupElement } from '../motion/markup.js';
import { motionOptionsOf } from '../motion/options.js';
import { parseDiagram, renderDiagram } from '../render/index.js';
import { bodyParts, Parts } from './parts.js';

/* A radius that moves ends in the same corner that the still drawing has with that radius. */

const FIXED = { w: 200, h: 110 };
const box = (type: string, list: string, element: JsonObject, more: JsonObject = {}): JsonObject => ({ type, [list]: [{ id: 'a', ...element }], ...more });
const node = (element: JsonObject): JsonObject => box('flow', 'nodes', { label: 'A', ...FIXED, ...element }, { edges: [] });
const arch = (element: JsonObject): JsonObject => box('architecture', 'nodes', { title: 'A', ...FIXED, ...element }, { edges: [] });
const state = (element: JsonObject): JsonObject => box('state', 'states', { label: 'A', ...FIXED, ...element }, { transitions: [] });
const shape = (element: JsonObject, size: JsonObject = { width: 200, height: 110 }): JsonObject => ({ type: 'flow', nodes: [{ id: 'n' }], edges: [], shapes: [{ id: 'a', x: 0, y: 200, ...size, ...element }] });

const ROWS = [['A', 'B'], ['1', '2'], ['3', '4'], ['5', '6']];
/** Free shapes that can round their corners. */
const ROUNDED: readonly string[] = ['frame', 'swimlane', 'group-box', 'subject', 'expansion-region', 'activation', 'fragment', 'interaction-frame', 'container'];

const DOCS: readonly (readonly [name: string, doc: JsonObject])[] = [
  ['a box', node({})],
  ['a low box', node({ h: 40 })],
  ['a call', node({ kind: 'bpmn-call' })],
  ['a box of architecture', arch({})],
  ['a component', arch({ kind: 'component' })],
  ['a page', arch({ kind: 'webapp' })],
  ['a phone', arch({ kind: 'mobile', h: 240 })],
  ['a state', state({})],
  ['a state with rows', state({ entry: 'abrir' })],
  ['a state with others inside', { type: 'state', states: [{ id: 'a', label: 'A', states: [{ id: 'b', label: 'B' }] }], transitions: [] }],
  ['a table of er', box('er', 'entities', { label: 'A', ...FIXED, columns: [{ name: 'id', type: 'int' }] }, { relations: [] })],
  ['a weak entity', box('er', 'entities', { label: 'A', kind: 'weak-entity', ...FIXED }, { relations: [] })],
  ['a class', box('class', 'classes', { label: 'A', ...FIXED, attributes: ['+id: int'] }, { relations: [] })],
  ['a rectangle', shape({ kind: 'rect' })],
  ...FREE_SHAPE_KINDS.filter((kind) => ROUNDED.includes(kind)).map((kind) => [`a ${kind}`, shape({ kind })] as const),
  ['a table', shape({ kind: 'table', rows: ROWS })],
  ['a table with low rows at its ends', shape({ kind: 'table', rows: ROWS, rowHeights: [1, 3, 3, 1.2] })],
  ['a table with one row', shape({ kind: 'table', rows: [['A']] }, { width: 200, height: 30 })],
  ['a list', shape({ kind: 'list', rows: [['A'], ['B'], ['C']] })],
  ['a list with a low end', shape({ kind: 'list', header: true, rows: [['A'], ['B'], ['C']] }, { width: 200, height: 78 })],
];

/** The rectangles of a drawing that follow its corners. */
const roundedIn = (svg: string): MarkupElement[] => {
  const drawing = readMarkup(svg).children.filter(isElement).find(({ name }) => name === 'svg');
  const parts = drawing && new Parts(drawing);
  const group = parts?.box('node', 'a') ?? parts?.box('shape', 'a');
  if (!group) return [];
  const { corners, inner } = bodyParts(group);
  return [...corners, ...inner];
};
/** The last value of a property of what moves. */
function endOf(svg: string, el: MarkupElement | undefined): string | undefined {
  const rule = (el ? classesOf(el) : []).map((name) => new RegExp(`:is\\(#oak,\\.${name}\\)\\{animation:(oaks-k\\d+)`).exec(svg)?.[1]).find((name) => name !== undefined);
  const frames = rule && new RegExp(`@keyframes ${rule}\\{((?:[^{}]*\\{[^{}]*\\})*)\\}`).exec(svg)?.[1];
  return frames ? [...frames.matchAll(/rx:([^;}]+)/g)].at(-1)?.[1] : undefined;
}
const movedTo = async (doc: JsonObject, radius: number): Promise<string> => {
  const spec = parseDiagram({ format: 2, ...doc, animate: { preset: 'scene', steps: [{ holdMs: 1000, actions: [{ do: 'set', on: 'a', look: { radius } }] }] } });
  return applyMotion((await renderDiagram(spec)).svg, motionOptionsOf(spec, { hover: false }));
};
const firstWith = (doc: JsonObject, look: JsonObject): JsonObject =>
  Object.fromEntries(Object.entries(doc).map(([key, value]) => [key, Array.isArray(value) ? value.map((item) => (typeof item === 'object' && item !== null && !Array.isArray(item) && item.id === 'a' ? { ...item, ...look } : item)) : value]));

describe('the corner at the end of a `radius` that moves', () => {
  it.each(DOCS)('of %s is the one of the still drawing', async (_name, doc) => {
    for (const radius of [7, 20, 30, 64]) {
      const still = await renderDiagram(parseDiagram({ format: 2, ...firstWith(doc, { radius }) }));
      const svg = await movedTo(doc, radius);
      const drawn = roundedIn(still.svg).map((el) => `${attributeOf(el, 'rx') ?? 0}px`);
      expect(drawn.length, `${radius}`).toBeGreaterThan(0);
      expect(roundedIn(svg).map((el) => endOf(svg, el)), `${radius}`).toEqual(drawn);
    }
  });

  it.each([
    ['a box', node({ shadow: 'hard', shadowColor: '#c33c00' })],
    ['a rectangle', shape({ kind: 'rect', shadow: 'deep', shadowColor: '#c33c00' })],
  ])('of %s is also the one of its shadow, which stays still', async (_name, doc) => {
    const svg = await movedTo(doc, 30);
    const cast = [...elementsIn(readMarkup(svg))].find((el) => hasClass(el, 'oak-cast'));
    const copies = cast ? [...elementsIn(cast)].filter((el) => el.name === 'rect' && !hasClass(el, 'oak-cast-room')) : [];
    expect(copies.length).toBeGreaterThan(0);
    for (const el of copies) expect(endOf(svg, el)).toBe('30px');
  });

  it('of a table cuts the band of its first row', async () => {
    for (const radius of [undefined, 10]) {
      const svg = await movedTo(shape({ kind: 'table', header: true, rows: ROWS, ...(radius === undefined ? {} : { radius }) }), 15);
      const drawing = readMarkup(svg);
      const band = [...elementsIn(drawing)].find((el) => hasClass(el, 'sh-band'));
      const cut = /#([^)]+)/.exec((band && attributeOf(band, 'clip-path')) ?? '')?.[1];
      const corner = [...elementsIn(drawing)].find((el) => el.name === 'clipPath' && attributeOf(el, 'id') === cut)?.children.filter(isElement)[0];
      expect(endOf(svg, corner), String(radius)).toBe('15px');
    }
  });
});
