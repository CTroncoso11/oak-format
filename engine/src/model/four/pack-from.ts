import { lookTexts } from '../../i18n/look.js';
import type { StyleRule } from '../../specs/look.js';
import { OWN_PREFIX } from '../icons/own.js';
import { NO_DEFINITIONS, definitionsIn, joinDefinitions } from '../look/definitions.js';
import { inlinePages } from '../look/elements.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { put } from '../path.js';
import { PACKAGES_BYTES_MAX } from './limits.js';
import { needsOf } from './needs.js';
import type { ReadPack } from './pack-file.js';
import type { PackageMeta, PackagePicks } from './pack.js';
import { packageHash } from './pack-hash.js';
import { changeRefs, withValues, type ChangeRef } from './refs.js';
import { jsonBytes, packageProblems } from './rules.js';
import { shelvesOf, type OpenStyle, type Shelf } from './shelves.js';
import { PACKAGE_CONTENT_KEYS, type PackageContent, type PackageCopy } from './types.js';

type Change = <T extends Json>(value: T) => T;
/** Takes what a name says, with all that it needs, and gives the name that it has in the package. */
type Take = (ref: string) => string | undefined;

/** Those of one kind that go in the package. What another one of the same name hides gets a name of its own. */
function takerOf<T extends Json>(shelf: Shelf<T>, changed: Change): { list: Record<string, T>; take: Take } {
  const list: Record<string, T> = {};
  const take: Take = (ref) => {
    const name = shelf.nameOf(ref);
    const value = name === undefined ? undefined : shelf.find(name)?.value;
    if (name === undefined || value === undefined) return undefined;
    if (!Object.hasOwn(list, name)) {
      // It is there before what it needs is looked at: two can ask for each other.
      put(list, name, value);
      put(list, name, changed(value));
    }
    return name;
  };
  return { list, take };
}

/** What a file and its pages define; the file wins. */
const definitionsWithin = (file: JsonObject): ReturnType<typeof definitionsIn> =>
  joinDefinitions(inlinePages(file).reduce((all, { diagram }) => joinDefinitions(definitionsIn(diagram), all), NO_DEFINITIONS), definitionsIn(file));

/** A package with the picks and, over all the levels, what they need to look the same: also what the packages of the file give them. */
export function packageFrom(file: JsonObject, picks: PackagePicks, { name, version, title, author, license }: PackageMeta): ReadPack {
  const shelves = shelvesOf(definitionsWithin(file));
  const { styles } = shelves;
  const changed: Change = (value) => (isObject(value) ? changeRefs(value, change) : value);

  const palette = takerOf(shelves.palette, changed);
  const colors = takerOf(shelves.colors, changed);
  const motions = takerOf(shelves.motions, changed);
  const packets = takerOf(shelves.packets, changed);
  const icons = takerOf(shelves.icons, changed);
  const values = takerOf(shelves.values, changed);
  const templates = takerOf(shelves.templates, changed);
  const transitions = takerOf(shelves.transitions, changed);
  const effects = takerOf(shelves.effects, changed);
  const rules = new Map<OpenStyle, StyleRule>();
  const takeStyle = (style: OpenStyle | undefined): string | undefined => {
    if (style && !rules.has(style)) {
      rules.set(style, style.rule);
      rules.set(style, changed(style.rule));
    }
    return style && styles.selectorOf(style);
  };
  /** Only one package can give a colour to each name of the palette: the one that wins. The colour of another one goes alone. */
  const takePalette: Take = (ref) => {
    const winner = shelves.palette.find(ref.slice(ref.indexOf('.') + 1));
    const found = shelves.palette.find(ref);
    return found === undefined || found.value === winner?.value ? palette.take(ref) : found.value[0];
  };
  const take: Record<keyof PackageContent, Take> = {
    palette: takePalette,
    colors: colors.take,
    styles: (ref) => takeStyle(styles.find(ref) ?? styles.all.filter(({ selector }) => selector === ref).at(-1)),
    motions: motions.take,
    packets: packets.take,
    icons: icons.take,
    values: values.take,
    templates: templates.take,
    transitions: transitions.take,
    effects: effects.take,
  };

  const change: ChangeRef = (ref) => {
    if (ref.kind === 'text') {
      return withValues(ref.value, (value) => {
        const given = take.values(value);
        return given === undefined ? undefined : `{{${given}}}`;
      });
    }
    const [need] = needsOf(ref, shelves);
    const given = need && take[need.list](need.name);
    if (given === undefined) return ref.value;
    return ref.kind === 'icons' ? `${OWN_PREFIX}${given}` : ref.kind === 'styles' ? given.slice(1) : given;
  };

  for (const kind of PACKAGE_CONTENT_KEYS) for (const picked of picks[kind] ?? []) take[kind](picked);

  const inPlace = styles.all.flatMap((style) => {
    const rule = rules.get(style);
    return rule ? [[styles.selectorOf(style), rule] as const] : [];
  });
  const lists: PackageContent = {
    palette: palette.list,
    colors: colors.list,
    styles: Object.fromEntries(inPlace.map(([selector, rule], i) => [selector, { ...rule, order: i + 1 }])),
    motions: motions.list,
    packets: packets.list,
    icons: icons.list,
    values: values.list,
    templates: templates.list,
    transitions: transitions.list,
    effects: effects.list,
  };
  for (const key of PACKAGE_CONTENT_KEYS) if (Object.keys(lists[key] ?? {}).length === 0) delete lists[key];
  const copy: PackageCopy = { ...lists, version, order: 1, ...(title === undefined ? {} : { title }), ...(author === undefined ? {} : { author }), ...(license === undefined ? {} : { license }), hash: packageHash(lists) };
  const [problem] = packageProblems(name, copy);
  if (problem) throw new Error(problem.message);
  if (jsonBytes(copy) > PACKAGES_BYTES_MAX) throw new Error(lookTexts().packageTooBig(PACKAGES_BYTES_MAX / 1024));
  return { name, copy };
}
