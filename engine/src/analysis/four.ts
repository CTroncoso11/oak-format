import type { JsonObject } from '../model/model.js';
import { isObject } from '../model/model.js';
import { OWN_PREFIX } from '../model/icons/own.js';
import { isLookName } from '../model/look/rules.js';
import type { Visit } from './suggest/outline.js';
import { ownOf } from './suggest/own.js';

/* The names that a file of format 4 and its packages give, read from its data and from its text, which has them also while they are being written. */

const NAME_KINDS = ['values', 'templates', 'transitions', 'effects', 'styles', 'motions', 'packets', 'icons'] as const;
type FourNameKind = (typeof NAME_KINDS)[number];

interface FourColor {
  name: string;
  /** Its light colour, when it is written already. */
  hex?: string;
}

type Names = Record<FourNameKind, string[]>;

interface FourPackage extends Names {
  name: string;
  /** What goes before the dot: `brand` in `acme/brand`. */
  short: string;
  colors: FourColor[];
  palette: FourColor[];
}

export interface FourNames extends Names {
  packages: FourPackage[];
}

const noNames = (): Names => ({ values: [], templates: [], transitions: [], effects: [], styles: [], motions: [], packets: [], icons: [] });
export const NO_FOUR: FourNames = { ...noNames(), packages: [] };

/** What the word of a line defines. */
const KIND_OF: Readonly<Record<string, FourNameKind>> = { value: 'values', template: 'templates', transition: 'transitions', effect: 'effects', style: 'styles', motion: 'motions', packet: 'packets', icon: 'icons' };

function addName(names: Names, kind: FourNameKind, written: string): void {
  // `style node` is about all the boxes, and no box can ask for it.
  if (kind === 'styles' && !written.startsWith('.')) return;
  const name = kind === 'styles' ? written.slice(1) : written;
  if (isLookName(name) && !names[kind].includes(name)) names[kind].push(name);
}

function addColor(colors: FourColor[], name: string, hex: unknown): void {
  if (isLookName(name) && !colors.some((color) => color.name === name)) colors.push({ name, ...(typeof hex === 'string' ? { hex } : {}) });
}

function packageIn(four: FourNames, name: string): FourPackage {
  const known = four.packages.find((pkg) => pkg.name === name);
  if (known) return known;
  const made: FourPackage = { ...noNames(), name, short: name.slice(name.lastIndexOf('/') + 1), colors: [], palette: [] };
  four.packages.push(made);
  return made;
}

const entriesOf = (value: unknown): [string, unknown][] => (isObject(value) ? Object.entries(value) : []);

function addNames(names: Names, data: JsonObject): void {
  for (const kind of NAME_KINDS) for (const [name] of entriesOf(data[kind])) addName(names, kind, name);
}

function addData(four: FourNames, data: JsonObject): void {
  addNames(four, data);
  for (const [name, copy] of entriesOf(data.packages)) {
    if (!isObject(copy)) continue;
    const pkg = packageIn(four, name);
    addNames(pkg, copy);
    for (const [color, hex] of entriesOf(copy.colors)) addColor(pkg.colors, color, hex);
    for (const [color, pair] of entriesOf(copy.palette)) addColor(pkg.palette, color, Array.isArray(pair) ? pair[0] : undefined);
  }
}

function addLine(four: FourNames, { kind, line, holder }: Visit): void {
  const [, name, hex] = line.tokens;
  if (!name || name.kind === 'punct') return;
  if (kind === 'package') {
    packageIn(four, name.value);
    return;
  }
  const own = holder?.kind === 'package' ? holder.line.tokens[1]?.value : undefined;
  const pkg = own === undefined ? undefined : packageIn(four, own);
  if (pkg && kind === 'color') addColor(pkg.colors, name.value, hex?.value);
  else if (pkg && kind === 'palette') addColor(pkg.palette, name.value, hex?.value);
  else {
    const of = ownOf(KIND_OF, kind);
    if (of) addName(pkg ?? four, of, name.value);
  }
}

/** The names that a diagram sees: the shared ones of its file, its own ones and those that its lines write. */
export function fourNamesOf(data: readonly JsonObject[], lines: readonly Visit[]): FourNames {
  const four: FourNames = { ...noNames(), packages: [] };
  for (const own of data) addData(four, own);
  for (const visit of lines) addLine(four, visit);
  return four;
}

/** The names of a kind, those of the file before those of its packages. */
export const namesOf = (four: FourNames, kind: FourNameKind): string[] => [...new Set([...four[kind], ...four.packages.flatMap((pkg) => pkg[kind])])];

/** All the ways to write them: alone, or after the short name of their package. */
export const refsOf = (four: FourNames, kind: FourNameKind): string[] => [...new Set([...four[kind], ...four.packages.flatMap((pkg) => pkg[kind].flatMap((name) => [name, `${pkg.short}.${name}`]))])];

/** An icon of a package without the name of its package is written like one of the file. */
export const iconRefs = ({ packages }: FourNames): string[] => [...new Set(packages.flatMap(({ short, icons }) => icons.flatMap((name) => [`${short}.${name}`, `${OWN_PREFIX}${name}`])))];

/** The colours of the packages, alone and after the short name of their package. */
export const packageColors = ({ packages }: FourNames): FourColor[] =>
  packages.flatMap(({ short, colors, palette }) => [...palette, ...colors].flatMap((color) => [{ ...color, name: `${short}.${color.name}` }, color]));
