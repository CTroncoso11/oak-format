import { describe, expect, it } from 'vitest';
import { lookTexts } from '../../i18n/look.js';
import { Definitions } from '../../specs/look.js';
import { ColorsSchema, StylesSchema } from '../../specs/look.js';
import { EffectsSchema, PackagesSchema, TemplatesSchema, TransitionsSchema, ValuesSchema } from '../../specs/four.js';
import type { JsonObject } from '../model.js';
import { definitionsFor, definitionsIn, definitionsOf, joinDefinitions, NO_DEFINITIONS } from '../look/definitions.js';
import { meantFormat, styleChainProblems, styleProblems } from '../look/rules.js';
import { contrastRatio, effectProblems, packageProblems, templateProblems, transitionProblems, valueProblems } from './rules.js';

const PACKAGE: JsonObject = {
  version: 1,
  order: 1,
  title: 'Acme',
  author: 'Acme',
  license: 'MIT',
  colors: { brand: '#c33c00' },
  styles: { '.critical': { order: 1, stroke: 'brand', weight: 3 } },
  motions: { beat: { durationMs: 300, frames: [{ at: 100, scale: 1.1 }] } },
  packets: { p: { label: 'P' } },
  icons: { logo: '<svg viewBox="0 0 8 8"><path d="M0 0h8"/></svg>' },
  values: { company: 'Acme' },
  templates: { service: { tech: 'nestjs' } },
  transitions: { drop: { durationMs: 500, frames: [{ at: 0, y: -60, opacity: 0 }] } },
  effects: { alert: { actions: [{ do: 'play', motion: 'beat', on: 'target' }] } },
};

describe('the rules of format 4', () => {
  it('checks values and refuses a placeholder inside another value', () => {
    expect(valueProblems('version', '2.1')).toEqual([]);
    expect(valueProblems('Version', '2.1')).toEqual([{ path: [], message: lookTexts().badName('Version') }]);
    expect(valueProblems('version', 2)).toEqual([{ path: [], message: lookTexts().valueText }]);
    expect(valueProblems('version', '{{other}}')).toEqual([{ path: [], message: lookTexts().valuePlaceholder('other') }]);
  });

  it('checks templates and keeps out the id and the place', () => {
    expect(templateProblems('service', { tech: 'nestjs', class: 'critical' })).toEqual([]);
    expect(templateProblems('service', 3)).toEqual([{ path: [], message: lookTexts().templateObject }]);
    expect(templateProblems('service', { id: 'a', x: 1, y: 2, locked: true })).toEqual([
      { path: ['id'], message: lookTexts().templateKey('id') },
      { path: ['x'], message: lookTexts().templateKey('x') },
      { path: ['y'], message: lookTexts().templateKey('y') },
      { path: ['locked'], message: lookTexts().templateKey('locked') },
    ]);
  });

  it('checks transitions with the frames of an animation', () => {
    expect(transitionProblems('drop', { durationMs: 500, frames: [{ at: 0, y: -60, opacity: 0 }, { at: 100, blur: 3, glow: 4 }] })).toEqual([]);
    expect(transitionProblems('drop', { durationMs: 20, frames: [] })).toEqual([
      { path: ['durationMs'], message: lookTexts().transitionTime('100ms', '60s') },
      { path: ['frames'], message: lookTexts().transitionFrames(20) },
    ]);
    expect(transitionProblems('drop', { durationMs: 500, frames: [{ at: 100 }, { at: 100 }, { at: 101 }] }).map(({ path }) => path)).toEqual([['frames', 1, 'at'], ['frames', 2, 'at']]);
    expect(transitionProblems('drop', { durationMs: 500, frames: [{ at: 0, foo: 1, blur: 99 }] }).map(({ path }) => path)).toEqual([['frames', 0, 'foo'], ['frames', 0, 'blur']]);
    expect(transitionProblems('drop', { durationMs: 500, frames: [{ at: 0 }], burst: 4 }).map(({ path }) => path)).toEqual([['burst']]);
  });

  it('checks effects and only lets them point at target, never run another', () => {
    expect(effectProblems('alert', { actions: [{ do: 'play', motion: 'beat', on: 'target', times: 2, then: [{ do: 'set', on: 'target', look: { stroke: 'red' } }] }] })).toEqual([]);
    expect(effectProblems('alert', { actions: [{ do: 'play', motion: 'brand.beat', on: 'target' }, { do: 'show', on: ['target'], with: 'brand.drop' }] })).toEqual([]);
    expect(effectProblems('alert', { actions: [{ do: 'play', motion: 'beat', on: 'api' }] })).toEqual([{ path: ['actions', 0, 'on'], message: lookTexts().effectTarget }]);
    expect(effectProblems('alert', { actions: [{ do: 'run', effect: 'other', on: 'target' }] })).toEqual([{ path: ['actions', 0, 'do'], message: lookTexts().effectNoRun }]);
    expect(effectProblems('alert', { actions: [{ do: 'send', packet: 'p', path: ['target', 'api'] }] })).toEqual([{ path: ['actions', 0, 'path', 1], message: lookTexts().effectTarget }]);
    expect(effectProblems('alert', { actions: 'x' })).toEqual([{ path: ['actions'], message: lookTexts().effectActions }]);
    expect(effectProblems('alert', {})).toEqual([{ path: ['actions'], message: lookTexts().effectActions }]);
  });

  it('checks packages, their metadata and their contents', () => {
    expect(packageProblems('acme/brand', PACKAGE)).toEqual([]);
    expect(packageProblems('Acme/brand', PACKAGE)).toEqual([{ path: [], message: lookTexts().packageName('Acme/brand') }]);
    expect(packageProblems('acme/brand', { version: 0, order: 0, license: 'no', extra: 1, palette: { teal: ['#000', 3] } })).toEqual(
      expect.arrayContaining([
        { path: ['extra'], message: lookTexts().packageUnknownKey('extra') },
        { path: ['version'], message: lookTexts().packageVersion(9999) },
        { path: ['order'], message: lookTexts().packageOrder },
        { path: ['license'], message: lookTexts().packageLicense('CC0-1.0, CC-BY-4.0, CC-BY-SA-4.0, MIT, Apache-2.0, all-rights-reserved') },
        { path: ['palette', 'teal'], message: lookTexts().packagePaletteValue('teal') },
      ]),
    );
    expect(packageProblems('acme/brand', { version: 1, order: 1, palette: { teal: ['#000000', '#ffffff'], marca: ['#000000', '#ffffff'] } })).toEqual([{ path: ['palette', 'marca'], message: lookTexts().packagePaletteName('marca') }]);
  });

  it('checks the class of a style, its cycles and its levels', () => {
    expect(styleProblems('.soft', { order: 1, class: 'critical', opacity: 0.5 })).toEqual([]);
    expect(styleProblems('.soft', { order: 1, class: 'brand.critical' })).toEqual([]);
    expect(styleProblems('node', { order: 1, class: 'critical' })).toEqual([{ path: ['class'], message: lookTexts().notForSelector('class', 'node') }]);
    const cycle = { '.a': { order: 1, class: 'b' }, '.b': { order: 2, class: 'a' } };
    expect(styleChainProblems(cycle)).toEqual([{ path: ['.a', 'class'], message: lookTexts().styleCycle('.a -> .b -> .a') }]);
    const deep: Record<string, JsonObject> = {};
    for (let i = 0; i < 5; i++) deep[`.s${i}`] = { order: i + 1, ...(i < 4 ? { class: `s${i + 1}` } : {}) };
    expect(styleChainProblems(deep)).toEqual([{ path: ['.s0', 'class'], message: lookTexts().styleTooDeep('.s0 -> .s1 -> .s2 -> .s3 -> .s4', 4) }]);
  });

  it('measures the contrast of text over a colour', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
  });

  it('gives each schema the same rules and refuses hostile names', () => {
    expect(ValuesSchema.safeParse({ constructor: 'x' }).success).toBe(true);
    expect(ValuesSchema.safeParse(JSON.parse('{"__proto__":"x"}')).success).toBe(false);
    expect(TemplatesSchema.safeParse(JSON.parse('{"__proto__":{}}')).success).toBe(false);
    expect(TransitionsSchema.safeParse(JSON.parse('{"__proto__":{}}')).success).toBe(false);
    expect(EffectsSchema.safeParse(JSON.parse('{"__proto__":{"actions":[]}}')).success).toBe(false);
    expect(PackagesSchema.safeParse(JSON.parse('{"__proto__":{}}')).success).toBe(false);
    expect(ColorsSchema.safeParse({ constructor: '#123456' }).success).toBe(true);
    expect(StylesSchema.safeParse({ '.a': { order: 1, class: 'b' }, '.b': { order: 2, class: 'a' } }).success).toBe(false);
    expect(ValuesSchema.safeParse({ b: '{{a}}' }).success).toBe(false);
  });

  it('refuses more than five packages or more than 256 KB together', () => {
    const six = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`o/p${i}`, { version: 1, order: i + 1, values: { a: 'b' } }]));
    expect(PackagesSchema.safeParse(six).success).toBe(false);
    const big = { 'o/p': { version: 1, order: 1, values: { a: 'x'.repeat(256 * 1024) } } };
    expect(PackagesSchema.safeParse(big).success).toBe(false);
  });

  it('knows the lines meant for format 4', () => {
    expect(meantFormat('value', 'version "2.1"')).toBe(4);
    expect(meantFormat('template', 'service [tech: nestjs]')).toBe(4);
    expect(meantFormat('transition', 'drop 500ms')).toBe(4);
    expect(meantFormat('effect', 'alert target')).toBe(4);
    expect(meantFormat('package', 'acme/brand 2')).toBe(4);
    expect(meantFormat('palette', 'teal "#0b4f59" "#7fd1de"')).toBe(4);
    expect(meantFormat('value', 'no')).toBeUndefined();
  });

  it('keeps definitions without format 4 as they were and joins the new keys', () => {
    const old = definitionsIn({ colors: { marca: '#c33c00' }, styles: { node: { order: 1 } } });
    expect(old).toEqual({ colors: { marca: '#c33c00' }, styles: { node: { order: 1 } } });
    expect(definitionsOf({})).toBe(NO_DEFINITIONS);
    const file: JsonObject = {
      type: 'pages',
      format: 4,
      colors: { brand: '#111111' },
      values: { version: '1' },
      templates: { service: { tech: 'nestjs' } },
      transitions: { drop: { durationMs: 500, frames: [{ at: 0 }] } },
      effects: { alert: { actions: [] } },
      packages: { 'acme/brand': PACKAGE },
      pages: [{ id: 'p', name: 'P', diagram: { type: 'flow', values: { extra: 'x' }, templates: { box: { fill: 'red' } }, nodes: [], edges: [] } }],
    };
    expect(definitionsIn(file).values).toEqual({ version: '1' });
    const shared = definitionsOf(file);
    expect(shared.packages?.['acme/brand']).toBeDefined();
    const page = definitionsIn({ type: 'flow', values: { extra: 'x' }, templates: { box: { fill: 'red' } }, nodes: [], edges: [] });
    const joined = joinDefinitions(shared, page);
    expect(joined.values).toEqual({ version: '1', extra: 'x' });
    expect(joined.templates).toEqual({ service: { tech: 'nestjs' }, box: { fill: 'red' } });
    expect(definitionsFor(file, 'p')).toMatchObject({ values: { version: '1', extra: 'x' } });
    const onlyValues: Definitions = { colors: {}, styles: {}, values: { a: 'b' } };
    expect(joinDefinitions(NO_DEFINITIONS, onlyValues)).toBe(onlyValues);
  });
});
