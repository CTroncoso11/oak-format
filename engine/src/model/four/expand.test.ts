import { describe, expect, it } from 'vitest';
import { lookTexts } from '../../i18n/look.js';
import { readDiagram, readPages } from '../../read-diagram.js';
import { renderDiagram } from '../../render/index.js';
import type { JsonObject } from '../model.js';
import { getAt } from '../path.js';
import { definitionsIn } from '../look/definitions.js';
import { expandFour, fourNotices } from './expand.js';
import { packageHash } from './pack.js';
import { lookOrigins } from '../look/resolve.js';

const PACKAGE: JsonObject = {
  version: 2,
  order: 1,
  title: 'Acme',
  author: 'Acme',
  license: 'MIT',
  palette: { teal: ['#0b4f59', '#7fd1de'], gray: ['#112233', '#aabbcc'] },
  colors: { brand: '#c33c00' },
  styles: { '.critical': { order: 1, stroke: 'brand', weight: 3 } },
  motions: { beat: { durationMs: 300, frames: [{ at: 100, scale: 1.1 }] } },
  packets: { pedido: { label: 'Pedido' } },
  icons: { logo: '<svg viewBox="0 0 8 8"><path d="M0 0h8"/></svg>' },
  values: { company: 'Acme' },
  templates: { service: { tech: 'nestjs', class: 'critical' } },
  transitions: { drop: { durationMs: 500, frames: [{ at: 0, y: -60, opacity: 0 }] } },
  effects: { alert: { actions: [{ do: 'play', motion: 'beat', on: 'target', times: 2, then: [{ do: 'set', on: 'target', look: { stroke: 'red' } }] }] } },
};

const flow = (more: JsonObject = {}, node: JsonObject = {}, edge: JsonObject = {}): JsonObject => ({
  type: 'flow',
  format: 4,
  nodes: [{ id: 'a', label: 'A', ...node }, { id: 'b', label: 'B' }],
  edges: [{ from: 'a', to: 'b', ...edge }],
  ...more,
});

describe('expandFour', () => {
  it('gives the same object when it uses none of format 4', () => {
    const old = { type: 'flow', format: 3, nodes: [{ id: 'a' }], edges: [] };
    expect(expandFour(old)).toBe(old);
    const plain = { type: 'flow', format: 4, nodes: [{ id: 'a' }], edges: [] };
    expect(expandFour(plain)).toBe(plain);
  });

  it('solves values in titles, subtitles, labels, zones, steps, messages and root headings, and never in ids, bodies, icons, tech or names', () => {
    const file: JsonObject = {
      type: 'architecture',
      format: 4,
      title: '{{version}}',
      kicker: 'v{{version}}',
      lead: 'API {{version}}',
      values: { version: '2.1' },
      nodes: [
        { id: 'a', title: 'API {{version}}', lines: ['line {{version}}'], tech: 'nestjs', icon: 'own:caja' },
        { id: 'b', title: 'B {{unknown}}' },
      ],
      icons: { caja: '<svg viewBox="0 0 8 8"><path d="M0 0h8"/></svg>' },
      zones: [{ id: 'z', title: 'Zone {{version}}', nodes: [{ id: 'c', title: 'C' }] }],
      edges: [{ from: 'a', to: 'b', label: 'reads {{version}}' }],
      animate: { steps: [{ label: 'Look {{version}}', actions: [] }] },
    };
    const out = expandFour(file);
    expect(out.title).toBe('2.1');
    expect(out.kicker).toBe('v2.1');
    expect(out.lead).toBe('API 2.1');
    expect(getAt(out, 'nodes.0.title')).toBe('API 2.1');
    expect(getAt(out, 'nodes.0.lines')).toEqual(['line 2.1']);
    expect(getAt(out, 'nodes.0.tech')).toBe('nestjs');
    expect(getAt(out, 'nodes.0.icon')).toBe('own:caja');
    expect(getAt(out, 'nodes.0.id')).toBe('a');
    expect(getAt(out, 'nodes.1.title')).toBe('B {{unknown}}');
    expect(getAt(out, 'zones.0.title')).toBe('Zone 2.1');
    expect(getAt(out, 'edges.0.label')).toBe('reads 2.1');
    expect(getAt(out, 'animate.steps.0.label')).toBe('Look 2.1');
    expect(out).not.toHaveProperty('values');
    expect(fourNotices(file)).toEqual([{ path: ['nodes', 1, 'title'], message: lookTexts().unknownValue('unknown') }]);
  });

  it('solves templates below the box itself and joins their classes', () => {
    const file = flow(
      { templates: { service: { label: 'Templated', fill: 'red', class: 'critical', tech: 'nestjs', opacity: 0.4 }, critical: { opacity: 0.1 } }, styles: { '.critical': { order: 1, opacity: 0.2 } } },
      { as: 'service', fill: 'teal', class: 'own' },
      {},
    );
    (file.nodes as JsonObject[])[0] = { id: 'a', as: 'service', fill: 'teal', class: 'own' };
    const out = expandFour(file);
    expect((out.nodes as JsonObject[])[0]).toMatchObject({ id: 'a', label: 'Templated', fill: 'teal', class: ['own', 'critical'], opacity: 0.4, tech: 'nestjs' });
    expect((out.nodes as JsonObject[])[0]).not.toHaveProperty('as');
    expect(out).not.toHaveProperty('templates');
  });

  it('flattens based styles and removes their class', () => {
    const file = flow({ styles: { '.base': { order: 1, opacity: 0.5, line: 'dashed' }, '.soft': { order: 2, class: 'base', opacity: 0.9 } } }, { class: 'soft' });
    const out = expandFour(file);
    const styles = out.styles as JsonObject;
    expect(styles['.soft']).toMatchObject({ opacity: 0.9, line: 'dashed' });
    expect(styles['.soft']).not.toHaveProperty('class');
    expect(styles['.base']).not.toHaveProperty('class');
  });

  it('merges packages by their order and lets the file win', () => {
    const pkg2: JsonObject = { ...PACKAGE, order: 2, colors: { brand: '#000000' }, values: { company: 'Other' }, styles: { '.critical': { order: 1, stroke: '#00ff00' } } };
    const file = flow({ values: { version: '2.1' }, colors: { brand: '#ffffff' }, packages: { 'acme/brand': PACKAGE, 'other/studio': pkg2 } }, { class: 'critical', label: '{{company}} {{version}}' });
    const out = expandFour(file);
    expect(getAt(out, 'colors.brand')).toBe('#ffffff');
    expect(getAt(out, 'styles.node')).toBeUndefined();
    const styles = out.styles as JsonObject;
    expect(styles['.critical']).toMatchObject({ stroke: '#00ff00' });
    expect(getAt(out, 'nodes.0.label')).toBe('Other 2.1');
    expect(out).not.toHaveProperty('packages');
  });

  it('reaches one package with its short name and a dot', async () => {
    const other: JsonObject = { ...PACKAGE, order: 2, colors: { other: '#000000' }, icons: { logo: '<svg viewBox="0 0 8 8"><path d="M0 0h4"/></svg>' }, styles: { '.critical': { order: 1, stroke: '#00ff00' } }, templates: { service: { tech: 'nestjs', class: 'critical' } }, transitions: { drop: { durationMs: 900, frames: [{ at: 0, opacity: 0 }] } }, effects: { alert: { actions: [{ do: 'set', on: 'target', look: { stroke: '#00ff00' } }] } } };
    const file = flow(
      {
        packages: { 'acme/brand': PACKAGE, 'other/studio': other },
        transitions: { own: { durationMs: 200, frames: [{ at: 0, opacity: 0 }] } },
        animate: { steps: [{ actions: [{ do: 'run', effect: 'brand.alert', on: 'a' }, { do: 'show', on: ['b'], with: 'brand.drop' }] }] },
      },
      { as: 'brand.service', fill: 'brand.brand', class: 'brand.critical', icon: 'brand.logo' },
    );
    const out = expandFour(file);
    expect(getAt(out, 'nodes.0')).toMatchObject({ label: 'A', tech: 'nestjs', fill: 'brand', icon: 'own:i1' });
    const classes = getAt(out, 'nodes.0.class') as string[];
    const alias = classes.find((name) => /^p\d+$/.test(name));
    expect(alias).toBeDefined();
    const styles = out.styles as JsonObject;
    expect(styles[`.${alias ?? ''}`]).toMatchObject({ stroke: 'brand', weight: 3 });
    const transitions = out.transitions as JsonObject;
    const transition = Object.keys(transitions).find((name) => name !== 'own' && name !== 'drop') ?? '';
    expect(transitions[transition]).toMatchObject({ durationMs: 500 });
    expect(getAt(out, 'animate.steps.0.actions.0')).toMatchObject({ do: 'play', motion: 'beat', on: 'a', times: 2, then: [{ do: 'set', on: 'a', look: { stroke: 'red' } }] });
    expect(getAt(out, 'animate.steps.0.actions.1')).toMatchObject({ do: 'show', on: ['b'], with: transition });
    const { spec } = readDiagram(file);
    expect(getAt(spec as unknown as JsonObject, 'nodes.0.fill')).toBe('#c33c00');
    const { svg } = await renderDiagram(spec);
    expect(svg).toContain('#c33c00');
  });

  it('expands effects with delay, target and then after the last action of the effect', () => {
    const pkg: JsonObject = {
      version: 1,
      order: 1,
      motions: { beat: { durationMs: 300, frames: [{ at: 100, scale: 1.1 }] } },
      effects: {
        alert: {
          actions: [
            { do: 'play', motion: 'beat', on: 'target', times: 2 },
            { do: 'set', on: 'target', look: { stroke: 'red' }, delayMs: 100 },
          ],
        },
      },
    };
    const file = flow({ packages: { 'ac/bg': pkg }, animate: { steps: [{ actions: [{ do: 'run', effect: 'alert', on: 'a', delayMs: 50, then: [{ do: 'hide', on: ['a'] }] }] }] } });
    const out = expandFour(file);
    const actions = getAt(out, 'animate.steps.0.actions');
    expect(actions).toEqual([
      { do: 'play', motion: 'beat', on: 'a', times: 2, delayMs: 50 },
      { do: 'set', on: 'a', look: { stroke: 'red' }, delayMs: 150 },
      { do: 'hide', on: ['a'], delayMs: 650 },
    ]);
    expect(JSON.stringify(out)).not.toContain('"run"');
    expect(out).not.toHaveProperty('effects');
  });

  it('counts actions after effects are opened', () => {
    const pkg: JsonObject = { version: 1, order: 1, effects: { many: { actions: Array.from({ length: 201 }, () => ({ do: 'camera' })) } } };
    const file = flow({ packages: { 'ac/bg': pkg }, animate: { steps: [{ actions: [{ do: 'run', effect: 'many', on: 'a' }] }] } });
    expect(() => readDiagram(file)).toThrow(/201|200|acciones|actions/i);
  });

  it('keeps the transitions and the edges of a state diagram', () => {
    const file: JsonObject = {
      type: 'state',
      format: 4,
      values: { v: 'x' },
      transitions: [{ from: 'a', to: 'b', label: 'go {{v}}', class: 'brand.critical' }],
      states: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
      styles: { '.critical': { order: 1, opacity: 0.5 } },
      packages: { 'acme/brand': PACKAGE },
    };
    const out = expandFour(file);
    expect(getAt(out, 'transitions.0')).toMatchObject({ from: 'a', to: 'b', label: 'go x' });
    expect(getAt(out, 'transitions.0.class')).toMatch(/^p\d+$/);
    expect(Array.isArray(out.transitions)).toBe(true);
  });

  it('reads pages with the format 4 definitions of their file', () => {
    const file: JsonObject = {
      type: 'pages',
      format: 4,
      values: { version: '2.1' },
      packages: { 'acme/brand': PACKAGE },
      pages: [{ id: 'p', name: 'P', diagram: { type: 'flow', nodes: [{ id: 'a', label: 'A {{version}}', as: 'brand.service' }], edges: [] } }],
    };
    const { doc, notices } = readPages(file);
    expect(notices).toEqual([]);
    const page = doc.pages[0]?.diagram as JsonObject;
    expect(getAt(page, 'nodes.0.label')).toBe('A 2.1');
    expect(getAt(page, 'nodes.0.stroke')).toBe('#c33c00');
  });
});

describe('fourNotices', () => {
  it('tells a ring of templates once, at its first name', () => {
    const file: JsonObject = { ...flow({ templates: { b: { as: 'a' }, a: { as: 'b' }, alone: { as: 'a' }, self: { as: 'self' } } }, {}, {}) };
    expect(fourNotices(file)).toEqual([
      { path: ['templates', 'a', 'as'], message: lookTexts().templateCycle('a -> b -> a') },
      { path: ['templates', 'self', 'as'], message: lookTexts().templateCycle('self -> self') },
    ]);
  });

  it('names the values, templates, styles, transitions and effects that do not exist', () => {
    const file = flow(
      {
        values: { version: '1' },
        transitions: { drop: { durationMs: 500, frames: [{ at: 0 }] } },
        effects: { alert: { actions: [] } },
        animate: { steps: [{ actions: [{ do: 'run', effect: 'nope', on: 'a' }, { do: 'show', on: ['b'], with: 'nada' }] }] },
      },
      { as: 'missing', label: '{{version}} {{other}}', class: 'unknown' },
      { class: 'also' },
    );
    const notices = fourNotices(file);
    const paths = notices.map(({ path }) => path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['nodes.0.as', 'nodes.0.label', 'nodes.0.class', 'edges.0.class', 'animate.steps.0.actions.0.effect', 'animate.steps.0.actions.1.with']));
    expect(notices.find(({ path }) => path.join('.') === 'nodes.0.as')?.message).toBe(lookTexts().unknownTemplate('missing'));
    expect(notices.find(({ path }) => path.join('.') === 'nodes.0.label')?.message).toBe(lookTexts().unknownValue('other'));
    expect(notices.find(({ path }) => path.join('.') === 'animate.steps.0.actions.0.effect')?.message).toContain('nope');
    expect(notices.find(({ path }) => path.join('.') === 'animate.steps.0.actions.1.with')?.message).toContain('nada');
  });

  it('says when a package has no lines, was changed by hand or has low contrast text', () => {
    const empty = { version: 1, order: 1 };
    const changed: JsonObject = { ...PACKAGE, hash: packageHash(PACKAGE), colors: { brand: '#123456' } };
    const low: JsonObject = { version: 1, order: 1, palette: { teal: ['#777777', '#888888'] } };
    const notices = fourNotices(flow({ packages: { 'aa/empty': empty, 'aa/changed': changed, 'aa/low': low } }, {}, {}));
    const paths = notices.map(({ path }) => path.join('.'));
    expect(paths).toContain('packages.aa/empty');
    expect(paths).toContain('packages.aa/changed');
    expect(paths).toContain('packages.aa/low.palette.teal');
    expect(notices.find(({ path }) => path.join('.') === 'packages.aa/empty')?.message).toBe(lookTexts().emptyPackage('aa/empty'));
    expect(notices.find(({ path }) => path.join('.') === 'packages.aa/changed')?.message).toBe(lookTexts().changedPackage('aa/changed'));
  });

  it('does not refuse a package with only its valid hash', () => {
    const copy = { ...PACKAGE };
    const hash = packageHash(definitionsIn(flow({ packages: { 'ac/bg': copy } })).packages?.['ac/bg'] ?? {});
    expect(fourNotices(flow({ packages: { 'ac/bg': { ...copy, hash } } })).filter(({ message }) => message === lookTexts().changedPackage('ac/bg'))).toEqual([]);
  });

  it('gives the paths of a page from the root of the file', () => {
    const file: JsonObject = {
      type: 'pages',
      format: 4,
      values: { version: '1' },
      pages: [{ id: 'p', name: 'P', diagram: { type: 'flow', nodes: [{ id: 'a', label: '{{nope}}', as: 'nada', class: 'x' }], edges: [] } }],
    };
    const paths = fourNotices(file).map(({ path }) => path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['pages.0.diagram.nodes.0.label', 'pages.0.diagram.nodes.0.as', 'pages.0.diagram.nodes.0.class']));
  });

  it('reports unknown values in the labels of the transitions of a state', () => {
    const file: JsonObject = { type: 'state', format: 4, transitions: [{ from: 'a', to: 'b', label: '{{nope}}' }], states: [{ id: 'a' }, { id: 'b' }] };
    expect(fourNotices(file).map(({ path }) => path.join('.'))).toEqual(['transitions.0.label']);
  });
});

describe('resolveLook with format 4', () => {
  it('uses the colours of the package palette and their contrast notice', () => {
    const file = flow({ packages: { 'acme/brand': PACKAGE }, colors: {} }, { fill: 'teal', textColor: 'brand' });
    const { spec, notices } = readDiagram(file);
    expect(getAt(spec as unknown as JsonObject, 'nodes.0.fill')).toBe('#0b4f59');
    expect(notices).toEqual([]);
    const low = flow({ packages: { 'acme/brand': { version: 1, order: 1, palette: { teal: ['#777777', '#888888'] } } } }, { fill: 'teal' });
    expect(fourNotices(low).map(({ path }) => path.join('.'))).toEqual(['packages.acme/brand.palette.teal', 'packages.acme/brand.palette.teal']);
  });

  it('names template and package origins', () => {
    const file = flow({ packages: { 'acme/brand': PACKAGE }, templates: { service: { fill: '#123456', opacity: 0.4 } } }, { as: 'service', class: 'critical', fill: '#abcdef' });
    const node = (file.nodes as JsonObject[])[0] ?? {};
    const origins = lookOrigins(file, node, 'node');
    expect(origins.fill).toEqual({ from: 'own', value: '#abcdef' });
    expect(origins.opacity).toEqual({ from: 'template', name: 'service', value: 0.4 });
    expect(origins.stroke).toEqual({ from: 'package', package: 'acme/brand', selector: '.critical', value: '#c33c00' });
  });

  it('uses the palette of a package and resolves packets, icons and motions from a package', () => {
    const file = flow(
      {
        packages: { 'acme/brand': PACKAGE },
        animate: { steps: [{ actions: [{ do: 'play', motion: 'brand.beat', on: 'a' }, { do: 'send', packet: 'brand.pedido', path: ['a', 'b'] }, { do: 'show', on: ['b'], with: 'brand.drop' }] }] },
      },
      { fill: 'gray', icon: 'brand.logo' },
      { carry: 'brand.pedido' },
    );
    const { spec, notices } = readDiagram(file);
    expect(notices).toEqual([]);
    expect(getAt(spec as unknown as JsonObject, 'nodes.0.fill')).toBe('#112233');
    expect(getAt(spec as unknown as JsonObject, 'nodes.0.icon')).toBe('own:logo');
    expect(getAt(spec as unknown as JsonObject, 'edges.0.carry')).toBe('pedido');
    expect(getAt(spec as unknown as JsonObject, 'animate.steps.0.actions.0.motion')).toBe('beat');
    expect(getAt(spec as unknown as JsonObject, 'animate.steps.0.actions.1.packet')).toBe('pedido');
    expect(getAt(spec as unknown as JsonObject, 'transitions.drop')).toBeDefined();
  });

  it('leaves the frames of a transition with their final colours', () => {
    const file = flow({ transitions: { drop: { durationMs: 500, frames: [{ at: 0, stroke: 'red', opacity: 0 }] } } }, { fill: 'teal' });
    const { spec } = readDiagram(file);
    expect(getAt(spec as unknown as JsonObject, 'transitions.drop.frames.0')).toEqual({ at: 0, stroke: '#b23a48', opacity: 0 });
  });

  it('draws the same bytes as before without a package palette', () => {
    const old = flow({}, { fill: 'teal' });
    const out = expandFour(old);
    expect(out).toBe(old);
    const { spec } = readDiagram(old);
    expect(getAt(spec as unknown as JsonObject, 'nodes.0.fill')).toBe('#0b4f59');
  });

  it('knows format 4 in firstUse and raiseFormat', async () => {
    const { firstUse, neededFormat, raiseFormat } = await import('../look/format.js');
    const value = { type: 'flow', nodes: [{ id: 'a', label: '{{x}}' }], edges: [], values: { x: '1' } };
    expect(neededFormat(value)).toBe(4);
    expect(firstUse(value)?.path).toEqual(['values']);
    expect(raiseFormat(value)).toMatchObject({ format: 4 });
    const unknown = { type: 'flow', nodes: [{ id: 'a', label: '{{x}}' }], edges: [] };
    expect(neededFormat(unknown)).toBeUndefined();
    expect(neededFormat({ ...unknown, nodes: [{ id: 'a', as: 'service' }] })).toBe(4);
    expect(firstUse({ ...unknown, nodes: [{ id: 'a', class: 'x' }], styles: { '.x': { order: 1, class: 'y' } } })?.path).toEqual(['styles', '.x', 'class']);
    expect(firstUse({ ...unknown, nodes: [], edges: [], animate: { steps: [{ actions: [{ do: 'run', effect: 'x', on: 'a' }] }] } })?.path).toEqual(['animate', 'steps', 0, 'actions', 0, 'do']);
    expect(firstUse({ ...unknown, nodes: [], edges: [], transitions: { drop: { durationMs: 500, frames: [{ at: 0 }] } } })?.path).toEqual(['transitions']);
    expect(neededFormat({ type: 'pages', pages: [{ id: 'p', name: 'P', diagram: { type: 'flow', nodes: [], edges: [], values: { x: '1' } } }] })).toBe(4);
    expect(firstUse({ ...unknown, nodes: [], edges: [], animate: { steps: [{ actions: [{ do: 'show', on: ['a'], with: 'drop' }] }] } })?.path).toEqual(['animate', 'steps', 0, 'actions', 0, 'with']);
    expect(firstUse({ ...unknown, nodes: [], edges: [], motions: { x: { durationMs: 300, frames: [], ripple: 2 } } })?.path).toEqual(['motions', 'x', 'ripple']);
    expect(firstUse({ ...unknown, nodes: [{ id: 'a', title: '{{x}}' }], edges: [], values: { x: '1' } })?.path).toEqual(['values']);
    expect(firstUse({ ...unknown, title: 'Hi {{x}}', nodes: [], edges: [], values: { x: '1' } })?.path).toEqual(['values']);
  });

  it('refuses invalid format 4 fields in their place', () => {
    expect(() => readDiagram(flow({ values: { b: '{{a}}' } }))).toThrow();
    expect(() => readDiagram(flow({ styles: { '.a': { order: 1, class: 'b' }, '.b': { order: 2, class: 'a' } } }))).toThrow();
    expect(() => readDiagram(flow({}, { as: 'Mal' }))).toThrow();
    expect(() => readDiagram(flow({}, { as: 'nada' }))).not.toThrow();
    expect(() => readDiagram(flow({ packages: { 'aa/bb': { version: 1, order: 1, palette: { teal: ['#000000'] } } } }))).toThrow();
    expect(() => readDiagram(flow({ packages: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`aa/b${i}`, { version: 1, order: i + 1, values: { a: 'b' } }])) }))).toThrow();
  });

  it('keeps a hostile name of each list as a plain name', () => {
    const file: JsonObject = JSON.parse(
      JSON.stringify({
        type: 'flow',
        format: 4,
        values: { constructor: 'x' },
        templates: { constructor: { label: '{{constructor}}' } },
        transitions: { constructor: { durationMs: 500, frames: [{ at: 0 }] } },
        effects: { constructor: { actions: [] } },
        packages: { 'aa/constructor': { version: 1, order: 1, values: { constructor: 'y' }, colors: { constructor: '#123456' } } },
        nodes: [{ id: 'a', label: '{{constructor}}', as: 'constructor', fill: 'constructor' }],
        edges: [],
      }),
    );
    const { spec } = readDiagram(file);
    expect(getAt(spec as unknown as JsonObject, 'nodes.0.label')).toBe('x');
    expect(getAt(spec as unknown as JsonObject, 'nodes.0.fill')).toBe('#123456');
  });
});

describe('styles that stand on each other through a package', () => {
  const looksOf = (order: readonly [number, number]): unknown => {
    const packages = { 'acme/brand': { version: 1, order: 1, styles: { '.one': { order: order[0], class: 'two', weight: 2 }, '.two': { order: order[1], class: 'own', opacity: 0.5 } } } };
    const doc = expandFour(flow({ packages, styles: { '.own': { order: 1, class: 'one', stroke: 'red' }, '.top': { order: 2, class: 'own', line: 'dashed' } } }));
    const { styles } = definitionsIn(doc);
    return Object.fromEntries(Object.entries(styles).map(([selector, { order: _order, ...look }]) => [selector, look]));
  };

  it('give the same look in any order, and still give theirs to others', () => {
    expect(looksOf([1, 2])).toEqual({ '.one': { weight: 2 }, '.two': { opacity: 0.5 }, '.own': { stroke: 'red' }, '.top': { stroke: 'red', line: 'dashed' } });
    expect(looksOf([2, 1])).toEqual(looksOf([1, 2]));
  });
});

describe('what a file of pages tells', () => {
  it('has each notice once, and those of the pages in their place', () => {
    const page = { type: 'flow', nodes: [{ id: 'a', as: 'nobody', label: '{{none}}' }], edges: [] };
    const file: JsonObject = { type: 'pages', format: 4, templates: { t: { sub: 'x' } }, pages: ['p', 'q'].map((id) => ({ id, name: id, diagram: page })) };
    const told = readPages(file).notices.map(({ path, message }) => `${path.join('.')} ${message}`);
    expect(new Set(told).size).toBe(told.length);
    expect(told).toEqual(expect.arrayContaining(fourNotices(file).map(({ path, message }) => `${path.join('.')} ${message}`)));
    expect(told.some((notice) => notice.startsWith('pages.1.diagram.nodes.0'))).toBe(true);
  });
});
