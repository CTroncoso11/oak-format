import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseOak } from '../../dsl/index.js';
import { langFrom } from '../../i18n/lang.js';
import { expandFour } from '../../model/four/expand.js';
import { isObject } from '../../model/model.js';
import { objects } from '../../model/parts/common.js';
import { atCaret, chosen, nameOf } from '../../test-utils/menu.js';
import { menuAt } from '../menu-at.js';
import type { Menu, MenuItem } from '../types.js';

const HEAD = 'architecture right format 4\n';

/** The menu that a person asked for. */
const open = (marked: string): Menu | undefined => {
  const { text, caret } = atCaret(marked);
  return menuAt(text, caret, { isManual: true });
};

/** The menu that opens while a person writes. */
const writing = (marked: string): string[] => {
  const { text, caret } = atCaret(marked);
  return (menuAt(text, caret)?.items ?? []).map(nameOf);
};

/** What is drawn, without the definitions. */
const drawn = (text: string): unknown => {
  const { data, errors } = parseOak(text);
  if (errors.length > 0 || !isObject(data)) throw new Error(`${errors.map(({ message }) => message).join()}\n${text}`);
  const { values: _values, templates: _templates, effects: _effects, nodes, ...rest } = expandFour(data);
  return { ...rest, nodes: objects(nodes).map((node) => ({ ...node, class: [node.class ?? []].flat() })) };
};

const take = (marked: string, name: string): string => {
  const { text } = atCaret(marked);
  const menu = open(marked);
  const item: MenuItem | undefined = menu?.items.find((one) => nameOf(one) === name);
  if (!menu || !item) throw new Error(`${name} is not in ${(menu?.items ?? []).map(nameOf).join(', ')}`);
  return chosen(text, menu, item).text;
};

const has = (marked: string, name: string): boolean => (open(marked)?.items ?? []).some((one) => nameOf(one) === name);

beforeEach(() => langFrom(() => 'en'));
afterEach(() => langFrom(() => 'es'));

describe('the actions of the menu that write format 4', () => {
  it('makes a template from the box of the caret and leaves it with as', () => {
    const text = `${HEAD}api "API" [tech: nestjs]|`;
    expect(has(text, 'Make a template from this box')).toBe(true);
    expect(take(text, 'Make a template from this box')).toBe(`${HEAD}template api [tech: nestjs]\n\napi "API" [as: api]`);
    expect(take(`${HEAD}api "API" [tech: nestjs] @ 40,80|`, 'Make a template from this box')).toBe(
      `${HEAD}template api [tech: nestjs]\n\napi "API" [as: api] @ 40,80`,
    );
    expect(has(`${HEAD}api "API" [as: service]|`, 'Make a template from this box')).toBe(false);
  });

  it('makes a constant from the text of the caret', () => {
    const title = `${HEAD}title "Mi tienda"|`;
    expect(has(title, 'Make a constant from this text')).toBe(true);
    expect(take(title, 'Make a constant from this text')).toBe(`${HEAD}value mi-tienda "Mi tienda"\n\ntitle "{{mi-tienda}}"`);
    const box = `${HEAD}api "A|PI" [tech: nestjs]`;
    expect(take(box, 'Make a constant from this text')).toBe(`${HEAD}value api "API"\n\napi "{{api}}" [tech: nestjs]`);
    expect(take(`${HEAD}title "Hola"|`, 'Make a constant from this text')).toBe(`${HEAD}value hola "Hola"\n\ntitle "{{hola}}"`);
  });

  it('joins neighbouring connections with the same arrow, text and fields in a chain', () => {
    const base = `${HEAD}web "W"\napi "A"\ndb "D"\nweb -> api : reads [weight: 3]\napi -> db : reads [weight: 3]`;
    const text = `${base}|`;
    expect(has(text, 'Join these connections in a chain')).toBe(true);
    expect(take(text, 'Join these connections in a chain')).toBe(`${HEAD}web "W"\napi "A"\ndb "D"\nweb -> api -> db : reads [weight: 3]`);
    const noJoin = `${HEAD}web "W"\napi "A"\ndb "D"\nweb -> api : reads\napi -> db : saves`;
    expect(has(`${noJoin}|`, 'Join these connections in a chain')).toBe(false);
    const cycle = `${HEAD}a "A"\nb "B"\na -> b\nb -> a`;
    expect(take(`${cycle}|`, 'Join these connections in a chain')).toBe(`${HEAD}a "A"\nb "B"\na -> b -> a`);
  });

  it('makes an effect from the actions of the same target in a step', () => {
    const base = `${HEAD}motion beat 600ms\n  at 50% [scale: 1.1]\napi "API"\ndb "DB"\nanimate scene\n  step : "Uno"\n`;
    const marked = `${base}    play beat on api [times: 2]\n    set api [stroke: red]|`;
    expect(has(marked, 'Make an effect of these actions')).toBe(true);
    expect(take(marked, 'Make an effect of these actions')).toBe(
      `${HEAD}motion beat 600ms\n  at 50% [scale: 1.1]\neffect alert target\n  play beat on target [times: 2]\n  set target [stroke: red]\n\napi "API"\ndb "DB"\nanimate scene\n  step : "Uno"\n    run alert on api`,
    );
    const other = `${base}    play beat on api\n    set db [stroke: red]|`;
    expect(take(other, 'Make an effect of these actions')).toBe(
      `${HEAD}motion beat 600ms\n  at 50% [scale: 1.1]\neffect alert target\n  set target [stroke: red]\n\napi "API"\ndb "DB"\nanimate scene\n  step : "Uno"\n    play beat on api\n    run alert on db`,
    );
    expect(has(`${HEAD}effect other target\n  set target [stroke: red]|`, 'Make an effect of these actions')).toBe(false);
  });

  const TEMPLATE = 'Make a template from this box';
  const CONSTANT = 'Make a constant from this text';
  const CHAIN = 'Join these connections in a chain';
  const EFFECT = 'Make an effect of these actions';

  it('never takes the Enter of a person who only ends a line', () => {
    expect(writing(`${HEAD}title "Mi tienda"|`)).toEqual([]);
    expect(writing(`${HEAD}a "A" [tech: nestjs]|`)).toEqual([]);
    expect(writing(`${HEAD}a "A"\nb "B"\na -> b\nb -> a|`)).not.toContain(CHAIN);
    expect(writing(`${HEAD}a "A"|`)[0]).not.toBe(CONSTANT);
  });

  it('leaves the usual menu as it was, with its own actions at the end', () => {
    const lines = ['api "API" |', 'api "API" [|]', 'web "W"\napi "A"\ndb "D"\nweb -> api\napi -> |', 'title "x"\n|', 'api "API" [tech: nestjs, |]'];
    for (const line of lines) {
      const before = writing(`${HEAD.replace('4', '3')}${line}`);
      const now = writing(`${HEAD}${line}`).filter((name) => ![TEMPLATE, CONSTANT, CHAIN, EFFECT].includes(name));
      expect(now, line).toEqual(expect.arrayContaining(before));
      expect(now[0], line).toBe(before[0]);
    }
    expect(writing(`${HEAD}api "API" [tech: nestjs, |]`).at(-1)).toBe(TEMPLATE);
    expect(writing(`${HEAD}api "API" |`).at(-1)).toBe(CONSTANT);
  });

  const SAME: [name: string, text: string][] = [
    [TEMPLATE, 'architecture right format 4\n  # the API\n  api "API" [tech: nestjs, status: ok]| # as it is\n  web "Web"'],
    [TEMPLATE, 'sequence format 4\nactor user "User" [icon: user]|\nservice api "API"\nuser -> api : hi'],
    [TEMPLATE, 'architecture right format 4\ntemplate api [w: 200]\napi "API" [class: big, tech: nestjs, w: 220] @ 40,80|\nstyle .big [weight: 3]'],
    [CONSTANT, 'flow right format 4\na "A|" # note\nb "B"\na -> b : "x"'],
    [CONSTANT, 'flow right format 4\na "A"\nb "B"\na -> b : "The \\"best\\" text"|'],
    [CONSTANT, 'mindmap format 4\nroot "Plan"\n  "123 Uno"|'],
    [CHAIN, 'flow right format 4\na "A"\nb "B"\nc "C"\nd "D"\na -> b -> c : go [weight: thick]\nc <-> d : go [weight: thick]|\nd -> a : go'],
    [CHAIN, 'class format 4\nclass A\nclass B\nclass C\nA --* B|\nB ..> C'],
    [EFFECT, 'flow right format 4\nmotion on 600ms\n  at 50% [scale: 1.1]\nnode on "On"\nx "X"\non -> x\nanimate scene\n  step\n    play on on on|\n    # both\n    set on [color: red]\n      show on [with: fade]\n    show x'],
    [EFFECT, 'architecture right format 4\n  fill "Fill"\n  other "O"\n  animate scene\n    step\n      show other\n      set fill [fill: red]|\n      camera fill [zoom: 2]'],
  ];

  it.each(SAME)('%s draws the same: %s', (name, marked) => {
    const { text } = atCaret(marked);
    const made = take(marked, name);
    expect(made).not.toBe(text);
    expect(drawn(made)).toEqual(drawn(text));
    for (const [comment] of text.matchAll(/# .*/g)) expect(made).toContain(comment);
  });

  it('writes the definition in the page of the caret', () => {
    const text = 'pages [format: 4]\ntemplate shared [w: 200]\npage one "One"\n  flow right\n  a "A" [w: 100]|\npage two "Two"\n  flow right\n  b "B"';
    expect(take(text, TEMPLATE)).toBe('pages [format: 4]\ntemplate shared [w: 200]\npage one "One"\n  flow right\n  template a [w: 100]\n\n  a "A" [as: a]\npage two "Two"\n  flow right\n  b "B"');
  });

  it('is not there where it would lose something', () => {
    expect(has(`${HEAD}api "API"|`, TEMPLATE)).toBe(false);
    expect(has('class format 4\nclass A\nclass B\nA "1" --> "*" B|\nB --> A', CHAIN)).toBe(false);
    expect(has(`${HEAD}a "A"\nb "B"\na -> b # one\nb -> a|`, CHAIN)).toBe(false);
    expect(has(`${HEAD}a "A"\nb "B"\na -> b\n\nb -> a|`, CHAIN)).toBe(false);
    expect(has('sequence format 4\nparticipant a "A"\nparticipant b "B"\na -> b\nb -> a|', CHAIN)).toBe(false);
    expect(has(`${HEAD}a "A"\nb "B"\nanimate scene\n  step\n    show a, b|`, EFFECT)).toBe(false);
    expect(has(`${HEAD}packet p "P"\na "A"\nb "B"\na -> b\nanimate scene\n  step\n    camera follow p|`, EFFECT)).toBe(false);
    expect(has('gitgraph format 4\ncommit "First"|', CONSTANT)).toBe(false);
    expect(has(`${HEAD}shape s rect "Text" @ 0,0|`, CONSTANT)).toBe(false);
    expect(has(`${HEAD.replace('4', '3')}title "Mi tienda"|`, CONSTANT)).toBe(false);
  });

  it('finds them by what they do', () => {
    const { text, caret } = atCaret(`${HEAD}title "Mi tienda"|`);
    expect(menuAt(text, caret, { isManual: true, query: 'constant' })?.items.map(nameOf)).toEqual([CONSTANT]);
    expect(menuAt(text, caret, { isManual: true, query: 'zzz' })).toBeUndefined();
  });
});
