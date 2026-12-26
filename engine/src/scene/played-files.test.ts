import { describe, expect, it } from 'vitest';
import { parseOak } from '../dsl/index.js';
import { isObject, type JsonObject } from '../model/model.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';
import type { DiagramSpec } from '../types.js';
import { viewBoxOf } from '../svg.js';
import { viewAt } from './camera.js';
import { contentAt } from './content/moments.js';
import { applyScene, buildScene, compileTap, readScene, sceneSourceOf, stateOfRound, tapsIn, type Scene, type SceneInput } from './index.js';

/* Whole files that a person can write, from their text to what is seen. */

interface Played {
  svg: string;
  scene: Scene;
  input: SceneInput;
  spec: DiagramSpec & JsonObject;
}

async function play(body: string): Promise<Played> {
  const { data, errors } = parseOak(`architecture right format 3\nlegend off\n${body}\n`);
  expect(errors).toEqual([]);
  const { spec } = readDiagram(data);
  const { svg } = await renderDiagram(spec);
  const source = sceneSourceOf(spec);
  if (!source || !isObject(spec)) throw new Error('no scene');
  return { svg, scene: buildScene(svg, source, 'scene'), input: readScene(svg, source, 'scene'), spec };
}
const written = (svg: string): string[] => [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((found) => found[1] ?? '');
/** What a slot shows over the rest at an instant; an empty list while it is as drawn. */
function seenAt({ contents = [], totalMs }: Scene, slot: string, atMs: number): string[] {
  const found = contents.find((one) => one.slot === slot);
  const content = found && contentAt(found, atMs, totalMs).at(-1)?.content;
  return content === undefined ? [] : 'svg' in content ? written(content.svg) : [content.text];
}

const ROWS = `dataset d "D"
  columns id number, producto text, total number
  row 1, Polera, 10
  row 2, Jeans, 20
  row 3, Gorro, 30`;

describe('a table and a chart of the same rows', () => {
  it('are at their new state when the action ends, also in the last step of a round', async () => {
    const { scene } = await play(`${ROWS}
packet p "P"
a "A"
b "B" [table: d, rows: 5]
a -> b
animate scene loop
  step
    send p a -> b [over: 500ms]
      update d 1 [total: 99]
  step
    update d 3 [total: 55]
    delete d 2`);
    expect(scene.totalMs).toBe(1300);
    expect(seenAt(scene, 'rows', 899)).toContain('99');
    const last = seenAt(scene, 'rows', 1299);
    expect(last).toContain('55');
    expect(last).not.toContain('Jeans');
  });

  it('change at once when the action takes no time', async () => {
    const { scene } = await play(`${ROWS}\nb "B" [table: d]\nanimate scene\n  step hold 1s\n    update d 1 [total: 99, over: 0ms]\n    delete d 2 [over: 0ms]`);
    const now = seenAt(scene, 'rows', 1);
    expect(now).toContain('99');
    expect(now).not.toContain('Jeans');
  });
});

describe('the card of a packet', () => {
  it.each([1, 2, 3, 4, 5, 6])('stays inside the drawing with %i fields', async (many) => {
    const fields = Array.from({ length: many }, (_, i) => `  campo${i}: "un valor cualquiera"`).join('\n');
    const { svg, input, scene, spec } = await play(`packet p "POST /pedidos" [open: arrive]\n  campo0: "un valor cualquiera"\npacket q "POST /cobros" [open: arrive]\n${fields}
a "Tienda"\nb "Caja"\nc "Correo"\na -> b\na -> c
on tap c\n  send q c -> a
animate scene\n  step\n    send p a -> b\n  step\n    send q b -> a`);
    const frame = viewBoxOf(svg);
    expect(scene.bounds).toEqual(frame);
    for (const tap of tapsIn(spec)) expect(compileTap(tap, { input }).bounds).toEqual(frame);
    for (const { way, card } of scene.trips) {
      const end = way.at(-1);
      if (!card || !end || !frame) throw new Error('no card');
      expect(end.x + card.x).toBeGreaterThanOrEqual(frame.x);
      expect(end.y + card.y).toBeGreaterThanOrEqual(frame.y);
      expect(end.x + card.x + card.width).toBeLessThanOrEqual(frame.x + frame.width);
      expect(end.y + card.y + card.height).toBeLessThanOrEqual(frame.y + frame.height);
    }
  });

  const cards = async (packet: string, more = ''): Promise<string> => {
    const { svg, scene } = await play(`${packet}\na "A"\nb "B"\na -> b\nanimate scene\n  step\n    send p a -> b\n${more}`);
    return applyScene(svg, scene);
  };

  it('says the type of its own body, and only what it has', async () => {
    const xml = await cards('packet p "POST /facturas" [open: arrive, headers, body: f]\n  folio: 1\nbody f xml [type: "application/soap+xml"] """\n<factura/>\n"""');
    expect(xml).toContain('Content-Type: application/soap+xml');
    expect(xml).not.toContain('Authorization');
    const json = await cards('packet p "POST /x" [open: arrive, headers]\n  token: "S3CR3T"');
    expect(json).toContain('Content-Type: application/json');
    expect(json).toContain('Authorization: Bearer •••');
    expect(json).not.toContain('S3CR3T');
    expect(await cards('packet p "GET /x" [open: arrive, headers]')).not.toContain('Content-Type');
  });

  it('never writes a private value: not by its name, nor after it went and came back', async () => {
    const svg = await cards(
      'packet p "Pedido" [open: always]\n  pin: "OLDPIN" [private]\n  password: "PASS1"',
      '      data p "T2" [pin: "NEWPIN", password: "PASS2"]\n      data p "T3" [pin: none]\n      data p "T4" [pin: "AGAINPIN"]\n        send p a -> b',
    );
    expect(svg).toContain('T4');
    expect(svg).not.toMatch(/PIN|PASS/);
  });
});

describe('the camera', () => {
  it.each(['camera a [zoom: 2, over: 800ms, ease: back]', 'camera follow p [zoom: 2, over: 800ms, ease: back]\n    send p a -> b [delay: 200ms]'])('never shows what is out of the drawing: %s', async (line) => {
    const { scene } = await play(`packet p "P"\nzone z "Zona"\n  a "A"\nb "B"\na -> b\nanimate scene loop\n  step\n    ${line}\n  step\n    camera all [over: 800ms, ease: back]\n  step\n    camera b [zoom: 3, over: 400ms, ease: back]`);
    const { x, y, width, height } = scene.bounds;
    for (let atMs = 0; atMs <= scene.totalMs; atMs += 10) {
      const view = viewAt(scene, atMs);
      expect(Math.min(view.x - x, view.y - y, x + width - view.x - view.width, y + height - view.y - view.height)).toBeGreaterThan(-0.01);
    }
  });
});

describe('a meter with a line', () => {
  it('keeps its last values when another tap starts', async () => {
    const { input, spec } = await play('api "API" [meter: cpu, meterAs: line, value: 10]\nb "B"\napi -> b\non tap api\n  set api [cpu: 80, over: 1s]\non tap b\n  set b [fill: "#ffeecc"]');
    const [first, second] = tapsIn(spec);
    if (!first || !second) throw new Error('no taps');
    const one = compileTap(first, { input });
    const two = compileTap(second, { input, start: one.end });
    const three = compileTap(second, { input, start: two.end });
    const lineOf = (scene: Scene, atMs: number): string => {
      const found = scene.contents?.find(({ slot }) => slot === 'meter');
      const content = found && contentAt(found, atMs, scene.totalMs).at(-1)?.content;
      return content && 'svg' in content ? content.svg : '';
    };
    expect(lineOf(one, one.totalMs)).toMatch(/<path/);
    expect(lineOf(two, 0)).toBe(lineOf(one, one.totalMs));
    expect(lineOf(three, 0)).toBe(lineOf(one, one.totalMs));
    expect(stateOfRound(input, 0).metrics).toMatchObject([{ value: 10, history: [10] }]);
  });
});

describe('with less motion', () => {
  it('a text that is typed and a number that counts go at once to their end', async () => {
    const { svg, scene } = await play('a "A"\nshape n text "x" @ 0,120\nshape m text "0" @ 200,120\nanimate scene\n  step hold 3s\n    write a "Hola" [with: type, over: 2s]\n    write n "Uno dos" [with: type]\n    count m 0 -> 4 [over: 2s]');
    const calm = applyScene(svg, scene).split('@media (prefers-reduced-motion: reduce){')[1] ?? '';
    const passing = (scene.contents ?? []).flatMap(({ frames }) => frames.filter(({ isPassing }) => isPassing));
    expect(passing.length).toBeGreaterThan(10);
    for (const { frames } of scene.contents ?? []) expect(frames.at(-1)?.calmAtMs).toBe(0);
    expect(calm.match(/animation:/g)?.length ?? 0).toBeLessThanOrEqual(6);
  });
});

describe('a connection that goes to a row of a box', () => {
  it('joins the box: packets go on it, and a trace takes its latency', async () => {
    const { scene, svg } = await play('c "C"\napi "API"\n  endpoint crear POST /p\nc -> api.crear [latency: 20ms]\ntrace "T"\n  c -> api\npacket x "x"\nanimate\n  step\n    send x c -> api\n    send x api -> c');
    expect(scene.warnings).toEqual([]);
    expect(scene.trips).toHaveLength(2);
    expect(svg).toContain('Total: 20 ms');
  });
});

describe('a subtitle that a step writes in a box with content', () => {
  it.each(['  endpoint a GET /pedidos', ''])('has room under the title', async (row) => {
    const { input, scene } = await play(`api "API" [meter: cpu, value: 3]\n${row}\nanimate\n  step hold 1s\n    write api "Pagado"`);
    const plain = await play(`api "API" [meter: cpu, value: 3]\n${row}\nanimate\n  step hold 1s\n    write api "Pagado" [on: title]`);
    expect((input.pieces[0]?.box.height ?? 0) - (plain.input.pieces[0]?.box.height ?? 0)).toBeGreaterThanOrEqual(10);
    expect(scene.contents?.[0]?.slot).toBe('subtitle');
  });
});
