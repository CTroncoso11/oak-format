import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BURST_FIGURES, PACKAGE_LICENSES } from '../model/four/limits.js';
import { langFrom } from '../i18n/lang.js';
import { offered, suggestedAt, taken } from '../test-utils/suggested.js';
import { analyze } from './analyze.js';
import { tonesOf } from './tones.js';
import type { Tone } from './types.js';

const FOUR = `architecture right format 4
value version "2.1"
template service [tech: nestjs]
transition drop 500ms
  at 0% [y: -60, opacity: 0]
effect alert target
  set target [stroke: red]
style .critical [stroke: red, weight: 3]
style .soft [class: critical, opacity: 0.5]
motion beat 600ms
  at 50% [scale: 1.1]
packet order "Order"
package acme/brand 2
  palette teal "#0b4f59" "#7fd1de"
  color ink "#c33c00"
  style .critical [stroke: ink, weight: 3]
  value build "42"
  template backend [tech: nestjs]
  transition fall 400ms
    at 0% [y: -20]
  effect flash target
    set target [opacity: 0.5]
  motion bounce 600ms
    at 50% [scale: 1.1]
  packet parcel "Parcel"
  icon logo "<svg viewBox='0 0 8 8'><path d='M0 0h8v8z'/></svg>"
api "API {{version}}" [as: service]
web "Web"
db "DB"
api -> db : reads
`;

const step = (line: string): string => `${FOUR}animate scene\n  step : "Uno"\n    ${line}`;

const wordsOf = (text: string, no: number): [word: string, tone: Tone][] => {
  const raw = text.split('\n')[no] ?? '';
  return (tonesOf(text)[no] ?? []).map(({ from, to, tone }) => [raw.slice(from, to), tone]);
};
const toneOf = (text: string, no: number, word: string): Tone | undefined => wordsOf(text, no).find(([own]) => own === word)?.[1];
const colorsOf = (text: string, no: number): (string | undefined)[] => (tonesOf(text)[no] ?? []).flatMap(({ color }) => (color === undefined ? [] : [color]));

beforeEach(() => langFrom(() => 'en'));
afterEach(() => langFrom(() => 'es'));

describe('the words of format 4', () => {
  it('offers its definitions in a file of format 4 only', () => {
    for (const word of ['package', 'value', 'template', 'transition', 'effect']) {
      expect(offered('architecture right format 4\n|'), word).toContain(word);
      expect(offered('architecture right format 3\n|'), word).not.toContain(word);
      expect(suggestedAt(`architecture right format 4\n|`)?.items.find(({ label }) => label === word)?.help, word).not.toBe('');
    }
  });

  it('writes definitions that read without a new problem', () => {
    const header = 'flow right format 4\n';
    for (const word of ['package', 'value', 'template', 'transition', 'effect']) {
      const item = suggestedAt(`${header}|`)?.items.find(({ label }) => label === word);
      if (!item) throw new Error(`no ${word}`);
      const made = `${header}${item.insert}\n\nx "X"\n`;
      expect(analyze(made).problems.filter(({ isNotice }) => !isNotice), word).toEqual([]);
    }
  });

  it('gives a colour to each new line and key', () => {
    const text = `architecture right format 4
package acme/brand 2 [title: "Acme", author: "Acme", license: "MIT", hash: "abc"]
  palette teal "#0b4f59" "#7fd1de"
  color ink "#c33c00"
  style .critical [stroke: ink, weight: 3]
  value build "42"
  template backend [tech: nestjs, class: critical]
  transition fall 400ms
    at 0% [y: -20, opacity: 0]
  effect flash target
    set target [opacity: 0.5]
style .soft [class: critical, opacity: 0.5]
value version "2.1"
template service [tech: nestjs]
motion beat 600ms [burst: 12, burstColor: red, burstFigure: star, ripple: 3, shine]
transition drop 500ms
  at 0% [y: -60, opacity: 0]
effect alert target
  play beat on target [times: 2]
api "API {{version}}" [as: service]
show db [with: drop]
animate scene
  step : "Uno"
    run alert on api
    set api [blur: 4, glow: 8]
    show db [with: drop]`;
    expect(toneOf(text, 1, 'package')).toBe('keyword');
    expect(toneOf(text, 1, 'acme/brand')).toBe('id');
    expect(toneOf(text, 1, 'license')).toBe('key');
    expect(toneOf(text, 1, '"MIT"')).toBe('string');
    expect(toneOf(text, 2, 'palette')).toBe('keyword');
    expect(toneOf(text, 2, 'teal')).toBe('id');
    expect(colorsOf(text, 2)).toEqual(['#0b4f59', '#7fd1de']);
    expect(toneOf(text, 3, 'color')).toBe('keyword');
    expect(toneOf(text, 4, 'style')).toBe('keyword');
    expect(toneOf(text, 4, '.critical')).toBe('id');
    expect(toneOf(text, 4, 'ink')).toBe('value');
    expect(toneOf(text, 5, 'value')).toBe('keyword');
    expect(toneOf(text, 6, 'template')).toBe('keyword');
    expect(toneOf(text, 7, 'transition')).toBe('keyword');
    expect(toneOf(text, 8, 'at')).toBe('keyword');
    expect(toneOf(text, 9, 'effect')).toBe('keyword');
    expect(toneOf(text, 9, 'target')).toBe('keyword');
    expect(toneOf(text, 10, 'target')).toBe('keyword');
    expect(toneOf(text, 11, 'class')).toBe('key');
    expect(toneOf(text, 11, 'critical')).toBe('value');
    expect(toneOf(text, 14, 'motion')).toBe('keyword');
    expect(toneOf(text, 14, 'burstColor')).toBe('key');
    expect(toneOf(text, 14, 'red')).toBe('value');
    expect(toneOf(text, 14, 'burstFigure')).toBe('key');
    expect(toneOf(text, 14, 'star')).toBe('value');
    expect(toneOf(text, 14, 'shine')).toBe('key');
    expect(colorsOf(text, 14)).toContain('#b23a48');
    expect(toneOf(text, 18, 'target')).toBe('keyword');
    expect(toneOf(text, 19, 'as')).toBe('key');
    expect(toneOf(text, 19, 'service')).toBe('value');
    expect(toneOf(text, 20, 'with')).toBe('key');
    expect(toneOf(text, 20, 'drop')).toBe('value');
    expect(toneOf(text, 23, 'run')).toBe('keyword');
    expect(toneOf(text, 23, 'alert')).toBe('id');
    expect(toneOf(text, 23, 'on')).toBe('keyword');
    expect(toneOf(text, 24, 'blur')).toBe('key');
    expect(toneOf(text, 24, '4')).toBe('number');
    expect(toneOf(text, 24, 'glow')).toBe('key');
    expect(toneOf(text, 25, 'with')).toBe('key');
    expect(toneOf(text, 25, 'drop')).toBe('value');
  });

  it('paints the names of values inside texts, only from format 4 on', () => {
    const text = 'architecture right format 4\ntitle "API {{version}}"';
    expect(wordsOf(text, 1)).toEqual([
      ['title', 'keyword'],
      ['"API ', 'string'],
      ['{{', 'punct'],
      ['version', 'value'],
      ['}}', 'punct'],
      ['"', 'string'],
    ]);
    expect(toneOf('flow right format 3\nvalue "Version"', 1, 'value')).not.toBe('keyword');
    expect(wordsOf('flow format 3\ntitle "API {{version}}"', 1)).toEqual([['title', 'keyword'], ['"API {{version}}"', 'string']]);
    expect(wordsOf('flow format 4\na -> b : lee {{version}} hoy', 1).slice(4)).toEqual([['lee ', 'label'], ['{{', 'punct'], ['version', 'value'], ['}}', 'punct'], [' hoy', 'label']]);
  });

  it('paints the target of an effect, also when a step has the same line', () => {
    const text = 'flow format 4\neffect one target\n  show target\ntarget "T"\nanimate scene\n  step\n  show target\n    show target';
    expect(toneOf(text, 2, 'target')).toBe('keyword');
    expect(toneOf('flow format 4\ntarget "T"\nanimate scene\n  step\n    show target\neffect one target\n    show target', 4, 'target')).toBe('id');
    expect(toneOf('flow format 4\ntarget "T"\nanimate scene\n  step\n    show target\neffect one target\n    show target', 6, 'target')).toBe('keyword');
  });
});

describe('the places of format 4', () => {
  it('offers the values between {{ and }} inside a text', () => {
    expect(offered(`${FOUR}title "API {{ver|}}"`)).toEqual(['version']);
    expect(taken(`${FOUR}title "API {{ver|}}"`, 'version')).toBe(`${FOUR}title "API {{version|}}"`);
    expect(taken(`${FOUR}title "API {{ver|`, 'version')).toBe(`${FOUR}title "API {{version}}|`);
    expect(offered(`${FOUR}title "{{|}}"`)).toEqual(['version', 'build']);
    expect(offered(`${FOUR}api -> db : reads {{|`)).toEqual(['version', 'build']);
    expect(offered(`${FOUR}value other "{{|"`)).toBeUndefined();
  });

  it('offers the templates after as, with the packages', () => {
    const line = `${FOUR}api "API" [as: |]`;
    expect(offered(line)).toEqual(expect.arrayContaining(['service', 'backend', 'brand.backend']));
    expect(taken(line, 'service')).toBe(`${FOUR}api "API" [as: service|]`);
  });

  it('offers the effects after run, and not inside an effect', () => {
    const line = step('run |');
    expect(offered(line)).toEqual(expect.arrayContaining(['alert', 'flash', 'brand.flash']));
    expect(taken(line, 'alert')).toBe(step('run alert on |'));
    expect(offered(`${FOUR}effect other target\n  |`)).not.toContain('run');
    expect(offered(step('|'))).toContain('run');
    expect(offered('architecture right format 3\na "A"\nanimate scene\n  step : "Uno"\n    |')).not.toContain('run');
  });

  it('offers the transitions after with, with the packages', () => {
    const line = step('show api [with: |]');
    expect(offered(line)).toEqual(expect.arrayContaining(['fade', 'drop', 'fall', 'brand.fall']));
    expect(taken(line, 'drop')).toBe(step('show api [with: drop|]'));
  });

  it('offers the styles after class in a style, with the packages and without itself', () => {
    const line = `${FOUR}style .other [class: |]`;
    expect(offered(line)).toEqual(expect.arrayContaining(['critical', 'soft', 'brand.critical']));
    expect(offered(line)).not.toContain('other');
    expect(taken(line, 'critical')).toBe(`${FOUR}style .other [class: critical|]`);
    expect(offered(`${FOUR}api "API" [class: |]`)).toEqual(expect.arrayContaining(['critical', 'brand.critical']));
  });

  it('offers colours, motions, packets and icons of the packages', () => {
    expect(offered(`${FOUR}api "API" [fill: |]`)).toEqual(expect.arrayContaining(['brand.ink', 'ink', 'brand.teal', 'teal', 'red']));
    expect(offered(step('play |'))).toEqual(expect.arrayContaining(['beat', 'bounce', 'brand.bounce']));
    expect(offered(step('send |'))).toEqual(expect.arrayContaining(['order', 'parcel', 'brand.parcel']));
    expect(offered(`${FOUR}api "API" [icon: |]`)).toEqual(expect.arrayContaining(['brand.logo', 'own:logo']));
    expect(offered(`${FOUR}api "API" [icon: |]`)).not.toContain('logo');
  });

  it('offers the new attributes and their values', () => {
    const motion = (attrs: string): string => `${FOUR}motion spin 500ms ${attrs}`;
    expect(offered(motion('[|]'))).toEqual(expect.arrayContaining(['burstColor', 'burstFigure', 'ripple', 'shine']));
    expect(offered(motion('[burstColor: |]'))).toEqual(expect.arrayContaining(['red', 'brand.ink', 'brand.teal']));
    expect(offered(motion('[burstFigure: |]'))).toEqual([...BURST_FIGURES]);
    expect(offered(motion('[ripple: |]'))).toEqual(['1', '3', '5']);
    expect(offered(`${FOUR}motion spin 500ms\n  at 50% [blur: |]`)).toEqual(['4', '8', '12']);
    expect(offered(`${FOUR}motion spin 500ms\n  at 50% [glow: |]`)).toEqual(['8', '16', '24']);
    expect(offered(step('set api [blur: |]'))).toEqual(['4', '8', '12']);
    expect(offered(step('set api [glow: |]'))).toEqual(['8', '16', '24']);
  });

  it('offers the lines and the fields inside a package', () => {
    const head = `${FOUR}package acme/new `;
    expect(offered(`${head}|`)).toEqual(['1']);
    expect(offered(`${head}1 [|]`)).toEqual(['title', 'author', 'license', 'hash']);
    expect(offered(`${head}1 [license: "|"]`)).toEqual([...PACKAGE_LICENSES]);
    expect(offered(`${head}1\n  |`)).toEqual(expect.arrayContaining(['palette', 'color', 'style', 'motion', 'packet', 'icon', 'value', 'template', 'transition', 'effect']));
    expect(offered(`${head}1\n  palette |`)).toEqual(['teal', 'green', 'amber', 'red', 'gray', 'blue']);
    expect(offered(`${head}1\n  palette teal "#0b4f59" "#7fd1de"\n  palette |`)).not.toContain('teal');
  });

  it('offers the same in the middle of a package as at its end', () => {
    const inside = FOUR.indexOf('  value build');
    const at = (line: string): string => `${FOUR.slice(0, inside)}${line}\n${FOUR.slice(inside)}`;
    expect(offered(at('  |'))).toEqual(expect.arrayContaining(['palette', 'color', 'style', 'value', 'template', 'effect']));
    expect(offered(at('  template other [class: |]'))).toEqual(expect.arrayContaining(['critical', 'brand.critical']));
    expect(offered(at('  effect other target\n    |'))).toEqual(expect.arrayContaining(['set', 'play', 'show']));
    expect(offered(at('  effect other target\n    set |'))).toEqual(['target']);
    expect(offered(at('  effect other target\n    play |'))).toEqual(expect.arrayContaining(['beat', 'bounce']));
    expect(offered(at('  transition other 300ms\n    at 50% [|]'))).toEqual(expect.arrayContaining(['blur', 'glow', 'opacity']));
    expect(offered(at('  palette |'))).not.toContain('teal');
    expect(offered(at('  style .soft [fill: |]'))).toEqual(expect.arrayContaining(['teal', 'red']));
    expect(offered(at('  style .soft [|]'))).toEqual(expect.arrayContaining(['fill', 'class']));
    expect(offered(at('  packet other "Other" [icon: |]'))).toContain('own:logo');
  });

  it('gives a template the fields of a box of the diagram, and another template', () => {
    expect(offered('flow format 4\nstyle .big [weight: 3]\ntemplate a [w: 1]\ntemplate b [|]')).toEqual(expect.arrayContaining(['fill', 'class', 'as']));
    expect(offered('flow format 4\ntemplate a [w: 1]\ntemplate b [as: |]')).toEqual(['a']);
    expect(offered('sequence format 4\ntemplate b [|]')).toEqual(expect.arrayContaining(['tech', 'status']));
  });

  it('offers no style and no template that would make a circle', () => {
    const own = 'flow format 4\npackage acme/brand 1\n  style .base [weight: 3]\n  style .top [class: base]\nstyle .middle [class: brand.top]\nstyle .last [class: middle]\ntemplate one [w: 1]\ntemplate two [as: one]\n';
    const classes = (from: string, to: string): string[] | undefined => offered(own.replace(from, to));
    expect(classes('.base [weight: 3]', '.base [class: |]')).toBeUndefined();
    expect(classes('.top [class: base]', '.top [class: |]')).toEqual(['base', 'brand.base']);
    expect(classes('.middle [class: brand.top]', '.middle [class: |]')).toEqual(['base', 'brand.base', 'top', 'brand.top']);
    expect(offered(`${own}style .base [class: |]`)).not.toContain('base');
    expect(offered(`${own}style .base [class: |]`)).toEqual(expect.arrayContaining(['brand.base']));
    expect(classes('one [w: 1]', 'one [as: |]')).toBeUndefined();
    expect(classes('two [as: one]', 'two [as: |]')).toEqual(['one']);
  });

  it('goes on with a chain after each arrow', () => {
    const boxes = 'flow right format 4\na "A"\nb "B"\nc "C"\n';
    expect(offered(`${boxes}a -> b |`)).toContain('->');
    expect(offered(`${boxes}a -> b -> |`)).toEqual(expect.arrayContaining(['a', 'c']));
    expect(offered(`${boxes}a -> b -> |`)).not.toContain('b');
    expect(offered(`${boxes}a -> b -> c |`)).toEqual([':', '[ ]', '->']);
    expect(offered(boxes.replace('4', '3') + 'a -> b |')).toEqual([':', '[ ]']);
    expect(offered(boxes.replace('4', '3') + 'a -> b -> |')).toBeUndefined();
  });

  it('knows the definitions of a file of pages, and those of each page', () => {
    const pages = (line: string): string => `pages [format: 4]\ntemplate shared [w: 200]\npackage acme/brand 1\n  transition fall 400ms\n    at 0% [y: -20]\npage one "One"\n  flow right\n  template mine [w: 100]\n  a "A"\npage two "Two"\n  flow right\n  template other [w: 100]\n  ${line}\n`;
    expect(offered(pages('b "B" [as: |]'))).toEqual(['shared', 'other']);
    expect(offered('pages [format: 4]\n|')).toEqual(expect.arrayContaining(['page', 'package', 'value', 'template', 'transition', 'effect']));
    expect(offered('pages [format: 3]\n|')).not.toContain('value');
    expect(offered(pages('b "B"').replace('at 0% [y: -20]', 'at 0% [|]'))).toContain('opacity');
    expect(toneOf(pages('b "B"'), 4, 'at')).toBe('keyword');
  });

  it('does not offer a transition where a state diagram has its connections', () => {
    expect(offered('state format 4\n|')).not.toContain('transition');
    expect(offered('state format 4\npackage acme/brand 1\n  |')).toContain('transition');
  });

  it('is not confused by the words that every object has', () => {
    const hostile = 'flow format 4\npackage acme/constructor 1\n  value constructor "1"\n  color constructor "#123456"\nvalue __proto__ "x"\ntemplate constructor [w: 1]\neffect constructor target\n  show target\na "A"\n';
    expect(offered(`${hostile}b "B" [as: |]`)).toEqual(['constructor']);
    expect(offered(`${hostile}b "{{|}}"`)).toEqual(['constructor']);
    expect(offered(`${hostile}b "B" [fill: cons|]`)).toEqual(['constructor.constructor', 'constructor']);
    for (const word of ['constructor', '__proto__', 'toString']) expect(offered(`flow format 4\npackage acme/xx 1\n  ${word} |`)).toBeUndefined();
    expect(() => tonesOf(hostile)).not.toThrow();
  });
});
