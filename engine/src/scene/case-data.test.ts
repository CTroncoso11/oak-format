import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { isObject, type JsonObject } from '../model/model.js';
import { applyMotion } from '../motion/apply.js';
import { attributeOf, elementsIn, hasClass, isElement, readMarkup, unescapeXml, type MarkupElement } from '../motion/markup.js';
import { motionOptionsOf, pageMotionOf } from '../motion/options.js';
import { asCase, Programs } from '../player/programs.js';
import { parseDiagram, renderDiagram } from '../render/index.js';
import type { DiagramSpec } from '../types.js';
import { buildScene, sceneSourceOf, scenariosIn, type Scene } from './index.js';

/* The data of a case on a real drawing. */

const BASE = `architecture right format 3
packet p "POST" [shape: pill, size: 20]
api "API"
base "Pedidos"
api -> base
`;
const CASE = `scenario s "S"
  data stock: 3, reservas: 12 [on: base]
  data token: S3CR3T [on: api]
  data total: 46 [travels: true]
  data moneda: CLP
  step : "Compra"
    send p api -> base [over: 1s]
      value stock 2
        value token OTRO
    value total 54 [delay: 500ms]
`;

function specOf(more: string, id?: string): DiagramSpec {
  const { data, errors } = parseOak(BASE + more);
  expect(errors).toEqual([]);
  if (!isObject(data)) throw new Error('not an object');
  return parseDiagram(id === undefined ? data : asCase(data, id));
}
async function sceneOf(more: string): Promise<{ scene: Scene; still: string; svg: string }> {
  const spec = specOf(more, 's');
  const { svg: still } = await renderDiagram(spec);
  const source = sceneSourceOf(spec);
  if (!source) throw new Error('without a scene');
  return { scene: buildScene(still, source, 'scene'), still, svg: applyMotion(still, pageMotionOf(spec)) };
}
const classed = (svg: string, name: string): MarkupElement[] => [...elementsIn(readMarkup(svg))].filter((el) => hasClass(el, name));
const textOf = (el: MarkupElement): string => el.children.map((child) => (isElement(child) ? textOf(child) : unescapeXml(child))).join('');
const pieceOf = (svg: string, id: string): MarkupElement => classed(svg, 'oak-node').find((el) => attributeOf(el, 'data-id') === id) ?? readMarkup('');
const tagsOf = (svg: string, id: string): string[] => [...elementsIn(pieceOf(svg, id))].filter((el) => hasClass(el, 'oak-tag')).map(textOf);
const ORANGE = 'fill:#c33c00';
const GREEN = 'fill:#1f4d3a';

describe('a datum on a box', () => {
  it('is not covered by the boxes that are drawn after its own', async () => {
    const { still, svg } = await sceneOf(`scenario s "S"
  data token: abc [on: api]
  step : "Compra"
    value token otra
`);
    const order = (drawn: string): (string | undefined)[] => classed(drawn, 'oak-node').map((el) => attributeOf(el, 'data-id'));
    expect(order(still)).toEqual(['api', 'base']);
    expect(order(svg)).toEqual(['base', 'api']);
  });

  it('is there from the first instant, over its lower edge and beside the others', async () => {
    const { scene, svg } = await sceneOf(CASE);
    expect(tagsOf(svg, 'base')).toEqual(['stock 3', 'reservas 12']);
    const box = scene.pieces.find(({ ref }) => ref.in === 'node' && ref.id === 'base')?.box;
    const [stock, holds] = scene.tags?.map((tag) => tag.box) ?? [];
    if (!box || !stock || !holds) throw new Error('without tags');
    expect(stock.y + stock.height / 2).toBe(box.y + box.height);
    expect(holds.y).toBe(stock.y);
    expect(holds.x).toBeGreaterThan(stock.x + stock.width);
    expect(classed(svg, 'oak-tag').every((el) => attributeOf(el, 'opacity') === undefined || el.open.includes('oak-trip'))).toBe(true);
  });

  it('changes its value and its colour with `value`, which takes 400 ms', async () => {
    const { scene, svg } = await sceneOf(CASE);
    const [change] = scene.contents ?? [];
    expect(change?.frames).toMatchObject([{ atMs: 1000, overMs: 400, enter: 'over' }]);
    const slots = [...elementsIn(pieceOf(svg, 'base'))].filter((el) => hasClass(el, 'oak-slot'));
    expect(slots.map(textOf)).toEqual(['stock 2']);
    expect(slots[0]?.children.some((el) => isElement(el) && el.open.includes(ORANGE))).toBe(true);
    expect(svg).toContain(GREEN);
  });

  it('changes at once for who asks for less motion', async () => {
    const { svg } = await sceneOf(CASE);
    const calm = svg.split('@media (prefers-reduced-motion: reduce){')[1]?.split('</style>')[0] ?? '';
    expect(calm).toContain('opacity:1');
    expect(calm).not.toContain('translate');
  });

  it('never shows a private value', async () => {
    const { svg } = await sceneOf(CASE);
    expect(tagsOf(svg, 'api')).toEqual(['token •••']);
    expect(svg).not.toMatch(/S3CR3T|OTRO/);
  });

  it('is drawn also when nothing moves', async () => {
    const { svg } = await sceneOf('scenario s\n  data stock: 3 [on: base]\n  step : "Nada"\n');
    expect(tagsOf(svg, 'base')).toEqual(['stock 3']);
  });

  it('goes to another row when it does not fit, and the frame grows with it', async () => {
    const { scene } = await sceneOf('scenario s\n  data uno: 11111111, dos: 22222222, tres: 33333333, cuatro: 44444444 [on: base]\n  step\n    value uno 1\n');
    const rows = new Set(scene.tags?.map(({ box }) => box.y));
    expect(rows.size).toBeGreaterThan(1);
    for (const { box } of scene.tags ?? []) expect(box.y + box.height).toBeLessThanOrEqual(scene.bounds.y + scene.bounds.height);
  });

  it('keeps its colours and its text when the box changes', async () => {
    const { svg } = await sceneOf('scenario s\n  data stock: 3 [on: base]\n  step\n    set base [fill: "#112233", textColor: red, scale: 1.4]\n    write base "Listo" [on: title]\n');
    const tag = [...elementsIn(pieceOf(svg, 'base'))].find((el) => hasClass(el, 'oak-tag')) ?? readMarkup('');
    expect([...elementsIn(tag)].every((el) => attributeOf(el, 'class') === undefined)).toBe(true);
    expect(tagsOf(svg, 'base')).toEqual(['stock 3']);
  });

  it('escapes and cuts what it says', async () => {
    const { svg } = await sceneOf(`scenario s\n  data x: "<b>&", largo: "${'a'.repeat(80)}" [on: base]\n  step\n    value x "</text><script>"\n`);
    expect(svg).not.toMatch(/<script>|<b>/);
    expect(tagsOf(svg, 'base')).toEqual(['x <b>&', `largo ${'a'.repeat(27)}…`]);
  });

  it('is under the text of a figure that has it below', async () => {
    const { data } = parseOak('flow format 3\na "Inicio" [kind: start]\nb "B"\na -> b\nscenario s\n  data n: 1 [on: a]\n  step\n    value n 2\n');
    if (!isObject(data)) throw new Error('not an object');
    const spec = parseDiagram(asCase(data, 's'));
    const { svg } = await renderDiagram(spec);
    const source = sceneSourceOf(spec);
    const tag = source && buildScene(svg, source, 'scene').tags?.[0];
    const name = [...elementsIn(pieceOf(svg, 'a'))].find((el) => el.name === 'text');
    expect(tag?.box.y).toBeGreaterThan(Number(name && attributeOf(name, 'y')));
  });

  it('leaves out a piece that is not there, and notes a datum that is not there', async () => {
    const { scene } = await sceneOf('scenario s\n  data stock: 3 [on: nadie]\n  step\n    value stok 2\n    value stock 3\n');
    expect(scene.tags).toBeUndefined();
    expect(scene.contents).toBeUndefined();
    expect(scene.warnings.map(({ path }) => path.join('.'))).toEqual(['animate.steps.0.actions.0.data']);
  });
});

describe('a datum that travels', () => {
  it('goes over the packet with the value of each instant', async () => {
    const { scene, svg } = await sceneOf(CASE);
    const [tag] = scene.trips[0]?.tags ?? [];
    expect(tag?.looks.map(({ atMs, svg: look }) => [atMs, textOf(readMarkup(look)), look.includes(ORANGE)])).toEqual([[0, 'total 46', false], [500, 'total 54', true]]);
    expect(tag && tag.box.y + tag.box.height).toBeLessThan(-10);
    expect(classed(svg, 'oak-trip-tag').map((el) => attributeOf(el, 'opacity'))).toEqual(['0']);
    expect(svg.indexOf('class="oak-trip-tags"')).toBeGreaterThan(svg.lastIndexOf('data-id="base"'));
    expect(scene.bounds.y).toBeLessThanOrEqual(Math.min(...(scene.trips[0]?.way.map(({ y }) => y) ?? [])) + (tag?.box.y ?? 0));
  });
});

describe('every way to play a case', () => {
  it('asCase keeps the data, and a case without them stays as before', () => {
    const { animate } = specOf(CASE, 's');
    expect(animate).toMatchObject({ preset: 'scene', loop: false, data: { stock: 3 }, seen: { stock: { on: 'base' }, total: { travels: true } } });
    expect(Object.keys(specOf('scenario s\n  step api\n', 's').animate ?? {})).toEqual(['preset', 'loop', 'steps']);
    expect(scenariosIn(JSON.parse(JSON.stringify(specOf(CASE))))).toMatchObject([{ id: 's', data: { moneda: 'CLP' }, seen: { stock: { on: 'base' } } }]);
  });

  it('a file cannot give data to its animation: they are nothing, as in the versions that did not know them', async () => {
    const animate = { preset: 'walkthrough', steps: [{ ids: ['api'] }] };
    const { data: read } = parseOak(BASE + CASE);
    if (!isObject(read)) throw new Error('not an object');
    const of = async (diagram: JsonObject): Promise<string> => {
      const spec = parseDiagram(diagram);
      const { svg } = await renderDiagram(spec);
      return applyMotion(svg, motionOptionsOf(spec, { hover: false })) + new Programs(svg, JSON.parse(JSON.stringify(spec))).animation('scene').svg;
    };
    const { scenarios: _scenarios, ...alone } = read;
    for (const file of [alone, read]) {
      const before = await of({ ...file, animate });
      for (const extra of <JsonObject[]>[{ data: 'mal' }, { data: { a: 1 }, seen: 'mal' }, { data: { stock: 3 }, seen: { stock: { on: 'base' } } }]) expect(await of({ ...file, animate: { ...animate, ...extra } })).toBe(before);
    }
  });

  it('a tap goes on from the data of the case', async () => {
    const spec = specOf(`${CASE}on tap api\n  value stock 1\n  send p api -> base\n`);
    const { svg } = await renderDiagram(spec);
    const programs = new Programs(svg, JSON.parse(JSON.stringify(spec)));
    const [found] = programs.cases;
    const [tap] = programs.taps;
    if (!found || !tap) throw new Error('without a case or a tap');
    const played = programs.scenario(found);
    expect(tagsOf(played.svg, 'base')).toEqual(['stock 3', 'reservas 12']);
    const after = programs.tap(tap, played.at(played.timeline.totalMs));
    expect(tagsOf(after?.svg ?? '', 'base')).toEqual(['stock 2', 'reservas 12']);
    expect(after?.svg).toContain('>stock 1<');
    expect(after?.svg).toContain('>total 54<');
    const again = programs.tap(tap, after?.at(0));
    expect(tagsOf(again?.svg ?? '', 'base')).toEqual(['stock 1', 'reservas 12']);
    expect(tagsOf(programs.tap(tap, undefined)?.svg ?? '', 'base')).toEqual([]);
  });

  it('the still drawing has no tags, and its frame has the room for them', async () => {
    const { svg, height } = await renderDiagram(specOf(CASE));
    const { height: before } = await renderDiagram(specOf(''));
    expect(svg).not.toContain('oak-tag');
    expect(height).toBeGreaterThan(before);
  });
});
