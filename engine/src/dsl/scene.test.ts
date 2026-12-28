import { describe, expect, test } from 'vitest';
import { sceneTexts } from '../i18n/scene.js';
import { loadEditable } from '../editable-source.js';
import { ACTIONS_MAX, FRAMES_MAX } from '../model/limits.js';
import { FRAME_KEYS, SUDDEN_KEYS } from '../model/look/animated.js';
import { checkDiagram } from '../read-diagram.js';
import { parseOak, toOak } from './index.js';
import type { JsonObject } from './values.js';

const read = (text: string): JsonObject => {
  const r = parseOak(text);
  expect(r.errors, text).toEqual([]);
  return r.data as JsonObject;
};
const backAndForth = (data: JsonObject): string => {
  const text = toOak(data);
  expect(read(text)).toEqual(data);
  expect(toOak(read(text))).toBe(text);
  return text;
};
/** Everything wrong with a text, as `line: message`: what the reader says and what the check says, each on its line. */
function wrongs(text: string): string[] {
  const loaded = loadEditable(text, 'oak');
  const found = [...loaded.errors];
  try {
    checkDiagram(loaded.data);
  } catch (err) {
    found.push(...loaded.diagnose(err).filter(({ path }) => !loaded.errors.some((e) => e.path === path)));
  }
  return found.map(({ line, message }) => `${line}: ${message}`);
}
const wrongLines = (text: string): number[] => wrongs(text).map((w) => Number.parseInt(w, 10));

/** The example of the design. */
const SHOP = `architecture right format 2
title "Compra"

color marca "#c33c00"

style node [shadow: soft]
style .critico [fill: "#fde8e8", stroke: marca, weight: 2.5]
style .pago [color: marca, line: dashed, weight: 3.5]

motion latido 600ms
  at 0% [scale: 1]
  at 50% [scale: 1.1, ease: out]
  at 100% [scale: 1]

packet pedido "Pedido" [color: amber, size: 20]
packet recibo [color: green]

app "App" [tech: react]
api "API" [tech: nestjs, class: critico]
db "Pedidos" [tech: postgres]

app -> api : Paga [class: pago]
api -> db : Guarda

animate scene loop
  step : Sale el pedido
    send pedido app -> api [over: 1s]
      play latido on api
      send pedido api -> db [over: 800ms]
        set db [fill: "#e3f4e1", over: 300ms]
  step : Vuelve el recibo hold 2s
    send recibo db -> api -> app
`;

describe('a scene', () => {
  test('the example of the design is read, checked and written back as it is', () => {
    const data = read(SHOP);
    expect(data).toMatchObject({
      motions: { latido: { durationMs: 600, frames: [{ at: 0, scale: 1 }, { at: 50, scale: 1.1, ease: 'out' }, { at: 100, scale: 1 }] } },
      packets: { pedido: { label: 'Pedido', color: 'amber', size: 20 }, recibo: { color: 'green' } },
      animate: {
        preset: 'scene',
        loop: true,
        steps: [
          {
            label: 'Sale el pedido',
            actions: [
              {
                do: 'send', packet: 'pedido', path: ['app', 'api'], overMs: 1000,
                then: [
                  { do: 'play', motion: 'latido', on: 'api' },
                  { do: 'send', packet: 'pedido', path: ['api', 'db'], overMs: 800, then: [{ do: 'set', on: 'db', look: { fill: '#e3f4e1' }, overMs: 300 }] },
                ],
              },
            ],
          },
          { label: 'Vuelve el recibo', holdMs: 2000, actions: [{ do: 'send', packet: 'recibo', path: ['db', 'api', 'app'] }] },
        ],
      },
    });
    expect(toOak(data)).toBe(SHOP);
    expect(wrongs(SHOP)).toEqual([]);
  });

  test('every action with every option', () => {
    const actions: JsonObject[] = [
      { do: 'send', packet: 'p', path: ['a', 'b c', 'on'], overMs: 1500, delayMs: 0, count: 3, everyMs: 200, ease: [0.2, 0.9, 0.3, 1.2] },
      { do: 'play', motion: 'm', on: 'on', overMs: 700, delayMs: 250, times: 2 },
      { do: 'play', motion: 'm', on: { from: 'a', to: '->' } },
      {
        do: 'set', on: { from: 'a', to: 'b c' }, overMs: 0, delayMs: 1, ease: 'back',
        look: {
          scale: 1.5, rotate: -45, x: 10, y: -0.5, opacity: 0, fill: 'marca', stroke: '#123456', textColor: 'null', color: 'red', weight: 'thick', shadowColor: 'marca', shadowX: 1, shadowY: -1, shadowBlur: 3,
          shadowOpacity: 0.5, radius: 9, shadow: 'none', dash: [8, 4, 0.5], line: 'dotted', fillTo: 'teal',
        },
      },
      { do: 'show', on: ['a', { from: 'a', to: 'b c' }, 'on'], with: 'draw', overMs: 400, delayMs: 100, ease: 'linear' },
      { do: 'hide', on: ['a'], with: 'slide-left', then: [{ do: 'show', on: ['a'], then: [{ do: 'hide', on: [{ from: 'a', to: 'on' }] }] }] },
    ];
    const text = backAndForth({ type: 'flow', format: 2, nodes: [{ id: 'a' }], edges: [], animate: { steps: [{ ids: ['a'], actions }, { actions: [{ do: 'play', motion: 'm', on: 'a' }] }, { label: 'x' }] } });
    expect(text).toContain('    send p a -> "b c" -> on [over: 1500ms, delay: 0s, count: 3, every: 200ms, ease: [0.2, 0.9, 0.3, 1.2]]\n');
    expect(text).toContain('    show a, a -> "b c", on [over: 400ms, delay: 100ms, with: draw, ease: linear]\n');
    expect(text).toContain('    hide a [with: slide-left]\n      show a\n        hide a -> on\n');
    expect(text).toContain('  step\n    play m on a\n  step : x\n');
    expect(text).not.toContain('set animate');
  });

  test('the properties of set and of a point are the ones of the rules', () => {
    const all = Object.fromEntries([...FRAME_KEYS, ...SUDDEN_KEYS].map((key) => [key, 1]));
    const line = (look: object): string => Object.entries(look).map(([key, value]) => `${key}: ${String(value)}`).join(', ');
    expect(parseOak(`flow format 4\nanimate\n  step\n    set a [${line(all)}]\n`).errors).toEqual([]);
    const frame = Object.fromEntries(FRAME_KEYS.map((key) => [key, 1]));
    expect(parseOak(`flow format 4\nmotion m 1s\n  at 1% [${line(frame)}]\n`).errors.map(({ path }) => path)).toEqual(FRAME_KEYS.filter((key) => /color|fill|stroke/i.test(key)).map((key) => `motions.m.frames.0.${key}`));
  });

  test('times take seconds or milliseconds', () => {
    const data = read('flow format 2\na -> b [carry: p, every: 1.2s]\nanimate\n  step\n    hide a [over: 500ms, delay: 2s]\n');
    expect(data).toMatchObject({ edges: [{ carry: 'p', every: 1200 }], animate: { steps: [{ actions: [{ overMs: 500, delayMs: 2000 }] }] } });
    expect(toOak(data)).toContain('[carry: p, every: 1200ms]');
    const wrong = { type: 'flow', nodes: [], edges: ['1s', 1.5, -3, 1e21, '200'].map((every) => ({ from: 'a', to: 'b', every })) };
    expect(parseOak(toOak(wrong)).data).toEqual(wrong);
  });

  test('a number without its unit is an error that says how to write it', () => {
    const text = (over: string): string => `flow format 2\na\nanimate\n  step\n    hide a [over: ${over}]\n`;
    for (const over of ['1', '500', '1m', '"1s"']) {
      expect(wrongs(text(over)), over).toEqual([expect.stringMatching(/^5: .*over: 1s.*over: 800ms/)]);
      expect(parseOak(text(over)).errors[0]?.path).toBe('animate.steps.0.actions.0.overMs');
    }
    expect(wrongs(text('90s'))).toEqual([`5: ${sceneTexts().time('over', 'overMs', '0s', '60s')}`]);
  });

  test('flags: the words of a list say their own property', () => {
    const data = read('flow format 2\npacket p [square, trail]\nanimate\n  step\n    show a [grow, out]\n    set a [dashed, deep, thick]\n');
    expect(data).toMatchObject({ packets: { p: { shape: 'square', trail: true } }, animate: { steps: [{ actions: [{ with: 'grow', ease: 'out' }, { look: { line: 'dashed', shadow: 'deep', weight: 'thick' } }] }] } });
  });

  test('what lines cannot hold is kept with set', () => {
    for (const step of [
      { ids: ['a'], actions: [] },
      { holdMs: 5 },
      { edges: [{ from: 'a', to: 'b' }], label: 'x' },
      { ids: ['a'], actions: [{ do: 'set', on: 'a', look: {} }] },
      { ids: ['a'], actions: [{ do: 'show', on: ['a'], then: [] }, { do: 'jump' }] },
    ]) {
      const animate = { steps: [step] };
      expect(read(toOak({ type: 'flow', format: 2, nodes: [], edges: [], animate }))).toMatchObject({ animate });
    }
  });
});

describe('definitions of the movement', () => {
  const motions: Record<'zumbido' | 'halo', JsonObject> = {
    zumbido: { durationMs: 1500, frames: [{ at: 33.3, x: 4, y: -4, rotate: 3, weight: 'thick', color: 'marca', ease: 'back' }, { at: 100 }] },
    halo: { durationMs: 2000, frames: [{ at: 0, shadowColor: 'marca', shadowX: 0, shadowY: 0, shadowBlur: 0, shadowOpacity: 1, radius: 0, weight: 2 }, { at: 50, shadowBlur: 20, fill: '#ffffff', stroke: 'red', textColor: 'true', opacity: 0.2, ease: [0.2, -2, 1, 3] }] },
  };
  const definitions = {
    motions,
    packets: { caja: { label: 'Un "pedido" #1', icon: 'own:caja', color: 'marca', size: 6, textColor: '#ffffff', shape: 'none', trail: false }, vacio: {} },
    icons: { caja: '<svg viewBox="0 0 8 8">\n  <path d="M0 0h8" fill="#c33c00"/>\r\n</svg>' },
  };

  test.each(['flow', 'architecture', 'state', 'er', 'class', 'sequence', 'gantt', 'mindmap', 'gitgraph', 'chart', 'wireframe'])('round-trip in %s', (type) => {
    const read1 = read(`${type} format 2\n`);
    const text = backAndForth({ ...read1, ...definitions, colors: { marca: '#c33c00' }, animate: { steps: [{ actions: [{ do: 'show', on: ['s1'] }] }] } });
    expect(text).toContain('motion halo 2s\n  at 0% [');
    expect(text).toContain('packet caja "Un \\"pedido\\" #1" [');
    expect(text).toContain('packet vacio\n');
    expect(text).toContain('icon caja "<svg viewBox=\\"0 0 8 8\\">\\n');
    expect(text).not.toMatch(/^set /m);
  });

  test('round-trip in pages: the shared ones and those of a page', () => {
    const page = { type: 'flow', nodes: [{ id: 'motion', motion: 'halo' }], edges: [{ from: 'motion', to: 'motion', carry: 'caja', every: 400 }], ...definitions, animate: { preset: 'scene', steps: [{ actions: [{ do: 'play', motion: 'halo', on: 'motion' }] }] } };
    const text = backAndForth({ type: 'pages', format: 2, ...definitions, pages: [{ id: 'a', name: 'A', diagram: page }] });
    expect(text).toMatch(/^motion halo 2s\n {2}at 0%/m);
    expect(text).toMatch(/^ {2}motion halo 2s\n {4}at 0%/m);
  });

  test('definitions a line cannot hold are kept with set', () => {
    for (const more of [
      { motions: {} },
      { motions: { m: { durationMs: 600 } }, packets: { P: {} }, icons: { a: 3 } },
      { motions: { dot: definitions.motions.halo } },
      { packets: { p: { label: '' } } },
    ]) {
      const data = { type: 'flow', format: 2, nodes: [{ id: 'a' }], edges: [], ...more };
      expect(read(toOak(data))).toEqual(data);
    }
  });

  test.each([
    ['motion without its time', 'motion latido', [2]],
    ['only the word', 'motion', [2]],
    ['a time that is not one', 'motion latido rapido\n  at 0% [scale: 1]', [2]],
    ['without points', 'motion latido 600ms', [2]],
    ['a name of Oak', 'motion dot 600ms\n  at 0% [scale: 1]', [2]],
    ['a capital letter', 'motion Latido 600ms\n  at 0% [scale: 1]', [2]],
    ['too short', 'motion latido 5ms\n  at 0% [scale: 1]', [2]],
    ['brackets in the line of the motion', 'motion latido 600ms [ease: in]\n  at 0% [scale: 1]', [2]],
    ['a point without its %', 'motion latido 600ms\n  at 50 [scale: 1]', [3]],
    ['a point out of range', 'motion latido 600ms\n  at 120% [scale: 1]', [3]],
    ['points out of order', 'motion latido 600ms\n  at 50% [scale: 1]\n  at 20% [scale: 2]', [4]],
    ['a property that does not exist', 'motion latido 600ms\n  at 0% [scal: 1]', [3]],
    ['a property of set', 'motion latido 600ms\n  at 0% [shadow: soft]', [3]],
    ['a value out of range', 'motion latido 600ms\n  at 0% [scale: 9]', [3]],
    ['a curve of three numbers', 'motion latido 600ms\n  at 0% [scale: 1, ease: [0, 1, 1]]', [3]],
    ['something else under it', 'motion latido 600ms\n  at 0% [scale: 1]\n  api', [4]],
    ['something under a point', 'motion latido 600ms\n  at 0% [scale: 1]\n    api', [4]],
    ['packet without a name', 'packet', [2]],
    ['a text without quotes', 'packet pedido Pedido', [2]],
    ['two texts', 'packet pedido "a" "b"', [2]],
    ['a position', 'packet pedido @ 1,2', [2]],
    ['a size out of range', 'packet pedido [size: 100]', [2]],
    ['an attribute of a box', 'packet pedido [fill: red]', [2]],
    ['a box called packet', 'packet "Paquete"', [2]],
    ['icon without quotes', 'icon caja <svg/>', [2]],
    ['icon that is not an svg', 'icon caja "caja.svg"', [2]],
    ['icon without its text', 'icon caja', [2]],
    ['lines under a packet', 'packet pedido\n  api', [3]],
  ])('%s: an error on its line, and never a box', (_name, lines, expected) => {
    for (const type of ['architecture', 'flow']) {
      const r = parseOak(`${type} format 2\n${lines}\nb\n`);
      expect(r.errors.map((e) => e.line)).toEqual(expected);
      expect(r.data).toMatchObject({ nodes: [{ id: 'b' }] });
    }
  });

  test('a name defined twice is an error in the second line, and the first one stays', () => {
    const r = parseOak('flow format 2\npacket a [size: 9]\npacket a\nmotion a 1s\n  at 0% [x: 1]\nmotion a 2s\n  at 0% [x: 2]\nicon a "<svg/>"\nicon a "<svg></svg>"\n');
    expect(r.errors.map((e) => e.line)).toEqual([3, 6, 9]);
    expect(r.data).toMatchObject({ packets: { a: { size: 9 } }, motions: { a: { durationMs: 1000 } }, icons: { a: '<svg/>' } });
  });

  test('the errors have a suggestion and point at the property', () => {
    const [error] = parseOak('flow format 2\nmotion a 1s\n  at 0% [x: 1, scal: 2]\n').errors;
    expect(error).toMatchObject({ line: 3, col: 16 });
    expect(error?.message).toContain('«scale»');
    expect(parseOak('flow format 2\npacket a [colour: red]\n').errors[0]?.message).toContain('«color»');
    expect(parseOak('flow format 2\nmotion api "API"\n').errors[0]?.message).toContain('node motion');
  });
});

describe('what is wrong in a scene', () => {
  const scene = (...lines: string[]): string =>
    ['flow format 2', 'motion latido 600ms', '  at 50% [scale: 1.1]', 'packet pedido', 'app', 'api', 'db', 'app -> api', 'animate', '  step : Uno', ...lines.map((l) => `    ${l}`)].join('\n');

  test.each([
    ['a word that is not an action', 'sen pedido app -> api', '«send»'],
    ['send without a packet', 'send app -> api', 'send'],
    ['send without a way', 'send pedido app', 'send'],
    ['send with another arrow', 'send pedido app --> api', 'send'],
    ['play without on', 'play latido api', 'on'],
    ['play on two', 'play latido on app, api', 'play'],
    ['set on two', 'set app, api [fill: red]', 'set'],
    ['show nothing', 'show', 'show'],
    ['a comma too many', 'hide app,', 'coma'],
    ['a connection without its end', 'hide app ->', 'destino'],
    ['an option of another action', 'play latido on api [count: 2]', 'count'],
    ['an option that does not exist', 'send pedido app -> api [ovr: 1s]', '«over»'],
    ['a property that is not animated', 'set api [route: curved]', 'route'],
    ['set without properties', 'set api', 'look'],
    ['a time that is not one', 'send pedido app -> api [over: rapido]', 'over: 1s'],
    ['a packet that does not exist', 'send pedid app -> api', '«pedido»'],
    ['an animation that does not exist', 'play latidos on api', '«latido»'],
    ['a piece that does not exist', 'set apo [fill: red]', '«app»'],
    ['a connection that does not exist', 'send pedido app -> api -> db', '"api" y "db"'],
    ['a colour that does not exist', 'set api [fill: marca]', 'marca'],
    ['a property of a line in a box', 'set api [color: red]', 'color'],
    ['an animation of boxes in a connection', 'play latido on app -> api', 'scale'],
    ['draw on a box', 'show api [with: draw]', 'draw'],
  ])('%s: one error on its line', (_name, line, says) => {
    const [first = '', ...others] = wrongs(scene('show app', line));
    expect(others).toEqual([]);
    expect(first).toMatch(/^12: /);
    expect(first).toContain(says);
  });

  test('what is under an action has its own line', () => {
    expect(wrongLines(scene('send pedido app -> api', '  play nada on api', '    set db [fill: red, opacity: 3]', '      hide nadie'))).toEqual([12, 14, 13]);
  });

  test('a step says nothing', () => {
    expect(wrongLines('flow\na\nanimate\n  step\n')).toEqual([4]);
  });

  test('each limit is an error on the line that passes it', () => {
    const many = (n: number, line: (i: number) => string): string[] => Array.from({ length: n }, (_, i) => line(i));
    expect(wrongLines(scene(...many(ACTIONS_MAX + 2, () => 'set api [fill: red]')))).toEqual([11 + ACTIONS_MAX]);
    expect(wrongLines(scene(...many(10, (i) => `${'  '.repeat(i)}set api [fill: red]`)))).toEqual([11 + 8]);
    expect(wrongLines(scene('send pedido app -> api', 'send pedido app -> api [count: 60, every: 1ms]'))).toEqual([12]);
    expect(wrongLines(scene('send pedido app -> api [over: 59s, delay: 2s]'))).toEqual([10]);
    const frames = many(FRAMES_MAX + 2, (i) => `  at ${i}% [x: 1]`);
    expect(wrongLines(['flow format 2', 'motion m 1s', ...frames, 'a'].join('\n'))).toEqual([3 + FRAMES_MAX]);
    expect(wrongLines(['flow format 2', ...many(102, (i) => `packet p${i}`), 'a'].join('\n'))).toEqual([102]);
    expect(wrongLines(['pages [format: 2]', ...many(60, (i) => `packet p${i}`), 'page a "A"', '  flow', ...many(60, (i) => `  packet q${i}`), '  a'].join('\n'))).toEqual([1 + 60 + 2 + 41]);
  });

  test('the icons are looked at too', () => {
    const icons = (svg: string, icon: string): string => `flow format 2\npacket p [icon: ${icon}]\nicon caja "${svg}"\na\n`;
    const good = "<svg viewBox='0 0 8 8'><path d='M0 0h8v8z'/></svg>";
    expect(wrongs(icons(good, 'own:caja'))).toEqual([]);
    expect(wrongs(icons(good, 'own:cajo'))).toEqual([expect.stringMatching(/^2: .*«caja»/)]);
    expect(wrongs(icons(good, 'no-existe'))).toEqual([expect.stringMatching(/^2: .*no-existe/)]);
    expect(wrongLines(icons('<svg><path>', 'own:caja'))).toEqual([3]);
  });

  test('without format a step with actions says that the format is missing', () => {
    expect(wrongs('flow\na\nanimate\n  step\n    hide a\n')).toEqual([expect.stringMatching(/^5: .*format 2/)]);
  });
});
