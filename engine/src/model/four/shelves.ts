import type { Definitions, StyleRule } from '../../specs/look.js';
import { inOrder } from '../look/definitions.js';
import { isPackageRef } from '../look/table.js';
import type { PackageContent, PackageCopy } from './types.js';

/* What the packages and the file define. With the same name the file wins over the packages, and a later package over the ones before; `brand.critical` reaches the one of the package `acme/brand`. */

export interface OpenPackage {
  /** `acme/brand`. */
  key: string;
  /** `brand`. */
  short: string;
  copy: PackageCopy;
}

/** From the weakest to the strongest. */
export const packagesInOrder = (packages: Definitions['packages'] = {}): OpenPackage[] =>
  Object.entries(packages)
    .map(([key, copy]): OpenPackage => ({ key, short: key.slice(key.lastIndexOf('/') + 1), copy }))
    .sort((a, b) => a.copy.order - b.copy.order || (a.key < b.key ? -1 : 1));

/** The package and the name of `brand.critical`; undefined for a plain name. */
export function splitRef(ref: string): [pack: string, name: string] | undefined {
  const dot = ref.indexOf('.');
  return isPackageRef(ref) ? [ref.slice(0, dot), ref.slice(dot + 1)] : undefined;
}

/** A name with this start that `isTaken` does not have. */
export function freeName(start: string, isTaken: (name: string) => boolean): string {
  let i = 1;
  while (isTaken(`${start}${i}`)) i += 1;
  return `${start}${i}`;
}

export interface Kept<T> {
  value: T;
  /** Who gives it; undefined for the file. */
  pack?: OpenPackage;
}

/** The definitions of one kind. One of a package that another one hides gets a name of its own when somebody asks for it. */
export class Shelf<T> {
  private readonly kept = new Map<string, Kept<T>>();
  private readonly hidden = new Map<T, string>();

  constructor(
    private readonly packages: readonly OpenPackage[],
    private readonly listOf: (content: PackageContent) => Readonly<Record<string, T>> | undefined,
    own: Readonly<Record<string, T>> | undefined,
    private readonly start: string,
  ) {
    for (const pack of packages) for (const [name, value] of Object.entries(listOf(pack.copy) ?? {})) this.kept.set(name, { value, pack });
    for (const [name, value] of Object.entries(own ?? {})) this.kept.set(name, { value });
  }

  find(ref: string): Kept<T> | undefined {
    const parts = splitRef(ref);
    if (parts === undefined) return this.kept.get(ref);
    const [short, name] = parts;
    for (const pack of [...this.packages].reverse()) {
      const list = pack.short === short ? this.listOf(pack.copy) : undefined;
      const value = list && Object.hasOwn(list, name) ? list[name] : undefined;
      if (value !== undefined) return { value, pack };
    }
    return undefined;
  }

  has = (name: string): boolean => this.kept.has(name);

  /** The plain name that `ref` has in the opened document; undefined when nobody has it. */
  nameOf(ref: string): string | undefined {
    const parts = splitRef(ref);
    if (parts === undefined) return this.kept.has(ref) ? ref : undefined;
    const found = this.find(ref);
    if (found === undefined) return undefined;
    if (this.kept.get(parts[1])?.value === found.value) return parts[1];
    const known = this.hidden.get(found.value);
    if (known !== undefined) return known;
    const name = freeName(this.start, this.has);
    this.hidden.set(found.value, name);
    this.kept.set(name, found);
    return name;
  }

  /** The names that a person can write, to suggest one. */
  names(): string[] {
    const made = new Set(this.hidden.values());
    const plain = [...this.kept.keys()].filter((name) => !made.has(name));
    return [...plain, ...this.packages.flatMap(({ short, copy }) => Object.keys(this.listOf(copy) ?? {}).map((name) => `${short}.${name}`))];
  }

  /** Each value after `open`, by its plain name. What `open` asks for in this same shelf comes too. */
  opened(open: (value: T) => T): Record<string, T> {
    const entries: [string, T][] = [];
    // A `Map` also gives what is added while it is read.
    for (const [name, { value }] of this.kept) entries.push([name, open(value)]);
    return Object.fromEntries(entries);
  }
}

export interface OpenStyle {
  selector: string;
  rule: StyleRule;
  pack?: OpenPackage;
}

/** The styles, which have an order, a dot before their name and others that they are based on. */
export class StyleShelf {
  /** From the weakest to the strongest: those of each package go together, and those of the file go last. */
  readonly all: readonly OpenStyle[];
  private readonly seen = new Map<string, OpenStyle>();
  private readonly hidden = new Map<OpenStyle, string>();

  constructor(
    private readonly packages: readonly OpenPackage[],
    own: Definitions['styles'],
  ) {
    const listOf = (styles: Definitions['styles'], pack?: OpenPackage): OpenStyle[] => inOrder(styles).map(([selector, rule]) => ({ selector, rule, ...(pack ? { pack } : {}) }));
    this.all = [...packages.flatMap((pack) => listOf(pack.copy.styles ?? {}, pack)), ...listOf(own)];
    for (const style of this.all) this.seen.set(style.selector, style);
  }

  find(ref: string): OpenStyle | undefined {
    const parts = splitRef(ref);
    if (parts === undefined) return this.seen.get(`.${ref}`);
    return this.all.filter(({ selector, pack }) => pack?.short === parts[0] && selector === `.${parts[1]}`).at(-1);
  }

  has = (selector: string): boolean => this.seen.has(selector) || [...this.hidden.values()].includes(selector);

  /** The selector of a style in the opened document. */
  selectorOf(style: OpenStyle): string {
    if (this.seen.get(style.selector) === style) return style.selector;
    const known = this.hidden.get(style);
    if (known !== undefined) return known;
    const selector = freeName('.p', this.has);
    this.hidden.set(style, selector);
    return selector;
  }

  basesOf({ rule }: OpenStyle): OpenStyle[] {
    return classRefs(rule.class).flatMap((ref) => this.find(ref) ?? []);
  }

  /** The ones that an element can have: those that no other one hides, and those that somebody asked for. */
  used = (): OpenStyle[] => this.all.filter((style) => this.seen.get(style.selector) === style || this.hidden.has(style));

  names(): string[] {
    const plain = [...this.seen.keys()].filter((selector) => selector.startsWith('.')).map((selector) => selector.slice(1));
    return [...plain, ...this.all.flatMap(({ selector, pack }) => (pack && selector.startsWith('.') ? [`${pack.short}${selector}`] : []))];
  }
}

/** The names of a `class`, of an element or of a style. */
export const classRefs = (value: unknown): string[] => (Array.isArray(value) ? value : [value]).filter((name) => typeof name === 'string');

/** All that a diagram sees, by its kind. */
export interface Shelves {
  palette: Shelf<[string, string]>;
  colors: Shelf<string>;
  styles: StyleShelf;
  motions: Shelf<NonNullable<Definitions['motions']>[string]>;
  packets: Shelf<NonNullable<Definitions['packets']>[string]>;
  icons: Shelf<string>;
  values: Shelf<string>;
  templates: Shelf<NonNullable<Definitions['templates']>[string]>;
  transitions: Shelf<NonNullable<Definitions['transitions']>[string]>;
  effects: Shelf<NonNullable<Definitions['effects']>[string]>;
}

export function shelvesOf(definitions: Definitions): Shelves {
  const packages = packagesInOrder(definitions.packages);
  return {
    palette: new Shelf(packages, ({ palette }) => palette, undefined, 'pal'),
    colors: new Shelf(packages, ({ colors }) => colors, definitions.colors, 'c'),
    styles: new StyleShelf(packages, definitions.styles),
    motions: new Shelf(packages, ({ motions }) => motions, definitions.motions, 'm'),
    packets: new Shelf(packages, ({ packets }) => packets, definitions.packets, 'k'),
    icons: new Shelf(packages, ({ icons }) => icons, definitions.icons, 'i'),
    values: new Shelf(packages, ({ values }) => values, definitions.values, 'v'),
    templates: new Shelf(packages, ({ templates }) => templates, definitions.templates, 't'),
    transitions: new Shelf(packages, ({ transitions }) => transitions, definitions.transitions, 't'),
    effects: new Shelf(packages, ({ effects }) => effects, definitions.effects, 'e'),
  };
}
