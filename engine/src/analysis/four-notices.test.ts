import { afterEach, describe, expect, it } from 'vitest';
import { langFrom } from '../i18n/lang.js';
import { lookTexts } from '../i18n/look.js';
import { FORMAT_FOUR } from '../model/look/rules.js';
import { applyFix } from '../test-utils/apply-fix.js';
import { analyze } from './analyze.js';
import { issuesIn } from './issues.js';
import { formatNeeded } from './made.js';

afterEach(() => langFrom(() => 'es'));

describe('the notices of format 4 and its fixes', () => {
  it('brings the notices of fourNotices with the other problems of the text', () => {
    const { issues } = issuesIn({ type: 'flow', format: 4, nodes: [{ id: 'a', label: 'A {{nope}}' }], edges: [] });
    expect(issues).toContainEqual(expect.objectContaining({ path: ['nodes', 0, 'label'], message: lookTexts().unknownValue('nope'), isNotice: true }));
    const text = 'flow right format 4\na "A {{nope}}"\n';
    const problem = analyze(text).problems.find(({ message }) => message === lookTexts().unknownValue('nope'));
    expect(problem).toMatchObject({ isNotice: true, line: 2, path: 'nodes.0.label' });
    const near = analyze('flow right format 4\nvalue version "1"\na "A {{versio}}"\n').problems.find(({ message }) => message === lookTexts().unknownValue('versio'));
    expect(near?.fixes[0]).toMatchObject({ kind: 'use', word: 'version' });
    const template = analyze('architecture right format 4\ntemplate service [tech: nestjs]\napi "API" [as: servise]\n');
    expect(template.problems.some(({ fixes }) => fixes.some((fix) => fix.kind === 'use' && fix.word === 'service'))).toBe(true);
    const effect = analyze('architecture right format 4\neffect alert target\n  set target [stroke: red]\napi "API"\nanimate scene\n  step : "Uno"\n    run alret on api\n');
    expect(effect.problems.some(({ fixes }) => fixes.some((fix) => fix.kind === 'use' && fix.word === 'alert'))).toBe(true);
    const colour = analyze('architecture right format 4\npackage acme/brand 2\n  color ink "#c33c00"\napi "API" [fill: brand.inkk]\n');
    expect(colour.problems.some(({ fixes }) => fixes.some((fix) => fix.kind === 'use' && fix.word === 'brand.ink'))).toBe(true);
  });

  it('raises the format for a word that needs format 4', () => {
    expect(formatNeeded(lookTexts().needsFormat(FORMAT_FOUR))).toBe(FORMAT_FOUR);
    const text = 'flow right format 3\na "A"\nvalue version "2.1"\n';
    const problem = analyze(text).problems.find(({ fixes }) => fixes.some((fix) => fix.kind === 'add' && fix.text === 'format 4'));
    expect(problem?.fixes[0]).toMatchObject({ kind: 'add', text: 'format 4' });
  });

  const BRAND = 'package acme/brand 2\n  color ink "#c33c00"\n  style .critical [weight: 3]\n  template service [w: 200]\n  transition fall 400ms\n    at 0% [opacity: 0]\n  effect flash target\n    show target\n  motion bounce 600ms\n    at 50% [scale: 1.1]\n  packet parcel "Parcel"\n';
  const SCENE = 'animate scene\n  step : "Uno"\n    ';

  it.each([
    ['a style based on another one', 'criticl', 'critical', 'flow format 4\nstyle .critical [weight: 3]\nstyle .other [class: criticl]\na "A"\n'],
    ['a template on another one', 'bose', 'base', 'flow format 4\ntemplate base [w: 200]\ntemplate other [as: bose]\na "A"\n'],
    ['a style of a package', 'brand.critcal', 'brand.critical', `flow format 4\n${BRAND}a "A" [class: brand.critcal]\n`],
    ['one of a list', 'brand.critcal', 'brand.critical', `flow format 4\n${BRAND}style .soft [opacity: 0.5]\na "A" [class: [soft, brand.critcal]]\n`],
    ['a template of a package', 'brnd.service', 'brand.service', `flow format 4\n${BRAND}a "A" [as: brnd.service]\n`],
    ['a motion of a package', 'brand.bonce', 'brand.bounce', `flow format 4\n${BRAND}a "A"\n${SCENE}play brand.bonce on a\n`],
    ['a transition of a package', 'brand.flal', 'brand.fall', `flow format 4\n${BRAND}a "A"\n${SCENE}show a [with: brand.flal]\n`],
    ['an effect of a package', 'flahs', 'flash', `flow format 4\n${BRAND}a "A"\n${SCENE}run flahs on a\n`],
    ['a value inside a text', 'versoon', 'version', 'flow format 4\nvalue version "1"\na "A"\nb "B"\na -> b : "La {{versoon}} de hoy"\n'],
    ['the target of an effect', 'traget', 'target', 'flow format 4\neffect one target\n  show traget\na "A"\n'],
    ['what the pages share', 'servise', 'service', 'pages [format: 4]\ntemplate service [w: 200]\npage one "One"\n  flow\n  a "A" [as: servise]\n'],
    ['a shared definition of the pages', 'criticl', 'critical', 'pages [format: 4]\nstyle .critical [weight: 3]\nstyle .other [class: criticl]\npage one "One"\n  flow\n  a "A"\n'],
  ])('puts right %s', (_what, wrong, right, text) => {
    const { problems } = analyze(text);
    expect(problems).toHaveLength(1);
    const [problem] = problems;
    const line = text.split('\n')[(problem?.line ?? 0) - 1] ?? '';
    expect(line).toContain(wrong);
    const fix = problem?.fixes.find((one) => one.kind === 'use' && one.word === right);
    const made = fix && applyFix(text, fix);
    expect(made).toBe(text.replace(wrong, right));
    expect(analyze(made ?? '').problems).toEqual([]);
  });

  it('does not take a definition of another page for one of this one', () => {
    const text = 'pages [format: 4]\npage one "One"\n  flow\n  template service [w: 200]\n  a "A" [as: service]\npage two "Two"\n  flow\n  b "B" [as: servise]\n';
    const [problem] = analyze(text).problems;
    expect(problem?.line).toBe(8);
    expect(problem?.fixes.filter(({ kind }) => kind === 'use')).toEqual([]);
  });
});
