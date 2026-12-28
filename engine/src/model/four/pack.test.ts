import { describe, expect, test } from 'vitest';
import type { JsonObject } from '../model.js';
import { packageFrom, packageHash, isChangedByHand, packageUses, readPack, withPackage, withoutPackage, writePack, type ReadPack } from './pack.js';
import { PACKAGES_BYTES_MAX } from './limits.js';
import type { PackageContent, PackageCopy } from './types.js';

const META = { name: 'acme/brand', version: 2, title: 'Acme', author: 'Acme', license: 'MIT' };
const ICON = '<svg viewBox="0 0 8 8"><path d="M1 1h6v6H1z"/></svg>';
const isObject = (value: unknown): value is JsonObject => typeof value === 'object' && value !== null && !Array.isArray(value);

const sourceFile = (): JsonObject => ({
  format: 4,
  packages: { 'acme/tones': { version: 1, order: 1, palette: { teal: ['#0b4f59', '#7fd1de'] } } },
  colors: { brand: '#c33c00', unused: '#111111' },
  styles: {
    '.base': { order: 1, stroke: 'brand' },
    '.critical': { order: 2, class: 'base', weight: 3 },
    '.other': { order: 3, fill: 'unused' },
  },
  motions: {
    beat: { durationMs: 200, frames: [{ at: 0, scale: 1 }, { at: 100, scale: 1.1, blur: 4 }], burst: 8, burstColor: 'brand', burstFigure: 'star', ripple: 2, shine: true },
    unused: { durationMs: 300, frames: [{ at: 0, opacity: 1 }] },
  },
  packets: { order: { label: 'Order', icon: 'own:box', color: 'teal' }, unused: { label: 'X' } },
  icons: { box: ICON, unused: '<svg viewBox="0 0 8 8"><path d="M0 0h1v1z"/></svg>' },
  values: { version: '2.1', unused: 'x' },
  templates: { service: { tech: 'nestjs', class: 'critical', motion: 'beat', icon: 'own:box' }, unused: { tech: 'x' } },
  transitions: { drop: { durationMs: 500, frames: [{ at: 0, y: -60, opacity: 0, glow: 4 }] }, unused: { durationMs: 300, frames: [{ at: 0, y: 0 }] } },
  effects: {
    alert: { actions: [{ do: 'play', motion: 'beat', on: 'target', times: 2 }, { do: 'set', on: 'target', look: { stroke: 'brand' } }, { do: 'show', on: ['target'], with: 'drop' }, { do: 'send', packet: 'order', path: ['target', 'target'] }] },
    unused: { actions: [{ do: 'play', motion: 'unused', on: 'target' }] },
  },
});

const fullPack = (): ReadPack =>
  packageFrom(sourceFile(), { templates: ['service'], effects: ['alert'], values: ['version'], transitions: ['drop'], palette: ['teal'] }, META);

describe('packages: hash and links', () => {
  test('the hash is SHA-256 of sorted JSON without meta or order', () => {
    const a: PackageContent = { colors: { brand: '#c33c00' }, styles: { '.a': { order: 1, fill: 'brand' } } };
    const b: PackageContent = { styles: { '.a': { order: 1, fill: 'brand' } }, colors: { brand: '#c33c00' } };
    expect(packageHash(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(packageHash(a)).toBe(packageHash(b));
    const copy: PackageCopy = { ...a, version: 3, order: 7, title: 'Acme', author: 'Acme', license: 'MIT', hash: 'x' };
    expect(packageHash(copy)).toBe(packageHash(a));
    expect(isChangedByHand(copy)).toBe(true);
    expect(isChangedByHand({ ...copy, hash: packageHash(a) })).toBe(false);
    expect(isChangedByHand({ ...a, version: 1, order: 1 })).toBe(false);
  });

  test('packageFrom takes all that the picks need over several levels and leaves out the rest', () => {
    const pack = fullPack();
    expect(Object.keys(pack.copy.palette ?? {})).toEqual(['teal']);
    expect(Object.keys(pack.copy.colors ?? {})).toEqual(['brand']);
    expect(Object.keys(pack.copy.styles ?? {}).sort()).toEqual(['.base', '.critical']);
    expect(Object.keys(pack.copy.motions ?? {})).toEqual(['beat']);
    expect(Object.keys(pack.copy.packets ?? {})).toEqual(['order']);
    expect(Object.keys(pack.copy.icons ?? {})).toEqual(['box']);
    expect(Object.keys(pack.copy.values ?? {})).toEqual(['version']);
    expect(Object.keys(pack.copy.templates ?? {})).toEqual(['service']);
    expect(Object.keys(pack.copy.transitions ?? {})).toEqual(['drop']);
    expect(Object.keys(pack.copy.effects ?? {})).toEqual(['alert']);
    expect(pack.copy.version).toBe(2);
    expect(pack.copy.title).toBe('Acme');
    expect(pack.copy.author).toBe('Acme');
    expect(pack.copy.license).toBe('MIT');
    expect(pack.copy.hash).toBe(packageHash(pack.copy));
    expect(isChangedByHand(pack.copy)).toBe(false);
    expect(pack.copy.motions?.beat).toEqual({ durationMs: 200, frames: [{ at: 0, scale: 1 }, { at: 100, scale: 1.1, blur: 4 }], burst: 8, burstColor: 'brand', burstFigure: 'star', ripple: 2, shine: true });
  });

  test('picking a style by its name without the dot brings its base and colours', () => {
    const pack = packageFrom(sourceFile(), { styles: ['critical'] }, { name: 'acme/style', version: 1 });
    expect(Object.keys(pack.copy.styles ?? {}).sort()).toEqual(['.base', '.critical']);
    expect(Object.keys(pack.copy.colors ?? {})).toEqual(['brand']);
    expect(pack.copy.templates).toBeUndefined();
  });

  test('bad meta is refused', () => {
    expect(() => packageFrom(sourceFile(), {}, { name: 'Bad/Name', version: 1 })).toThrow();
    expect(() => packageFrom(sourceFile(), {}, { name: 'acme/ok', version: 0 })).toThrow();
    expect(() => packageFrom(sourceFile(), {}, { name: 'acme/ok', version: 1, license: 'WTF' })).toThrow();
  });

  test('the input file is not changed', () => {
    const file = sourceFile();
    const before = JSON.stringify(file);
    packageFrom(file, { templates: ['service'] }, META);
    expect(JSON.stringify(file)).toBe(before);
  });
});

describe('packages: files', () => {
  test('readPack(writePack(x)) gives x, with every kind of content', () => {
    const pack = fullPack();
    const text = writePack(pack);
    expect(text.startsWith('package acme/brand 2')).toBe(true);
    const read = readPack(text);
    if ('errors' in read) throw new Error(read.errors.join('\n'));
    expect(read.pack).toEqual(pack);
    const again = readPack(writePack(read.pack));
    if ('errors' in again) throw new Error(again.errors.join('\n'));
    expect(again.pack).toEqual(read.pack);
  });

  test('style order and package order keep their place', () => {
    const copy: PackageCopy = { version: 1, order: 4, styles: { '.late': { order: 5, fill: 'teal' }, '.early': { order: 2, stroke: '#123456' } } };
    const read = readPack(writePack({ name: 'acme/order', copy }));
    if ('errors' in read) throw new Error(read.errors.join('\n'));
    expect(read.pack.copy.order).toBe(4);
    expect(read.pack.copy.styles?.['.late']?.order).toBe(5);
    expect(read.pack.copy.styles?.['.early']?.order).toBe(2);
  });

  test('readPack refuses more than 256 KB', () => {
    const result = readPack(' '.repeat(PACKAGES_BYTES_MAX + 1));
    expect('errors' in result && result.errors.length).toBeGreaterThan(0);
  });

  test('readPack refuses more than one package', () => {
    const text = writePack(fullPack());
    const result = readPack(`${text}\n${text}`);
    expect('errors' in result).toBe(true);
  });

  test('readPack refuses any other line', () => {
    const text = writePack(fullPack());
    expect('errors' in readPack(`architecture right format 4\n${text}`)).toBe(true);
    expect('errors' in readPack(`${text}  something else\n`)).toBe(true);
  });

  test('readPack refuses bad names, bad licences and bad icons', () => {
    expect('errors' in readPack('package Bad/Name 2')).toBe(true);
    expect('errors' in readPack('package acme/brand 2\n  value Bad "x"')).toBe(true);
    expect('errors' in readPack('package acme/brand 2\n  value __proto__ "x"')).toBe(true);
    expect('errors' in readPack('package acme/brand 2 [license: WTF]')).toBe(true);
    expect('errors' in readPack('package acme/brand 2\n  icon box "<!DOCTYPE svg><svg viewBox=\'0 0 4 4\'><path d=\'M0 0h2v2z\'/></svg>"')).toBe(true);
  });

  test('a hostile name that is a valid name stays only in its own key', () => {
    const read = readPack('package acme/brand 1\n  value constructor "x"\n  color toString "#123456"'.replace('color toString', 'color valid'));
    if ('errors' in read) throw new Error(read.errors.join('\n'));
    expect(Object.hasOwn(read.pack.copy.values ?? {}, 'constructor')).toBe(true);
    expect(read.pack.copy.values?.constructor).toBe('x');
    expect(Object.hasOwn(read.pack.copy.colors ?? {}, 'valid')).toBe(true);
  });
});

describe('packages: in a file', () => {
  test('withPackage adds format 4 and keeps the order of an older copy', () => {
    const file: JsonObject = { type: 'flow', nodes: [] };
    const first = withPackage(file, fullPack());
    expect(first.format).toBe(4);
    expect(file.packages).toBeUndefined();
    const packages = first.packages;
    expect(isObject(packages)).toBe(true);
    if (!isObject(packages)) return;
    expect(Object.keys(packages)).toEqual(['acme/brand']);
    const old = packages['acme/brand'];
    expect(isObject(old) ? old.order : undefined).toBe(1);
    const other = packageFrom(sourceFile(), { values: ['version'] }, { name: 'acme/other', version: 1 });
    const second = withPackage(first, other);
    expect(second.format).toBe(4);
    const secondPackages = second.packages;
    if (!isObject(secondPackages)) throw new Error('no packages');
    const secondOther = secondPackages['acme/other'];
    expect(isObject(secondOther) ? secondOther.order : undefined).toBe(2);
    const replaced = withPackage(second, { ...fullPack(), copy: { ...fullPack().copy, version: 3 } });
    const replacedPackages = replaced.packages;
    if (!isObject(replacedPackages)) throw new Error('no packages');
    const replacedCopy = replacedPackages['acme/brand'];
    expect(isObject(replacedCopy) ? replacedCopy.order : undefined).toBe(1);
    expect(isObject(replacedCopy) ? replacedCopy.version : undefined).toBe(3);
  });

  test('withoutPackage takes only that one away and changes nothing in place', () => {
    const first = withPackage({ type: 'flow', nodes: [] }, fullPack());
    const other = packageFrom(sourceFile(), { values: ['version'] }, { name: 'acme/other', version: 1 });
    const both = withPackage(first, other);
    const next = withoutPackage(both, 'acme/brand');
    const nextPackages = next.packages;
    if (!isObject(nextPackages)) throw new Error('no packages');
    expect(Object.keys(nextPackages)).toEqual(['acme/other']);
    expect(isObject(both.packages) && Object.keys(both.packages).length).toBe(2);
    expect(withoutPackage(both, 'acme/missing')).toBe(both);
    expect(withoutPackage(next, 'acme/other').packages).toBeUndefined();
  });

  test('packageUses counts the pieces, actions and texts that would lose their look', () => {
    const file: JsonObject = {
      type: 'architecture',
      format: 4,
      packages: {
        'acme/brand': {
          version: 1,
          order: 1,
          palette: { teal: ['#0b4f59', '#7fd1de'] },
          colors: { brand: '#c33c00' },
          styles: { '.base': { order: 1, stroke: 'brand' }, '.critical': { order: 2, class: 'base', weight: 3 } },
          motions: { beat: { durationMs: 200, frames: [{ at: 0, scale: 1 }] } },
          packets: { order: { label: 'Order', icon: 'own:box' } },
          icons: { box: ICON },
          values: { version: '2.1' },
          templates: { service: { tech: 'nestjs', class: 'critical' } },
          transitions: { drop: { durationMs: 500, frames: [{ at: 0, y: -60 }] } },
          effects: { alert: { actions: [{ do: 'set', on: 'target', look: { stroke: 'brand' } }] } },
        },
      },
      styles: { '.soft': { order: 1, class: 'critical', stroke: 'brand' } },
      nodes: [
        { id: 'a', label: 'API {{version}}', as: 'service', class: 'critical', color: 'brand' },
        { id: 'b', label: 'B', class: 'soft' },
        { id: 'c', label: 'C', motion: 'beat', icon: 'own:box' },
      ],
      edges: [
        { from: 'a', to: 'b', carry: 'order' },
        { from: 'b', to: 'c' },
      ],
      animate: {
        steps: [
          { actions: [{ do: 'run', effect: 'alert', on: 'a' }] },
          { actions: [{ do: 'show', on: ['b'], with: 'drop' }] },
        ],
      },
    };
    expect(packageUses(file, 'acme/brand')).toBe(6);
    expect(packageUses(file, 'acme/none')).toBe(0);
  });
});

describe('packages: made from a file with packages', () => {
  const file: JsonObject = {
    type: 'pages',
    format: 4,
    packages: {
      'acme/brand': {
        version: 1,
        order: 1,
        colors: { tone: '#0b4f59' },
        styles: { '.critical': { order: 1, stroke: 'tone' } },
        motions: { beat: { durationMs: 200, frames: [{ at: 0, scale: 1 }] } },
        icons: { logo: ICON },
      },
    },
    styles: { '.critical': { order: 1, class: 'brand.critical', weight: 3 } },
    values: { v: '2' },
    pages: [{ id: 'p', title: 'P', diagram: { type: 'flow', templates: { box: { class: 'critical', label: 'v{{v}} {{none}}', icon: 'own:brand.logo', motion: 'brand.beat' } }, nodes: [], edges: [] } }],
  };

  test('takes what they give, with names that stay right alone', () => {
    const { copy } = packageFrom(file, { templates: ['box'] }, META);
    expect(copy.values).toEqual({ v: '2' });
    expect(copy.icons).toEqual({ logo: ICON });
    expect(copy.colors).toEqual({ tone: '#0b4f59' });
    expect(copy.templates).toEqual({ box: { class: 'critical', label: 'v{{v}} {{none}}', icon: 'own:logo', motion: 'beat' } });
    const base = String(copy.styles?.['.critical']?.class);
    expect(copy.styles?.[`.${base}`]).toEqual({ order: 1, stroke: 'tone' });
    expect(copy.styles?.['.critical']).toEqual({ order: 2, class: base, weight: 3 });
    expect(readPack(writePack({ name: META.name, copy }))).toEqual({ pack: { name: META.name, copy } });
  });

  test('takes two templates that ask for each other', () => {
    const { copy } = packageFrom({ format: 4, templates: { a: { as: 'b' }, b: { as: 'a' } } }, { templates: ['a'] }, META);
    expect(Object.keys(copy.templates ?? {})).toEqual(['b', 'a'].sort());
  });

  test('refuses to write what the lines cannot say', () => {
    expect(() => writePack({ name: 'acme/brand', copy: { version: 1, order: 1, templates: { a: { inventado: 1 } } } })).toThrow('acme/brand');
  });

  test('counts the boxes that a style of all the boxes dresses', () => {
    const drawn: JsonObject = { type: 'flow', format: 4, packages: { 'acme/all': { version: 1, order: 1, styles: { node: { order: 1, weight: 3 } } } }, nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }] };
    expect(packageUses(drawn, 'acme/all')).toBe(2);
  });
});
