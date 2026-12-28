import { describe, expect, it } from 'vitest';
import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import { checkDiagram, readDiagram, readPages } from '../../read-diagram.js';
import { renderDiagram } from '../../render/index.js';
import { ACTIONS_MAX } from '../limits.js';
import { definitionsOf } from '../look/definitions.js';
import { firstUse } from '../look/format.js';
import { lookIssues } from '../look/names.js';
import { lookOrigins, resolveLook } from '../look/resolve.js';
import type { JsonObject } from '../model.js';
import { getAt } from '../path.js';
import { fourNotices, expandFour, expansionOf } from './expand.js';

const flow = (more: JsonObject = {}, a: JsonObject = {}, b: JsonObject = {}): JsonObject => ({
  type: 'flow',
  format: 4,
  nodes: [{ id: 'a', label: 'A', ...a }, { id: 'b', label: 'B', ...b }],
  edges: [{ from: 'a', to: 'b' }],
  ...more,
});
const copy = (content: JsonObject, order = 1): JsonObject => ({ version: 1, order, ...content });
const styled = (selector: string, rule: JsonObject): JsonObject => ({ styles: { [selector]: { order: 1, ...rule } } });
const colorOf = (file: JsonObject, key: string, at = 'nodes.0') => getAt(resolveLook(file), `${at}.${key}`);
const messagesOf = (file: JsonObject): string[] => lookIssues(file).map(({ path, message }) => `${path.join('.')}: ${message}`);

describe('who wins', () => {
  const packages = { 'one/brand': copy(styled('.x', { fill: '#111111', stroke: '#111111', weight: 1 }), 1), 'two/other': copy(styled('.x', { fill: '#222222', stroke: '#222222' }), 2) };

  it('goes from the packages in their order to the file, the template and the box', () => {
    expect(colorOf(flow({ packages }, { class: 'x' }), 'fill')).toBe('#222222');
    expect(colorOf(flow({ packages, ...styled('.x', { fill: '#333333' }) }, { class: 'x' }), 'fill')).toBe('#333333');
    const templates = { t: { fill: '#444444', class: 'x' } };
    expect(colorOf(flow({ packages, templates }, { as: 't' }), 'fill')).toBe('#444444');
    expect(colorOf(flow({ packages, templates }, { as: 't', fill: '#555555' }), 'fill')).toBe('#555555');
  });

  it('puts a style of the file over another one of a package, whatever its number is', () => {
    const file = flow({ packages: { 'one/brand': copy({ styles: { '.late': { order: 90, fill: '#111111' } } }) }, styles: { '.early': { order: 1, fill: '#222222' } } }, { class: ['early', 'late'] });
    expect(colorOf(file, 'fill')).toBe('#222222');
  });

  it('bases a style of the file on the one of the same name of a package', () => {
    const file = flow({ packages: { 'one/brand': copy(styled('.critical', { fill: '#111111', weight: 3 })) }, ...styled('.critical', { class: 'brand.critical', fill: '#222222' }) }, { class: 'critical' });
    expect(resolveLook(file)).toMatchObject({ nodes: [{ fill: '#222222', weight: 3 }, {}] });
    const node = { id: 'a', class: 'brand.critical' };
    expect(lookOrigins(file, node, 'node').fill).toEqual({ from: 'package', package: 'one/brand', selector: '.critical', value: '#111111' });
  });

  it('gives an unknown style, animation or packet of a package a notice and no look', async () => {
    const file = flow({ packages: { 'one/brand': copy(styled('.x', { weight: 1 })) } }, { class: 'brand.none', fill: 'brand.none', motion: 'brand.none' });
    expect(lookIssues(file).map(({ path }) => path.join('.')).sort()).toEqual(['nodes.0.class', 'nodes.0.fill', 'nodes.0.motion']);
    const { spec, notices } = readDiagram(file);
    expect(notices).toHaveLength(3);
    await expect(renderDiagram(spec)).resolves.toBeDefined();
  });
});

describe('the pages of a file', () => {
  const root: JsonObject = { type: 'pages', format: 4, title: 'P {{v}}', values: { v: '2' }, ...styled('.x', { fill: '#111111' }), pages: [] };
  const page = { type: 'flow', nodes: [{ id: 'a', label: 'v{{v}} {{none}}', class: ['x', 'none'] }], edges: [] };

  it('remembers a page apart for each file that it is in', () => {
    const other = definitionsOf({ ...root, values: { v: '3' } });
    expect(getAt(expandFour(page, definitionsOf(root)), 'nodes.0.label')).toBe('v2 {{none}}');
    expect(getAt(expandFour(page, other), 'nodes.0.label')).toBe('v3 {{none}}');
    const shared = definitionsOf(root);
    expect(resolveLook(page, shared)).toBe(resolveLook(page, shared));
  });

  it('tells a page what its file does not have', () => {
    const { notices } = readDiagram(page, definitionsOf(root));
    expect(notices.map(({ path }) => path.join('.')).sort()).toEqual(['nodes.0.class.1', 'nodes.0.label']);
  });

  it('puts the values in the title of the file and tells the notices of its pages once', () => {
    const read = readPages({ ...root, pages: [{ id: 'p', name: 'One', diagram: page }] });
    expect(read.doc.title).toBe('P 2');
    expect(read.notices.map(({ path }) => path.join('.')).sort()).toEqual(['pages.0.diagram.nodes.0.class.1', 'pages.0.diagram.nodes.0.label']);
  });
});

describe('chains of styles', () => {
  it('refuses a cycle and a long chain of a file, and names the styles', () => {
    const cycle = flow({ styles: { '.a': { order: 1, class: 'b' }, '.b': { order: 2, class: 'a' } } });
    expect(() => readDiagram(cycle)).toThrow('.a -> .b -> .a');
    const deep = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`.s${i}`, { order: i + 1, ...(i < 4 ? { class: `s${i + 1}` } : { weight: 2 }) }]));
    expect(() => readDiagram(flow({ styles: deep }))).toThrow('.s0 -> .s1 -> .s2 -> .s3 -> .s4');
  });

  it('tells one that goes through a package, and draws', () => {
    const file = flow({ packages: { 'one/brand': copy(styled('.b', { class: 'a', weight: 2 })) }, styles: { '.a': { order: 1, class: 'b', fill: '#111111' } } }, { class: 'a' });
    expect(messagesOf(file)).toContainEqual(expect.stringMatching(/^styles\.\.a\.class: .*\.a -> brand\.b -> \.a/));
    expect(colorOf(file, 'fill')).toBe('#111111');
  });

  it('reads many styles, each one over all the others, at once', () => {
    const names = Array.from({ length: 30 }, (_, i) => `s${i}`);
    const styles = Object.fromEntries(names.map((name, i) => [`.${name}`, { order: i + 1, class: names.filter((other) => other !== name).slice(0, 8) }]));
    const start = performance.now();
    expect(() => readDiagram(flow({ styles }, { class: 's0' }))).toThrow();
    expandFour(flow({ styles }, { class: 's0' }));
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('effects', () => {
  const step = (actions: JsonObject[]): JsonObject => ({ animate: { steps: [{ actions }] } });
  const effects = (count: number): JsonObject => ({ e: { actions: Array.from({ length: count }, () => ({ do: 'set', on: 'target', look: { weight: 2 } })) } });

  it('counts the actions of a step after its effects are open', () => {
    const run = { do: 'run', effect: 'e', on: 'a' };
    const right = flow({ effects: effects(20), ...step(Array.from({ length: ACTIONS_MAX / 20 }, () => run)) });
    expect(readDiagram(right).notices).toEqual([]);
    const many = flow({ effects: effects(20), ...step([...Array.from({ length: ACTIONS_MAX / 20 }, () => run), run]) });
    expect(() => readDiagram(many)).toThrow(expect.objectContaining({ issues: [expect.objectContaining({ path: ['animate', 'steps', 0, 'actions', ACTIONS_MAX / 20] })] }));
  });

  it('does not open more than it has to of a hostile file', () => {
    const run = { do: 'run', effect: 'e', on: 'a' };
    const start = performance.now();
    const doc = expandFour(flow({ effects: effects(200), ...step(Array.from({ length: 5000 }, () => run)) }));
    expect(performance.now() - start).toBeLessThan(500);
    expect(JSON.stringify(doc).length).toBeLessThan(2_000_000);
  });

  it('keeps what goes after an effect that does not exist, with a notice', () => {
    const file = flow(step([{ do: 'run', effect: 'none', on: 'a', delayMs: 300, then: [{ do: 'set', on: 'a', look: { weight: 2 } }] }]));
    expect(lookIssues(file)).toEqual([{ path: ['animate', 'steps', 0, 'actions', 0, 'effect'], message: sceneTexts().missingEffect('none', '') }]);
    expect(getAt(expandFour(file), 'animate.steps.0.actions')).toEqual([{ do: 'set', on: 'a', delayMs: 300, look: { weight: 2 } }]);
  });

  it('says what is wrong where the person wrote it', () => {
    const file = flow({ effects: { e: { actions: [{ do: 'play', motion: 'ghost', on: 'target' }] } }, templates: { t: { fill: 'none' } }, ...step([{ do: 'run', effect: 'e', on: 'ghost' }]) }, { as: 't' });
    const paths = lookIssues(file).map(({ path }) => path.join('.'));
    expect(paths).toContain('effects.e.actions.0.motion');
    expect(paths).toContain('templates.t.fill');
    expect(paths).toContain('animate.steps.0.actions.0.on');
  });
});

describe('the fields of format 4', () => {
  it('refuses a badly written template name and lets one that does not exist be', () => {
    expect(() => readDiagram(flow({}, { as: 'Mal' }))).toThrow(expect.objectContaining({ issues: [expect.objectContaining({ message: lookTexts().badName('Mal') })] }));
    expect(readDiagram(flow({}, { as: 'none' })).notices).toHaveLength(1);
  });

  it('reads a state diagram, whose transitions are its connections, with an entrance of a package', async () => {
    const file: JsonObject = {
      type: 'state',
      format: 4,
      packages: { 'one/brand': copy({ transitions: { drop: { durationMs: 400, frames: [{ at: 0, y: -40, fill: 'teal' }] } } }) },
      states: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
      transitions: [{ from: 'a', to: 'b', label: 'go {{none}}' }],
      animate: { steps: [{ actions: [{ do: 'show', on: ['a'], with: 'brand.drop' }] }] },
    };
    const { spec, notices } = readDiagram(file);
    expect(notices.map(({ path }) => path)).toEqual([['transitions', 0, 'label']]);
    expect(spec).toHaveProperty('entrances.drop.durationMs', 400);
    await expect(renderDiagram(spec)).resolves.toBeDefined();
    expect(getAt(resolveLook(file), 'transitions.0.label')).toBe('go {{none}}');
  });

  it('means nothing in a file of before', async () => {
    const file = { type: 'flow', format: 3, values: { v: '2' }, palette: { teal: ['#000000', '#ffffff'] }, nodes: [{ id: 'a', label: '{{v}}', color: 'teal', as: 'Mal' }], edges: [] };
    const { values: _values, palette: _palette, ...plain } = file;
    expect(expandFour(file)).toBe(file);
    expect(await renderDiagram(readDiagram(file).spec)).toEqual(await renderDiagram(readDiagram(plain).spec));
  });

  it('asks for format 4 in the names of a package, and not in a text with braces nor in an icon with a dot', () => {
    const three = flow({ format: 3 });
    expect(firstUse(flow({ format: 3 }, { class: 'brand.x' }), 3)?.format).toBe(4);
    expect(firstUse(flow({ format: 3 }, { icon: 'own:brand.x' }), 3)?.format).toBe(4);
    expect(firstUse(flow({ format: 3 }, { label: '{{x}}', icon: 'aws.lambda' }), 3)).toEqual(firstUse(three, 3));
  });

  it('gives a hint, and not an error, for a copy changed by hand or without lines', () => {
    const file = flow({ packages: { 'one/brand': copy({ hash: 'f'.repeat(64), palette: { teal: ['#777777', '#7fd1de'] } }), 'two/other': copy({}, 2) } });
    const notices = fourNotices(file);
    expect(notices.map(({ path }) => path.join('.'))).toEqual(['packages.one/brand', 'packages.one/brand.palette.teal', 'packages.two/other']);
    expect(notices.every(({ isHint }) => isHint)).toBe(true);
    expect(() => checkDiagram(file)).not.toThrow();
  });
});

describe('names of every object', () => {
  it('never finds what a file did not write', async () => {
    for (const name of ['constructor', 'toString', 'valueOf', 'hasOwnProperty']) {
      const file = flow({ templates: { t: {} } }, { as: name.toLowerCase(), class: 'constructor', label: `{{${name}}}`, fill: 'constructor' });
      expect(getAt(expandFour(file), 'nodes.0.label')).toBe(`{{${name}}}`);
      await expect(renderDiagram(readDiagram(file).spec)).resolves.toBeDefined();
    }
  });
});

describe('a big file', () => {
  it('solves 500 boxes with a template, a style of a package and a value in little time', () => {
    const packages = { 'one/brand': copy({ ...styled('.x', { fill: 'tone', weight: 2 }), colors: { tone: '#0b4f59' }, values: { v: '2' } }) };
    const nodes = Array.from({ length: 500 }, (_, i) => ({ id: `n${i}`, label: `N {{v}} ${i}`, as: 't', class: 'brand.x' }));
    const make = (): JsonObject => ({ type: 'flow', format: 4, packages, templates: { t: { stroke: 'teal' } }, nodes, edges: [] });
    resolveLook(make());
    const times = Array.from({ length: 5 }, () => {
      const file = make();
      const start = performance.now();
      const doc = resolveLook(file);
      const spent = performance.now() - start;
      expect(resolveLook(file)).toBe(doc);
      expect(expansionOf(expandFour(file))).toBeDefined();
      return spent;
    });
    expect(Math.min(...times)).toBeLessThan(40);
  });
});
