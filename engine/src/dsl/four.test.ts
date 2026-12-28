import { describe, expect, test } from 'vitest';
import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { parseOak, toOak } from './index.js';
import { definitionWords } from './look.js';
import { meantFormat } from '../model/look/rules.js';
import { isObject, type JsonObject } from './values.js';

const read = (text: string): JsonObject => {
  const r = parseOak(text);
  expect(r.errors, text).toEqual([]);
  return r.data as JsonObject;
};
const round = (text: string): JsonObject => {
  const data = read(text);
  const written = toOak(data);
  expect(read(written), written).toEqual(data);
  expect(toOak(read(written))).toBe(written);
  return data;
};

const PACKAGE_ALL = `package acme/kit 2 [title: "Acme Kit", author: "Acme", license: "MIT", hash: "abc"]
  palette teal "#0b4f59" "#7fd1de"
  color brand "#c33c00"
  style .critical [class: other, stroke: brand, weight: 3]
  style .other [opacity: 0.8]
  motion beat 600ms [burst: 4, burstColor: brand, burstFigure: star, ripple: 2, shine]
    at 0% [scale: 1, blur: 2, glow: 4]
    at 100% [scale: 1.2]
  transition drop 500ms
    at 0% [y: -60, opacity: 0]
  effect alert target
    play beat on target [times: 2]
      set target [stroke: red, blur: 3]
  packet p "P" [color: brand]
    x: 1
  icon caja "<svg viewBox=\\"0 0 10 10\\"><circle cx=\\"5\\" cy=\\"5\\" r=\\"4\\"/></svg>"
  value company "Acme"
  template service [tech: nestjs, class: critical]`;

describe('format 4 words', () => {
  test('values, templates, transitions, effects, packages, palette, as and class of a style', () => {
    const data = round(`architecture right format 4

${PACKAGE_ALL}

value version "2.1"
template service [tech: nestjs, class: critical]
style .soft [class: critical, opacity: 0.5]
transition drop 500ms
  at 0% [y: -60, opacity: 0]

effect alert target
  play beat on target [times: 2]
    set target [stroke: red]

api "API {{version}}" [as: service]
web -> api -> db : reads
`);
    expect(data).toMatchObject({
      type: 'architecture',
      direction: 'right',
      format: 4,
      values: { version: '2.1' },
      templates: { service: { tech: 'nestjs', class: 'critical' } },
      effects: { alert: { actions: [{ do: 'play', motion: 'beat', on: 'target', times: 2, then: [{ do: 'set', on: 'target', look: { stroke: 'red' } }] }] } },
      nodes: [{ id: 'api', title: 'API {{version}}', as: 'service' }],
      edges: [{ from: 'web', to: 'api', label: 'reads' }, { from: 'api', to: 'db', label: 'reads' }],
    });
    expect(data.transitions).toEqual({ drop: { durationMs: 500, frames: [{ at: 0, y: -60, opacity: 0 }] } });
    expect(data.styles).toEqual({ '.soft': { order: 1, class: 'critical', opacity: 0.5 } });
    expect(data.packages).toEqual({
      'acme/kit': {
        version: 2,
        order: 1,
        title: 'Acme Kit',
        author: 'Acme',
        license: 'MIT',
        hash: 'abc',
        palette: { teal: ['#0b4f59', '#7fd1de'] },
        colors: { brand: '#c33c00' },
        styles: { '.critical': { order: 1, class: 'other', stroke: 'brand', weight: 3 }, '.other': { order: 2, opacity: 0.8 } },
        motions: { beat: { durationMs: 600, frames: [{ at: 0, scale: 1, blur: 2, glow: 4 }, { at: 100, scale: 1.2 }], burst: 4, burstColor: 'brand', burstFigure: 'star', ripple: 2, shine: true } },
        transitions: { drop: { durationMs: 500, frames: [{ at: 0, y: -60, opacity: 0 }] } },
        effects: { alert: { actions: [{ do: 'play', motion: 'beat', on: 'target', times: 2, then: [{ do: 'set', on: 'target', look: { stroke: 'red', blur: 3 } }] }] } },
        packets: { p: { label: 'P', color: 'brand', fields: [{ name: 'x', value: 1 }] } },
        icons: { caja: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>' },
        values: { company: 'Acme' },
        templates: { service: { tech: 'nestjs', class: 'critical' } },
      },
    });
  });

  test('a package with every part keeps its lines and its order', () => {
    const text = `flow format 4\n\npackage acme/one 2 [title: "One", author: "A", license: "CC0-1.0", hash: "h"]\n  color a "#111111"\n\npackage acme/two 1\n  color b "#222222"\n\npackage acme/zero 3 [order: 1]\n`;
    const data = round(text);
    expect(data.packages).toMatchObject({
      'acme/one': { order: 1, version: 2, colors: { a: '#111111' } },
      'acme/two': { order: 2, version: 1, colors: { b: '#222222' } },
      'acme/zero': { order: 1, version: 3 },
    });
  });

  test('an unknown line inside a package has one error, on its word', () => {
    const { errors } = parseOak('flow format 4\npackage acme/kit 1\n  body x json """\n  {}\n  """\n  color a "#111111"\n    at 0%\n');
    expect(errors.map(({ line, col, message }) => [line, col, message])).toEqual([
      [3, 3, expect.stringContaining('palette, color')],
      [7, 5, dslTexts().look.withChildren],
    ]);
  });

  test('a package without lines is read without an error', () => {
    const data = read('flow format 4\npackage acme/empty 1\n');
    expect(data.packages).toEqual({ 'acme/empty': { version: 1, order: 1 } });
    expect(toOak(data)).toContain('package acme/empty 1\n');
  });

  test('the lines of a package have errors on their own line and column', () => {
    const text = `architecture format 4\npackage acme/bad 1\n  color marca "#c33c00"\n  style .aa [weight: 90]\n  value malo "x {{y}}"\n  transition mal 50ms\n  effect mio target\n    play beat on otro\n`;
    const { errors } = parseOak(text);
    expect(errors.map((e) => e.line)).toEqual([4, 5, 6, 6, 8]);
    expect(errors[0]?.message).toContain('weight');
    expect(errors[0]).toMatchObject({ line: 4, col: 22 });
    expect(errors[1]?.message).toContain('{{y}}');
    expect(errors[1]?.path).toBe('packages.acme/bad.values.malo');
    expect(errors[4]?.message).toBe(lookTexts().effectTarget);
  });

  test('empty or bad package names and versions are syntax errors', () => {
    for (const line of ['package acme 2', 'package acme/x 0', 'package acme/xx 10000', 'package acme/xx nope']) {
      const { errors } = parseOak(`flow format 4\n${line}\n`);
      expect(errors.length, line).toBeGreaterThan(0);
    }
  });

  test('templates read every kind of box field and reject id and place', () => {
    const data = round('flow format 4\ntemplate t [label: "L", kind: database, tech: postgres, status: prop, class: [a, b], w: 160, h: 70, stroke: red, font: mono, fill: "#ffeedd", textColor: amber, shadow: soft, box3d, as: t2]\n');
    expect(data.templates).toEqual({
      t: { label: 'L', kind: 'database', tech: 'postgres', status: 'prop', class: ['a', 'b'], w: 160, h: 70, stroke: 'red', font: 'mono', fill: '#ffeedd', textColor: 'amber', shadow: 'soft', box3d: true, as: 't2' },
    });
    for (const field of ['id: x', 'x: 1', 'y: 2', 'locked']) {
      const r = parseOak(`flow format 4\ntemplate t [${field}]\n`);
      expect(r.errors.length, field).toBeGreaterThan(0);
    }
  });

  test('as is read in every box kind that takes it', () => {
    for (const text of [
      'flow format 4\na [as: service]\n',
      'architecture format 4\na "A" [as: brand.service]\n',
      'state format 4\nstate a [as: s]\n',
      'class format 4\nclass A [as: c]\n',
      'er format 4\nentity e [as: t]\n',
      'sequence format 4\nparticipant p "P" [as: x]\n',
    ]) {
      const data = round(text);
      expect(JSON.stringify(data)).toContain('"as"');
    }
  });

  test('format 3 rejects the words and fields that need format 4', () => {
    expect(lookTexts().needsFormat(4)).toBeTruthy();
    for (const text of [
      'architecture format 3\nstyle .a [class: b]\n',
      'architecture format 3\na "A" [as: x]\n',
      'architecture format 3\na "A"\na -> b -> c\n',
      'architecture format 3\na "A"\nanimate\n  step\n    run e on a\n',
      'architecture format 3\na "A"\nanimate\n  step\n    show a [with: drop]\n',
      'architecture format 3\nmotion m 1s [ripple: 2]\n  at 0% [scale: 1]\n',
      'architecture format 3\nmotion m 1s\n  at 0% [blur: 2]\n',
    ]) {
      const r = parseOak(text);
      expect(r.errors.map((e) => e.message), text).toContain(lookTexts().needsFormat(4));
    }
    expect(definitionWords(3)).not.toContain('value');
    expect(definitionWords(4)).toEqual(expect.arrayContaining(['value', 'template', 'transition', 'effect', 'package']));
    expect(meantFormat('value', 'x "y"')).toBe(4);
    expect(meantFormat('template', 'x [tech: y]')).toBe(4);
    expect(meantFormat('transition', 'drop 500ms')).toBe(4);
    expect(meantFormat('effect', 'alert target')).toBe(4);
    expect(meantFormat('package', 'acme/kit 1')).toBe(4);
  });

  test('a value cannot contain a placeholder and a template cannot be empty of sense', () => {
    expect(parseOak('flow format 4\nvalue x "a {{y}}"\n').errors[0]?.message).toContain('{{y}}');
    expect(parseOak('flow format 4\nvalue Bad "x"\n').errors.length).toBeGreaterThan(0);
  });
});

describe('chains', () => {
  test('one connection for each arrow, with the text and fields on all of them', () => {
    const data = round(`flow right format 4
web -> api -> db : reads [kind: sync, weight: 2]
db -> api : writes
`);
    expect(data.edges).toEqual([
      { from: 'web', to: 'api', label: 'reads', kind: 'sync', weight: 2 },
      { from: 'api', to: 'db', label: 'reads', kind: 'sync', weight: 2 },
      { from: 'db', to: 'api', label: 'writes' },
    ]);
    expect(toOak(data)).toContain('web -> api -> db : reads [kind: sync, weight: 2]');
  });

  test('cycles, self loops and neighbours that were two lines are joined and read back', () => {
    const text = `flow format 4
a -> b -> a -> b : go
c -> c -> c : s
d -> e : x
e -> f : y
`;
    const data = round(text);
    expect(data.edges).toEqual([
      { from: 'a', to: 'b', label: 'go' },
      { from: 'b', to: 'a', label: 'go' },
      { from: 'a', to: 'b', label: 'go' },
      { from: 'c', to: 'c', label: 's' },
      { from: 'c', to: 'c', label: 's' },
      { from: 'd', to: 'e', label: 'x' },
      { from: 'e', to: 'f', label: 'y' },
    ]);
    const written = toOak(data);
    expect(written).toContain('a -> b -> a -> b : go');
    expect(written).toContain('c -> c -> c : s');
    const two = round('flow format 4\na -> b : x [ret]\nb -> c : x [ret]\na -> b : x [ret]\n');
    expect(two.edges).toEqual([
      { from: 'a', to: 'b', label: 'x', kind: 'ret' },
      { from: 'b', to: 'c', label: 'x', kind: 'ret' },
      { from: 'a', to: 'b', label: 'x', kind: 'ret' },
    ]);
    expect(toOak(two)).toContain('a -> b -> c : x [kind: ret]');
  });

  test('arrows that differ, texts that differ or fields that differ stay on separate lines', () => {
    const data = round(`flow format 4
a -> b : x
b -> c : y
c -> d <-> d : x
e -> f : x [weight: 2]
f -> g : x [weight: 3]
g -> h
i -> j
`);
    expect(toOak(data)).toContain('a -> b : x\nb -> c : y\nc -> d : x\nd <-> d : x\n');
    expect(toOak(data)).toContain('e -> f : x [weight: 2]\nf -> g : x [weight: 3]\n');
  });

  test('quoted ids and texts with arrows and braces', () => {
    const data = round(`flow format 4
"a b" -> "c d" -> e : "x -> y"
e -> "a b" : "{{version}}"
`);
    expect(data.edges).toEqual([
      { from: 'a b', to: 'c d', label: 'x -> y' },
      { from: 'c d', to: 'e', label: 'x -> y' },
      { from: 'e', to: 'a b', label: '{{version}}' },
    ]);
  });

  test('class and er chains with arrows and cardinalities', () => {
    const cls = round(`class format 4
class A
class B
class C
A --|> B --|> C : inherits
A "1" --> "*" B "1" --> "*" C : uses
A --> B
B --> C
`);
    expect(cls.relations).toEqual([
      { from: 'A', to: 'B', kind: 'inheritance', label: 'inherits' },
      { from: 'B', to: 'C', kind: 'inheritance', label: 'inherits' },
      { from: 'A', to: 'B', kind: 'association', fromCard: '1', toCard: '*', label: 'uses' },
      { from: 'B', to: 'C', kind: 'association', fromCard: '1', toCard: '*', label: 'uses' },
      { from: 'A', to: 'B', kind: 'association' },
      { from: 'B', to: 'C', kind: 'association' },
    ]);
    expect(toOak(cls)).toContain('A --|> B --|> C : inherits');
    expect(toOak(cls)).toContain('A "1" --> "*" B "1" --> "*" C : uses');
    const er = round(`er format 4
entity users
entity orders
entity items
users ||--o{ orders ||--o{ items : has
users -> orders -> items : plain
`);
    expect(er.relations).toEqual([
      { from: 'users', to: 'orders', fromCard: 'one', toCard: 'zero-many', identifying: true, label: 'has' },
      { from: 'orders', to: 'items', fromCard: 'one', toCard: 'zero-many', identifying: true, label: 'has' },
      { from: 'users', to: 'orders', label: 'plain' },
      { from: 'orders', to: 'items', label: 'plain' },
    ]);
    expect(toOak(er)).toContain('users ||--o{ orders ||--o{ items : has');
    expect(toOak(er)).toContain('users -> orders -> items : plain');
  });

  test('a sequence has one message per line and says so', () => {
    const r = parseOak('sequence format 4\nparticipant a\nparticipant b\na -> b -> a : x\n');
    expect(r.errors).toEqual([expect.objectContaining({ line: 4, col: 8, message: dslTexts().sequence.noChains })]);
  });

  test('each connection of a chain is marked at its own arrow', () => {
    const line = 'web -> api -> db : reads';
    const r = parseOak(`flow format 4\n${line}\n`);
    expect(r.errors).toEqual([]);
    expect(r.locate(['edges', 0])).toEqual({ line: 2, col: 5, endCol: 7 });
    expect(r.locate(['edges', 1])).toEqual({ line: 2, col: 12, endCol: 14 });
    const cls = parseOak('class format 4\nclass A\nclass B\nclass C\nA --|> B --|> C\n');
    expect(cls.locate(['relations', 0])).toEqual({ line: 5, col: 3, endCol: 7 });
    expect(cls.locate(['relations', 1])).toEqual({ line: 5, col: 10, endCol: 14 });
    const er = parseOak('er format 4\nentity a\nentity b\nentity c\na ||--o{ b ||--o{ c\n');
    expect(er.locate(['relations', 0])).toEqual({ line: 5, col: 3, endCol: 9 });
    expect(er.locate(['relations', 1])).toEqual({ line: 5, col: 12, endCol: 18 });
  });
});

describe('chains that are easy to break', () => {
  test('arrows that point back keep who is the owner, and are written the other way round', () => {
    const data = round('class format 4\nclass A\nclass B\nclass C\nA <|-- B <|-- C : x\nA "1" <-- "*" B "1" <-- "*" C\n');
    expect(data.relations).toEqual([
      { from: 'B', to: 'A', kind: 'inheritance', label: 'x' },
      { from: 'C', to: 'B', kind: 'inheritance', label: 'x' },
      { from: 'B', to: 'A', kind: 'association', fromCard: '*', toCard: '1' },
      { from: 'C', to: 'B', kind: 'association', fromCard: '*', toCard: '1' },
    ]);
  });

  test('a class in quotes is not joined where it would be read as a cardinality', () => {
    const data = round('class format 4\nclass A\nclass "B x"\nclass C\nA "2" --> "B x"\n"B x" "2" --> C\n');
    expect(toOak(data)).toContain('A "2" --> "B x"\n"B x" "2" --> C');
  });

  test('before format 4 only the first connection of a chain is read, with one error on the second arrow', () => {
    for (const [head, key] of [['flow format 3', 'edges'], ['architecture', 'edges'], ['state format 2', 'transitions'], ['er format 3', 'relations'], ['class format 3', 'relations']] as const) {
      const { data, errors } = parseOak(`${head}\na -> b -> c : x\n`.replace(/->/g, head.startsWith('class') ? '-->' : '->'));
      const [first] = errors;
      expect(errors, head).toHaveLength(1);
      expect(first).toMatchObject({ line: 2, col: head.startsWith('class') ? 9 : 8, message: lookTexts().needsFormat(4) });
      expect((data as JsonObject)[key]).toMatchObject([{ from: 'a', to: 'b', label: 'x' }]);
    }
  });

  test('a sequence keeps the first message of a chain', () => {
    const { data } = parseOak('sequence format 4\nparticipant a\nparticipant b\na -> b -> a : x\n');
    expect((data as JsonObject).steps).toEqual([{ from: 'a', to: 'b', label: 'x' }]);
  });

  test('a mistake of a chain is said once, on its own place', () => {
    const said = (line: string): [number, number][] => parseOak(`flow format 4\n${line}\n`).errors.map(({ line: no, col }) => [no, col]);
    expect(said('a -> b -> c [foo: 1]')).toEqual([[2, 14]]);
    expect(said('a -> b -> c hola')).toEqual([[2, 13]]);
    expect(said('a -> b ->')).toEqual([[2, 8]]);
    expect(said('a -> b -> c :')).toEqual([[2, 13]]);
  });

  test('neighbours that differ in the order of their fields are the same', () => {
    const doc: JsonObject = { type: 'flow', format: 4, nodes: [], edges: [{ from: 'a', to: 'b', label: 'x', weight: 2 }, { weight: 2, to: 'c', label: 'x', from: 'b' }] };
    const text = toOak(doc);
    expect(text).toContain('a -> b -> c : x [weight: 2]');
    expect(read(text)).toEqual(doc);
  });
});

describe('a transition in a state diagram', () => {
  const definition = 'transition drop 500ms\n  at 0% [opacity: 0]\n';

  test('is an error on its line, and no connection is lost', () => {
    for (const text of [`state format 4\n${definition}state a\na -> b\n`, `state format 4\nstate a\na -> b\n${definition}`]) {
      const { data, errors } = parseOak(text);
      expect(errors.map(({ message, col }) => [message, col])).toEqual([[dslTexts().four.transitionInState, 1]]);
      expect((data as JsonObject).transitions).toEqual([{ from: 'a', to: 'b' }]);
    }
  });

  test('goes in a package, or on the root of its pages file', () => {
    round(`state format 4\npackage acme/kit 1\n${definition.replace(/^/gm, '  ').trimEnd()}\nstate a\na -> b\n`);
    round(`pages "X" [format: 4]\n${definition}\npage a "A"\n  state\n  state a\n  a -> b\n`);
  });
});

describe('actions and movement of format 4', () => {
  test('run, with: name, blur, glow, burst colour, figure, ripple and shine', () => {
    const data = round(`architecture right format 4

transition drop 500ms
  at 0% [y: -60, opacity: 0]
effect alert target
  play beat on target [times: 2]
    set target [stroke: red]

motion beat 600ms [burst: 4, burstColor: brand, burstFigure: star, ripple: 2, shine]
  at 0% [scale: 1, blur: 2, glow: 4]
  at 100% [scale: 1.2]

api "API"
web -> api : reads

animate scene
  step : Look
    run alert on api
    show worker [with: drop]
    set api [blur: 2, glow: 3]
`);
    expect(data.motions).toEqual({ beat: { durationMs: 600, frames: [{ at: 0, scale: 1, blur: 2, glow: 4 }, { at: 100, scale: 1.2 }], burst: 4, burstColor: 'brand', burstFigure: 'star', ripple: 2, shine: true } });
    expect(data.animate).toMatchObject({ preset: 'scene', steps: [{ label: 'Look', actions: [
      { do: 'run', effect: 'alert', on: 'api' },
      { do: 'show', on: ['worker'], with: 'drop' },
      { do: 'set', on: 'api', look: { blur: 2, glow: 3 } },
    ] }] });
    expect(toOak(data)).toContain('    run alert on api\n    show worker [with: drop]\n    set api [blur: 2, glow: 3]');
  });

  test('qualified names of packages work in run, play, with, as, class and colours', () => {
    const data = round(`flow format 4
package acme/brand 1
  color critical "#c33c00"
value x "1"
template t [tech: x]
style .a [class: brand.b, opacity: 0.5, fill: brand.critical, stroke: brand.critical, motion: brand.beat]
motion beat 500ms [burstColor: brand.critical]
  at 0% [scale: 1, fill: brand.critical]
effect alert target
  play brand.beat on target
  show target [with: brand.drop]
  set target [stroke: brand.critical]
transition drop 400ms
  at 0% [opacity: 0]
packet p [color: brand.critical]
api "A" [as: brand.t, class: brand.a]
animate
  step
    run brand.alert on api
    play brand.beat on api
    show api [with: brand.drop]
    send brand.p api -> api
`);
    const text = toOak(data);
    expect(text).toContain('run brand.alert on api');
    expect(text).toContain('play brand.beat on api');
    expect(text).toContain('show api [with: brand.drop]');
    expect(text).toContain('send brand.p api -> api');
    expect(text).toContain('as: brand.t');
    expect(text).toContain('class: brand.a');
    expect(text).toContain('stroke: brand.critical');
    expect(text).toContain('burstColor: brand.critical');
  });

  test('the packages of the actions stay in lines, also in an effect and in what comes after an action', () => {
    const text = 'flow right format 4\n\neffect e target\n  play brand.beat on target\n    play brand.beat on target\n\na "A"\nb "B"\n\na -> b\n\nanimate scene\n  step\n    send brand.p a -> b\n      play brand.beat on a\n    camera follow brand.p\n';
    const { data, errors } = parseOak(text);
    expect(errors).toEqual([]);
    expect(toOak(data)).toBe(text);
  });

  test('actions without a format in the file go in lines, as always', () => {
    const data: JsonObject = { type: 'flow', nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }], animate: { preset: 'scene', steps: [{ actions: [{ do: 'send', packet: 'p', path: ['a', 'b'] }] }] } };
    expect(toOak(data)).toContain('animate scene\n  step\n    send p a -> b\n');
  });

  test('invalid run, with name, blur and glow data fall back to set', () => {
    const bad: JsonObject = { type: 'flow', format: 4, nodes: [{ id: 'a' }], edges: [], animate: { steps: [{ ids: ['a'], actions: [{ do: 'run', effect: 'no existe', on: 'a' }] }] } };
    const text = toOak(bad);
    expect(text).toContain('set animate:');
    expect(read(text)).toEqual(bad);
  });
});

describe('set keeps what a line cannot say', () => {
  test('invalid definitions go to set and come back', () => {
    const extras: JsonObject[] = [
      { values: { Bad: 'x' } },
      { values: { malo: 'a {{y}}' } },
      { templates: { t: { id: 'x' } } },
      { transitions: { drop: { durationMs: 50, frames: [] } } },
      { effects: { a: { actions: [{ do: 'run', effect: 'b', on: 'target' }] } } },
      { packages: { 'acme/xx': { version: 1, order: 1, colors: {} } } },
      { packages: { 'acme/xx': { version: 1, order: 1, license: 'nope' } } },
    ];
    for (const extra of extras) {
      const doc: JsonObject = { type: 'flow', format: 4, nodes: [], edges: [], ...extra };
      const text = toOak(doc);
      expect(text, JSON.stringify(extra)).toMatch(/set (values|templates|transitions|effects|packages):/);
      expect(read(text)).toEqual(doc);
    }
  });

  test('a field of a template that the text does not know is never lost, also inside a package', () => {
    const templates: JsonObject[] = [{ foo: 1 }, { tech: 5 }, { w: true }, { constructor: 'x' }];
    for (const template of templates) {
      const places: JsonObject[] = [{ templates: { t: template } }, { packages: { 'acme/xx': { version: 1, order: 1, templates: { t: template } } } }];
      for (const extra of places) {
        const doc: JsonObject = { type: 'flow', format: 4, nodes: [], edges: [], ...extra };
        expect(read(toOak(doc)), JSON.stringify(template)).toEqual(doc);
      }
    }
  });

  test('an effect without actions stays in its line', () => {
    const data = round('flow format 4\neffect one target\neffect two target\n  show target\n');
    expect(toOak(data)).toContain('effect one target\neffect two target\n  show target\n');
  });

  test('what an older format cannot say in a line goes in set', () => {
    const docs: JsonObject[] = [
      { type: 'flow', format: 3, nodes: [], edges: [], motions: { m: { durationMs: 500, frames: [{ at: 0, blur: 2 }] } } },
      { type: 'flow', format: 3, nodes: [], edges: [], motions: { m: { durationMs: 500, frames: [], ripple: 2 } } },
      { type: 'flow', format: 3, nodes: [], edges: [], styles: { '.a': { order: 1, class: 'b' } } },
      { type: 'flow', format: 3, nodes: [], edges: [], animate: { steps: [{ actions: [{ do: 'show', on: ['a'], with: 'drop' }] }] } },
      { type: 'flow', format: 2, nodes: [], edges: [], packets: { p: { headers: true } } },
      { type: 'flow', format: 2, nodes: [], edges: [], motions: { m: { durationMs: 500, frames: [{ at: 0, scaleX: 2 }] } } },
    ];
    for (const doc of docs) {
      const text = toOak(doc);
      expect(text).toMatch(/set (motions|styles|packets|animate):/);
      expect(read(text)).toEqual(doc);
    }
  });

  test('a package that cannot be a block is kept whole with set', () => {
    const doc: JsonObject = { type: 'flow', format: 4, nodes: [], edges: [], packages: { 'acme/xx': { version: 1, order: 1, styles: { '.a': { order: 1, weight: 90 } } } } };
    const text = toOak(doc);
    expect(text).toContain('set packages:');
    expect(read(text)).toEqual(doc);
  });
});

describe('hostile names', () => {
  test('constructor is a name like another one in every list', () => {
    const text = `flow format 4
value constructor "1"
template constructor [tech: x]
transition constructor 500ms
  at 0% [opacity: 0]
effect constructor target
  show target [with: fade]
package acme/xx 1
  color constructor "#111111"
  style .constructor [fill: red]
  motion constructor 500ms
    at 0% [scale: 1]
  transition constructor 500ms
    at 0% [opacity: 0]
  value constructor "2"
  template constructor [tech: y]
`;
    const data = round(text);
    const has = (owner: unknown, key: string): boolean => isObject(owner) && Object.hasOwn(owner, key);
    expect(has(data.values, 'constructor')).toBe(true);
    expect(has(data.templates, 'constructor')).toBe(true);
    expect(has(data.transitions, 'constructor')).toBe(true);
    expect(has(data.effects, 'constructor')).toBe(true);
    const copy = isObject(data.packages) ? data.packages['acme/xx'] : undefined;
    expect(has(copy, 'colors')).toBe(true);
    expect(has(isObject(copy) ? copy.colors : undefined, 'constructor')).toBe(true);
    expect(has(isObject(copy) ? copy.styles : undefined, '.constructor')).toBe(true);
    expect(has(isObject(copy) ? copy.motions : undefined, 'constructor')).toBe(true);
  });

  test('__proto__ is refused as a name and never changes a prototype', () => {
    const own = (value: unknown): boolean => {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return value !== null && !Array.isArray(value);
      return Object.getPrototypeOf(value) === Object.prototype;
    };
    for (const text of ['flow format 4\nvalue __proto__ "x"\n', 'flow format 4\ntemplate __proto__ [tech: x]\n', 'flow format 4\nstyle .__proto__ [fill: red]\n', 'flow format 4\ncolor __proto__ "#111111"\n']) {
      const { data, errors } = parseOak(text);
      expect(errors.length, text).toBeGreaterThan(0);
      const lists = ['values', 'templates', 'styles', 'colors'].map((key) => (data as JsonObject | undefined)?.[key]).filter((value) => value !== undefined);
      for (const found of lists) expect(own(found)).toBe(true);
    }
  });
});

const PROPERTY_FILES: [string, string][] = [
  ['architecture values', `architecture right format 4\n\nvalue version "2.1"\ntemplate service [tech: nestjs, class: critical]\nstyle .soft [class: critical, opacity: 0.5]\napi "API {{version}}" [as: service]\n`],
  ['flow chain', 'flow format 4\nweb -> api -> db -> cache : reads [kind: sync, weight: 2]\n'],
  ['flow cycle', 'flow format 4\na -> b -> a -> b : back\n'],
  ['flow self loop', 'flow format 4\na -> a -> a : s\n'],
  ['flow arrows', 'flow format 4\na -> b <-> c <-> d : both\n'],
  ['flow labels', 'flow format 4\na -> b -> c : "x -> y"\nb -> c : "{{version}}"\n'],
  ['flow quoted', 'flow format 4\n"a b" -> "c d" -> "e f" : "con texto"\n'],
  ['architecture comments', 'architecture right format 4 # cabecera\n# comentario\nvalue v "1" # otro\napi "API {{v}}" # nodo\n'],
  ['state chain', 'state format 4\nstate a\nstate b\nstate c\na -> b -> c : go\n'],
  ['class chain', 'class format 4\nclass A\nclass B\nclass C\nA --|> B --|> C : inherits\n'],
  ['class cards chain', 'class format 4\nclass A\nclass B\nclass C\nA "1" --> "*" B "1" --> "*" C : uses\n'],
  ['er chain', 'er format 4\nentity a\nentity b\nentity c\na ||--o{ b ||--o{ c : has\n'],
  ['er arrows chain', 'er format 4\nentity a\nentity b\nentity c\na -> b -> c : plain\n'],
  ['sequence participant as', 'sequence format 4\nparticipant cli "CLI" [as: service]\nparticipant api\ncli -> api : GET /orders/{id}\n'],
  ['architecture chain attrs', 'architecture right format 4\napi "API"\ndb "DB"\napi -> db : sql [kind: sync, weight: thick, line: dashed, color: blue]\n'],
  ['architecture latency chain', 'architecture format 4\napi "API"\ndb "DB"\ncache "Cache"\napi -> db -> cache : x [latency: 20ms]\n'],
  ['effect play set', 'flow format 4\neffect alert target\n  play beat on target [times: 2]\n    set target [stroke: red]\n'],
  ['effect show target', 'flow format 4\ntransition drop 500ms\n  at 0% [y: -60, opacity: 0]\neffect showit target\n  show target [with: drop]\n'],
  ['transition points', 'flow format 4\ntransition drop 500ms\n  at 0% [y: -60, opacity: 0]\n  at 100% [y: 0, opacity: 1]\n'],
  ['motion new fields', 'flow format 4\nmotion beat 600ms [burst: 4, burstColor: brand, burstFigure: star, ripple: 2, shine]\n  at 0% [scale: 1, blur: 2, glow: 4]\n  at 100% [scale: 1.2, blur: 0]\n'],
  ['motion every figure drop', 'flow format 4\nmotion m 500ms [burst: 4, burstFigure: drop]\n  at 50% [scale: 1, glow: 8]\n'],
  ['motion every figure circle', 'flow format 4\nmotion m 500ms [burst: 4, burstFigure: circle]\n  at 50% [scale: 1, blur: 6]\n'],
  ['motion every figure square', 'flow format 4\nmotion m 500ms [burst: 4, burstFigure: square, ripple: 5]\n  at 50% [scale: 1]\n'],
  ['motion every figure heart', 'flow format 4\nmotion m 500ms [burst: 4, burstFigure: heart, ripple: 1]\n  at 50% [scale: 1]\n'],
  ['animate run with set', 'flow format 4\napi "API"\nanimate scene\n  step : Look\n    run alert on api\n    show api [with: fade]\n    set api [blur: 2, glow: 3]\n'],
  ['animate transitions', 'flow format 4\ntransition drop 500ms\n  at 0% [y: -60, opacity: 0]\napi "API"\nanimate\n  step : Go\n    show api [with: drop]\n    hide api [with: drop]\n'],
  ['packages two', 'flow format 4\n\npackage acme/one 1\n  color a "#111111"\n\npackage acme/two 2 [title: "Two", author: "A", license: "MIT", hash: "h"]\n  color b "#222222"\n'],
  ['package everything', `architecture format 4\n\n${PACKAGE_ALL}\n\napi "API" [as: kit.service]\n`],
  ['package every isolated', `flow format 4\n\n${PACKAGE_ALL}\n`],
  ['package empty', 'flow format 4\npackage acme/empty 1\n'],
  ['package order', 'flow format 4\n\npackage acme/aa 2 [order: 2]\n  color a "#111111"\n\npackage acme/bb 1 [order: 1]\n  color b "#222222"\n'],
  ['pages shared', `pages "X" [format: 4]\n\nvalue version "2.1"\ntemplate service [tech: nestjs, class: critical]\nstyle .soft [class: critical, opacity: 0.5]\ntransition drop 500ms\n  at 0% [y: -60, opacity: 0]\neffect alert target\n  play beat on target [times: 2]\n\npackage acme/kit 1\n  color brand "#c33c00"\n\npage a "A"\n  architecture right\n  api "A" [as: service]\n  web -> api -> db : reads\n`],
  ['pages comments', 'pages "X" [format: 4] # doc\n\npage a "A"\n  flow right\n  # dentro\n  a -> b -> c : reads\n'],
  ['pages two pages', 'pages "X" [format: 4]\n\nvalue v "1"\n\npage a "A"\n  flow\n  a "A {{v}}"\npage b "B"\n  state\n  s1 -> s2 -> s3\n'],
  ['template all fields', 'flow format 4\ntemplate t [label: "L", kind: database, tech: postgres, status: prop, class: [a, b], w: 160, h: 70, stroke: red, font: mono, fill: "#ffeedd", textColor: amber, shadow: soft, box3d, as: t2]\n'],
  ['value braces', 'flow format 4\nvalue base "A -> B"\nvalue other "B"\napi "API {{base}}"\napi -> b : "{{other}}"\n'],
  ['quoted ids chain', 'flow format 4\n"a b" -> "c d" -> "e f" : "con texto"\n'],
  ['long chain with comment', 'flow format 4\n# chain\na -> b -> c -> d -> e -> a : round\n'],
  ['flow states all boxes as', 'flow format 4\na "A" [as: brand.service]\nb [as: brand.worker]\n'],
  ['state nested as', 'state format 4\nstate outer [as: x]\n  state inner [as: y]\nouter -> inner : go\n'],
  ['class attributes as', 'class format 4\nclass A "A" [as: t1]\n  +id: UUID\n  +total(): Money\nA --> B : has\n'],
  ['er columns as', 'er format 4\nentity users [as: t2]\n  id uuid [pk]\nentity orders\nusers ||--o{ orders : hace\n'],
  ['architecture zones chain', 'architecture right format 4\nzone z "Z"\n  api "API" [tech: postgres]\n  db "DB"\napi -> db -> cache : goes\n'],
  ['effect nested then', 'flow format 4\neffect e target\n  send p target -> target\n    play m on target\n      set target [fill: red, over: 300ms]\n'],
];

describe('property: text -> data -> text -> data', () => {
  test('there are at least 40 files that mix everything', () => {
    expect(PROPERTY_FILES.length).toBeGreaterThanOrEqual(40);
    expect(PROPERTY_FILES.some(([, text]) => text.includes('package '))).toBe(true);
    expect(PROPERTY_FILES.some(([, text]) => text.includes('pages '))).toBe(true);
    expect(PROPERTY_FILES.some(([, text]) => text.includes('#'))).toBe(true);
    expect(PROPERTY_FILES.some(([, text]) => text.includes('{{'))).toBe(true);
    expect(PROPERTY_FILES.some(([, text]) => text.includes('->'))).toBe(true);
  });

  test.each(PROPERTY_FILES)('%s', (_name, text) => {
    const first = parseOak(text);
    expect(first.errors, text).toEqual([]);
    const data1 = first.data;
    const text1 = toOak(data1);
    const second = parseOak(text1);
    expect(second.errors, text1).toEqual([]);
    const data2 = second.data;
    expect(data2).toEqual(data1);
    const text2 = toOak(data2);
    expect(text2).toBe(text1);
  });
});
