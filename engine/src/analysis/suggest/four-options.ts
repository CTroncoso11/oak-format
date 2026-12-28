import { SHAPE_COLORS } from '../../dsl/vocab.js';
import { suggestTexts } from '../../i18n/suggest.js';
import { packagesInOrder, splitRef } from '../../model/four/shelves.js';
import { FORMAT_FOUR } from '../../model/look/rules.js';
import { isObject } from '../../model/model.js';
import { PALETTE, isHexColor, type PaletteName } from '../../specs/color.js';
import { iconRefs, namesOf, packageColors, refsOf } from '../four.js';
import type { Ctx } from './ctx.js';
import { fresh, type Facts } from './facts.js';
import { glyph, type Option } from './option.js';
import type { Spot } from './spot.js';

/* What format 4 gives to choose from: the names of the file and those of its packages. */

/** Names that a list has already are not there twice. */
const optionsOf = (names: readonly string[], help: string, picture: Option['picture'], base: readonly Option[] = []): Option[] => [
  ...base,
  ...names.filter((name) => !base.some(({ label }) => label === name)).map((label) => ({ label, help, picture })),
];

const valueOptions = ({ four }: Facts): Option[] => optionsOf(namesOf(four, 'values'), suggestTexts().lines.value, glyph('key'));
export const templateOptions = ({ four }: Facts): Option[] => optionsOf(refsOf(four, 'templates'), suggestTexts().lines.template, glyph('key'));
export const transitionOptions = ({ four }: Facts): Option[] => optionsOf(refsOf(four, 'transitions'), suggestTexts().lines.transition, glyph('motion'));
export const effectOptions = ({ four }: Facts): Option[] => optionsOf(refsOf(four, 'effects'), suggestTexts().lines.effect, glyph('action'));
/** The file says more of its own ones, which are in `base`. */
export const styleRefOptions = ({ four }: Facts, base: readonly Option[]): Option[] => optionsOf(refsOf(four, 'styles'), suggestTexts().lines.style, glyph('style'), base);
export const motionRefOptions = ({ four }: Facts, base: readonly Option[]): Option[] => optionsOf(refsOf(four, 'motions'), suggestTexts().lines.motion, glyph('motion'), base);
export const packetRefOptions = ({ four }: Facts, base: readonly Option[]): Option[] => optionsOf(refsOf(four, 'packets'), suggestTexts().lines.packet, glyph('packet'), base);

export const packageColorOptions = ({ four }: Facts): Option[] =>
  packageColors(four).map(({ name, hex = PALETTE.teal }) => ({ label: name, help: hex, picture: { kind: 'color', value: isHexColor(hex) ? hex : PALETTE.teal } }));

export const packageIconOptions = ({ four }: Facts): Option[] => optionsOf(iconRefs(four), suggestTexts().ownIcon, glyph('node'));

const SAMPLE_OF = { values: 'value', templates: 'template', transitions: 'transition', effects: 'effect' } as const;
/** A name that the file does not have yet. */
export function newFour({ four }: Facts, kind: keyof typeof SAMPLE_OF): string {
  const sample = suggestTexts().samples[SAMPLE_OF[kind]];
  return fresh(typeof sample === 'string' ? sample : sample[0], four[kind]);
}

export const newPackage = ({ four }: Facts): string => fresh(suggestTexts().samples.package.join('/'), four.packages.map(({ name }) => name));

/** The name of the package that has the line of the caret. */
export const packageAt = ({ holder }: Spot): string | undefined => (holder?.kind === 'package' ? holder.line.tokens[1]?.value : undefined);

const BASED = { styles: 'class', templates: 'as' } as const;

/** Whether a style or a template already stands on the one that `own` names, so that to ask for it there would be a circle. */
export function standsOn({ defs }: Facts, kind: keyof typeof BASED, ref: string, own: { name: string | undefined; pack: string | undefined }): boolean {
  const packs = packagesInOrder(defs.packages).reverse();
  const nameIn = (name: string): string => (kind === 'styles' ? `.${name}` : name);
  const itemIn = (pack: string | undefined, name: string): unknown => {
    const list: unknown = (pack === undefined ? defs : defs.packages?.[pack])?.[kind];
    return isObject(list) && Object.hasOwn(list, nameIn(name)) ? list[nameIn(name)] : undefined;
  };
  const isOwn = (pack: string | undefined, name: string): boolean => pack === own.pack && nameIn(name) === own.name;
  const seen = new Set<string>();
  const reaches = (at: string): boolean => {
    if (seen.has(at)) return false;
    seen.add(at);
    const [short, name = at] = splitRef(at) ?? [];
    const places = [...(short === undefined ? [undefined] : []), ...packs.filter((pack) => short === undefined || pack.short === short).map(({ key }) => key)];
    const place = places.findIndex((pack) => isOwn(pack, name) || itemIn(pack, name) !== undefined);
    if (place < 0) return false;
    if (isOwn(places[place], name)) return true;
    const item = itemIn(places[place], name);
    return isObject(item) && [item[BASED[kind]]].flat().some((base) => typeof base === 'string' && reaches(base));
  };
  return reaches(ref);
}

/** The colours of Oak that the package of the caret does not change yet. */
export function freePalette({ facts, spot }: Ctx): PaletteName[] {
  const own = facts.four.packages.find(({ name }) => name === packageAt(spot));
  return SHAPE_COLORS.filter((name) => !own?.palette.some((color) => color.name === name));
}

/** `API {{ver`: the values of the file, for the one that is being written in a text. */
export function valueInText({ facts, spot: { raw, col, kind } }: Ctx): { from: number; to: number; prefix: string; options: Option[] } | undefined {
  const [, prefix] = /\{\{([\w-]*)$/.exec(raw.slice(0, col)) ?? [];
  // The text of a value cannot have others.
  if (prefix === undefined || kind === 'value' || facts.format < FORMAT_FOUR) return undefined;
  const [rest = ''] = /^[\w-]*/.exec(raw.slice(col)) ?? [];
  const to = col + rest.length;
  const isClosed = raw.startsWith('}}', to);
  return { from: col - prefix.length, to, prefix, options: valueOptions(facts).map((option) => (isClosed ? option : { ...option, insert: `${option.label}}}` })) };
}
