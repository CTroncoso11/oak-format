import { ZodError } from 'zod';
import { describe, expect, it } from 'vitest';
import { parseOak, toOak } from '../dsl/index.js';
import { ACTION_KINDS, EASES } from '../model/kinds.js';
import { ACTIONS_MAX, ACTION_LEVELS_MAX, FRAMES_MAX, ICON_BYTES_MAX, SCENE_MAX_MS } from '../model/limits.js';
import { FRAME_KEYS, SUDDEN_KEYS } from '../model/look/animated.js';
import { definitionsIn } from '../model/look/definitions.js';
import { FORMAT_MAX, LOOK_LIMIT } from '../model/look/rules.js';
import { lookKeys, type LookRole } from '../model/look/table.js';
import type { Json, JsonObject } from '../model/model.js';
import { canRead, checkDiagram, readDiagram } from '../read-diagram.js';
import { HOSTILE_TEXTS, NOT_A_NUMBER, NOT_A_TEXT, ODD_TEXTS, PROTOTYPE_NAMES, PULSE, everything, expectQuick, expectRefused, placesIn, randomFrom, refusals, withValue } from '../test-utils/hostile.js';

type Path = readonly (string | number)[];

const ACTION: Path = ['animate', 'steps', 0, 'actions', 0];
const PLAY: Path = [...ACTION, 'then', 0];
const SET: Path = [...ACTION, 'then', 1];
const HIDE: Path = [...SET, 'then', 0];
const FRAME: Path = ['motions', 'latido', 'frames', 1];
const PACKET: Path = ['packets', 'pedido'];

const TEXTS: readonly unknown[] = [...HOSTILE_TEXTS, ...ODD_TEXTS];
const longWord = 'x'.repeat(1_000_000);

function refusesAll(path: Path, values: readonly unknown[], file = everything): void {
  for (const value of values) expectRefused(withValue(file(), path, value), path.join('.'), `${path.join('.')} = ${String(JSON.stringify(value)).slice(0, 80)}`);
}

it('takes the file that has everything, and gives it back the same from its text', () => {
  expect(refusals(everything())).toEqual([]);
  expect(parseOak(toOak(everything()))).toMatchObject({ data: everything(), errors: [] });
});

describe('a name that is not one is refused in its place', () => {
  const notNames = [...TEXTS, ...NOT_A_TEXT, ...PROTOTYPE_NAMES.filter((name) => name !== 'constructor'), 'X', 'á', 'a b', '-a', 'a\n', 'a'.repeat(41)];

  it.each<[string, Path]>([
    ['the packet of send', [...ACTION, 'packet']],
    ['the animation of play', [...PLAY, 'motion']],
    ['the animation of a box', ['nodes', 0, 'motion']],
    ['the animation of a connection', ['edges', 1, 'motion']],
    ['the animation of a shape', ['shapes', 0, 'motion']],
    ['the packet that a connection carries', ['edges', 0, 'carry']],
    ['the animation of a style', ['styles', 'node', 'motion']],
    ['the packet of a style', ['styles', '.pago', 'carry']],
  ])('%s', (_name, path) => refusesAll(path, notNames));

  it.each(['motions', 'packets', 'icons', 'colors'])('as a key of %s', (list) => {
    const good = Object.values(everything()[list] as JsonObject)[0];
    for (const name of [...HOSTILE_TEXTS, ...ODD_TEXTS, ...PROTOTYPE_NAMES.filter((key) => key !== 'constructor'), '', 'X', 'a'.repeat(41)]) {
      expectRefused(withValue(everything(), [list, name], good), `${list}.${name}`, `${list} ${JSON.stringify(name)}`);
    }
  });

  it('as an own icon', () => refusesAll(['nodes', 0, 'icon'], [...TEXTS.map((text) => `own:${String(text)}`), 'own:', 'own:X', 'own:__proto__', 'OWN:caja', ...NOT_A_TEXT]));
});

describe('a word, a colour or a number that is not one is refused in its place', () => {
  const notWords = [...TEXTS, ...NOT_A_TEXT, ...PROTOTYPE_NAMES, 'inherit', 'var(--accent)'];
  const colors = ['fill', 'stroke', 'textColor', 'color', 'shadowColor', 'fillTo'];
  const words: Readonly<Record<string, readonly string[]>> = { shadow: ['none'], line: ['solid'], weight: ['thick'] };
  const numbers = (key: string): unknown[] => [...NOT_A_NUMBER, ...HOSTILE_TEXTS, '1;x', '1px'].filter((value) => !words[key]?.some((word) => word === value));
  /** `constructor` is a good name for a colour: the file must have it, and that is seen with the names. */
  const notColors = notWords.filter((value) => value !== 'constructor' && value !== 'inherit');

  it.each(FRAME_KEYS)('%s in a point of an animation', (key) => refusesAll([...FRAME, key], colors.includes(key) ? notColors : numbers(key)));

  it.each([...FRAME_KEYS, ...SUDDEN_KEYS])('%s in set', (key) => {
    refusesAll([...SET, 'look', key], colors.includes(key) ? notColors : key === 'dash' || key === 'shadow' || key === 'line' ? notWords : numbers(key));
  });

  it('a list of lengths', () => {
    const lists = [[1], [1, 2, 3, 4, 5, 6, 7], [0, 1], [1, 65], [1, NaN], [1, '2'], [1, [2]], [1, null], { 0: 1, 1: 2, length: 2 }, Array.from({ length: 1000 }, () => 1)];
    refusesAll([...SET, 'look', 'dash'], lists);
    refusesAll(['nodes', 1, 'dash'], lists);
    refusesAll(['styles', '.pago', 'dash'], lists);
  });

  it('a curve', () => {
    const curves = [...notWords, [0, 0, 0], [0, 0, 0, 0, 0], [-0.1, 0, 0, 0], [0, 0, 1.1, 0], [0, -2.1, 0, 0], [0, 0, 0, 3.1], [0, NaN, 0, 0], ['0', 0, 0, 0], [[0], 0, 0, 0], 'cubic-bezier(0,0,1,1)'];
    refusesAll([...FRAME, 'ease'], curves);
    refusesAll([...ACTION, 'ease'], curves);
    refusesAll([...SET, 'ease'], curves);
    refusesAll([...HIDE, 'ease'], curves);
  });

  it('a time or a count of an action', () => {
    const notWhole = [...NOT_A_NUMBER, -1, 0.5, SCENE_MAX_MS + 1, 2 ** 53, '1s'];
    for (const key of ['overMs', 'delayMs']) for (const path of [ACTION, PLAY, SET, HIDE]) refusesAll([...path, key], notWhole);
    for (const key of ['count', 'everyMs']) refusesAll([...ACTION, key], [...notWhole, 0]);
    refusesAll([...PLAY, 'times'], [...notWhole, 0]);
  });

  it('the length and the points of an animation', () => {
    refusesAll(['motions', 'latido', 'durationMs'], [...NOT_A_NUMBER, 0, 99, 100.5, 60_001]);
    refusesAll([...FRAME, 'at'], [...NOT_A_NUMBER, -1, 101, 0, -0]);
    refusesAll(['motions', 'latido', 'frames'], [...NOT_A_TEXT, ...NOT_A_NUMBER, Array.from({ length: FRAMES_MAX + 1 }, (_, at) => ({ at }))].filter((value) => !Array.isArray(value) || value.length !== 1));
  });

  it('the look of a packet', () => {
    for (const key of ['color', 'textColor']) refusesAll([...PACKET, key], notColors);
    refusesAll([...PACKET, 'size'], [...NOT_A_NUMBER, 5, 65]);
    refusesAll([...PACKET, 'shape'], notWords);
    refusesAll([...PACKET, 'trail'], [...TEXTS, null, 0, 1, 'true', [], {}]);
    for (const key of ['label', 'icon']) refusesAll([...PACKET, key], [...NOT_A_TEXT, '']);
  });

  it('the words of an action', () => {
    refusesAll([...ACTION, 'do'], [...notWords, 'Send', undefined]);
    refusesAll([...HIDE, 'with'], notWords);
    refusesAll(['animate', 'preset'], notWords);
  });

  it('the text of an own icon', () => refusesAll(['icons', 'caja'], [...NOT_A_TEXT, '', 'M0 0h8', 'javascript:alert(1)', `<svg>${' '.repeat(ICON_BYTES_MAX)}</svg>`]));

  const newest = (): JsonObject => ({ ...everything(), format: FORMAT_MAX });
  const ROLES: readonly [LookRole, Path][] = [['node', ['nodes', 1]], ['edge', ['edges', 0]], ['shape', ['shapes', 0]]];
  it.each(ROLES)('each property of the look of a piece: %s', (role, path) => {
    const objects: readonly unknown[] = [null, {}, { toString: 1, valueOf: 1 }, [[]], [{}]];
    for (const key of lookKeys(role)) {
      refusesAll([...path, key], objects, newest);
      refusesAll(['styles', '.pago', key], objects, newest);
    }
  });
});

describe('what an action names', () => {
  const notOne = [null, true, 3, '', [], {}, { from: 'a' }, { from: 'a', to: '' }, { from: 'a', to: 3 }, { from: 'a', to: 'b', x: 1 }, { from: ['a'], to: 'b' }, JSON.parse('{"from":"a","__proto__":{"to":"b"}}'), { toString: 1, valueOf: 1 }];

  it('is one piece in play and in set', () => {
    refusesAll([...PLAY, 'on'], notOne);
    refusesAll([...SET, 'on'], notOne);
  });

  it('is a list of them in show and hide', () => refusesAll([...HIDE, 'on'], [...notOne, 'a', { from: 'a', to: 'b' }, ...notOne.map((one) => ['a', one])]));

  it('is a way of 2 to 13 pieces in send', () => {
    refusesAll([...ACTION, 'path'], [...NOT_A_TEXT, 'a', ['a'], ['a', ''], ['a', null], ['a', { from: 'a' }], ['a', ['b']], Array.from({ length: 14 }, (_, i) => (i % 2 ? 'a' : 'b')), { 0: 'a', 1: 'b', length: 2 }]);
  });
});

describe.each(PROTOTYPE_NAMES)('the key %s, which every object has', (name) => {
  const OBJECTS: readonly Path[] = [ACTION, PLAY, SET, HIDE, [...SET, 'look'], FRAME, ['motions', 'latido'], PACKET, ['styles', 'node'], [...HIDE, 'on', 1]];

  it('is refused in each object that a scene has', () => {
    for (const path of OBJECTS) {
      for (const value of [1, 'red', PULSE]) {
        const place = path.at(-2) === 'on' ? path.slice(0, -1) : path;
        expectRefused(withValue(everything(), [...path, name], value), place.join('.'), `${path.join('.')}.${name}`);
      }
    }
  });

  it('never reaches the objects of the program', () => {
    for (const path of [[], ['motions'], ['packets'], ['icons'], ['animate'], ['animate', 'steps', 0], ...OBJECTS]) {
      const file = JSON.parse(JSON.stringify(withValue(everything(), [...path, name], { polluted: true })));
      try {
        readDiagram(file);
      } catch (error) {
        expect(error, path.join('.')).toBeInstanceOf(ZodError);
      }
      definitionsIn(file);
      expect({}, path.join('.')).not.toHaveProperty('polluted');
    }
  });
});

describe('a definition named constructor', () => {
  const FIELDS: readonly Path[] = [['nodes', 0, 'motion'], ['edges', 0, 'carry'], [...PLAY, 'motion'], [...ACTION, 'packet'], ['nodes', 0, 'fillTo'], [...SET, 'look', 'fill'], [...PACKET, 'color'], [...FRAME, 'shadowColor']];
  const named = (): JsonObject => FIELDS.reduce((file, path) => withValue(file, path, 'constructor'), everything());

  it('works as any other', () => {
    const file = withValue(withValue(withValue(named(), ['motions', 'constructor'], PULSE), ['packets', 'constructor'], { size: 9 }), ['colors', 'constructor'], '#112233');
    expect(refusals(file)).toEqual([]);
    const { spec } = readDiagram(file);
    expect(spec.packets?.pedido?.color).toBe('#112233');
    expect(Object.hasOwn(spec.motions ?? {}, 'constructor')).toBe(true);
    expect(parseOak(toOak(file)).data).toEqual(file);
  });

  it('is not there when the file does not have it: the colour is left out of the drawing', () => {
    const { spec } = readDiagram(named());
    expect(spec.packets?.pedido).not.toHaveProperty('color');
    expect(spec.motions?.latido?.frames[1]).not.toHaveProperty('shadowColor');
    expect(Object.hasOwn(spec.motions ?? {}, 'constructor')).toBe(false);
  });
});

describe('sizes that nobody writes by hand', () => {
  const many = (count: number, make: (i: number) => Json): Json[] => Array.from({ length: count }, (_, i) => make(i));
  const listOf = (count: number, value: Json): JsonObject => Object.fromEntries(many(count, (i) => i).map((i) => [`nombre-largo-${String(i)}`, value]));
  const hide = (more: JsonObject = {}): JsonObject => ({ do: 'hide', on: ['a'], ...more });
  const nested = (levels: number): JsonObject => Array.from({ length: levels }).reduce<JsonObject>((inside) => hide({ then: [inside] }), hide());

  it.each<[string, Path, unknown]>([
    ['100,000 animations', ['motions'], listOf(100_000, PULSE)],
    ['100,000 packets', ['packets'], listOf(100_000, { size: 9 })],
    ['100,000 icons', ['icons'], listOf(100_000, '<svg/>')],
    ['a million points', ['motions', 'latido', 'frames'], many(1_000_000, (at) => ({ at }))],
    ['an animation with a name of a million letters', ['motions', longWord], PULSE],
    ['an animation used by a name of a million letters', ['nodes', 0, 'motion'], longWord],
    ['a packet with a field of a million letters', [...PACKET, longWord], 1],
    ['100,000 fields that do not exist in an action', ACTION, { ...hide(), ...listOf(100_000, 1) }],
    ['100,000 fields that do not exist in set', [...SET, 'look'], listOf(100_000, 1)],
    ['100,000 actions', ['animate', 'steps', 0, 'actions'], many(100_000, () => hide())],
    ['100,000 bad actions', ['animate', 'steps', 0, 'actions'], many(100_000, () => ({ do: 'hidde', on: 3 }))],
    ['100,000 steps with an action', ['animate', 'steps'], many(100_000, () => ({ actions: [hide()] }))],
    ['a way of a million pieces', [...ACTION, 'path'], many(1_000_000, () => 'a')],
    ['a curve of a million numbers', [...ACTION, 'ease'], many(1_000_000, () => 0)],
    ['a line of a million lengths', ['nodes', 1, 'dash'], many(1_000_000, () => 1)],
    ['an icon of 20 MB', ['icons', 'caja'], `<svg>${' '.repeat(20_000_000)}</svg>`],
    ['actions inside actions, 100 levels', ACTION, nested(100)],
    ['actions inside actions, 20,000 levels', ACTION, nested(20_000)],
  ])('refuses %s without a freeze', async (_name, path, value) => {
    const file = withValue(everything(), path, value);
    expect((await expectQuick(() => refusals(file))).length).toBeGreaterThan(0);
  });

  it('counts the levels and the actions of the whole diagram', () => {
    const steps = (levels: number, count: number): JsonObject => withValue(everything(), ['animate', 'steps'], [{ actions: [nested(levels - 1)] }, { actions: many(count, () => hide({ overMs: 1 })) }]);
    expect(refusals(steps(ACTION_LEVELS_MAX, ACTIONS_MAX - ACTION_LEVELS_MAX))).toEqual([]);
    expectRefused(steps(ACTION_LEVELS_MAX + 1, 1), `animate.steps.0.actions.0${'.then.0'.repeat(ACTION_LEVELS_MAX - 1)}.then`, 'a level more');
    expectRefused(steps(ACTION_LEVELS_MAX, ACTIONS_MAX - ACTION_LEVELS_MAX + 1), 'animate.steps.1.actions', 'an action more');
  });

  it('counts the definitions of all the pages', () => {
    const shared: JsonObject = { type: 'pages', format: 2, colors: { marca: '#c33c00' } };
    const page = (id: string): JsonObject => ({ id, name: id, diagram: { type: 'flow', nodes: [], edges: [], motions: Object.fromEntries(many(LOOK_LIMIT, (i) => i).map((i) => [`${id}${String(i)}`, PULSE])) } });
    expect(refusals({ ...shared, pages: [page('p')] })).toEqual([]);
    expectRefused({ ...shared, pages: [page('p'), page('q')] }, 'pages.1.diagram.motions', 'two pages');
  });
});

describe('a file changed at random', () => {
  const PLACES = placesIn(everything()).slice(1);
  const VALUES: readonly unknown[] = [
    ...TEXTS, ...NOT_A_TEXT, ...PROTOTYPE_NAMES, ...EASES, ...ACTION_KINDS, 1, 2, 0.5, 100, 600, -0, 1e-7, 'a', 'b', 's', 'zzz', 'latido', 'pedido', 'marca', 'none', 'dot', 'own:caja', '#112233',
    ['a', 'b'], [4, 2], { from: 'b', to: 'a' }, PULSE, { do: 'set', on: 'a', look: { x: 1 } }, [{ do: 'show', on: ['a'] }],
  ];

  it('is read or refused with an error for people, and what is good is the same after writing it', () => {
    const random = randomFrom(20261225);
    let good = 0;
    for (let n = 0; n < 3000; n++) {
      let file = everything();
      for (let times = 1 + random(3); times > 0; times--) {
        const path = PLACES[random(PLACES.length)] ?? [];
        const key = random(6) === 0 ? [...path.slice(0, -1), PROTOTYPE_NAMES[random(PROTOTYPE_NAMES.length)] ?? ''] : path;
        file = withValue(file, key, VALUES[random(VALUES.length)]);
      }
      const data = JSON.parse(JSON.stringify(file)) as JsonObject;
      const what = JSON.stringify(data);
      try {
        checkDiagram(data);
      } catch (error) {
        expect(error, what).toBeInstanceOf(ZodError);
        expect(typeof canRead(data), what).toBe('boolean');
        continue;
      }
      good++;
      const read = parseOak(toOak(data));
      expect(read.data, what).toEqual(data);
      expect(read.errors.filter(({ path = '' }) => !PROTOTYPE_NAMES.some((name) => path.endsWith(name))), what).toEqual([]);
    }
    expect(good).toBeGreaterThan(100);
  });
});
