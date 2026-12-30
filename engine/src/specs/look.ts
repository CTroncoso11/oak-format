import { z } from 'zod';
import { lookTexts } from '../i18n/look.js';
import { sceneTexts } from '../i18n/scene.js';
import { ICONS_MAX } from '../model/limits.js';
import { FORMAT_DATA, FORMAT_MAX, FORMAT_STYLES, LOOK_LIMIT, colorProblems, formatProblem, isStyleSelector, styleChainProblems, styleProblems, type LookProblem } from '../model/look/rules.js';
import { unknownProperty } from '../model/look/table.js';
import type { Body, Dataset } from '../model/data/types.js';
import type { MotionDefinition, PacketDefinition } from '../model/scene/data.js';
import type { EffectDefinition, PackageCopy, PackagePalette, Template, TransitionDefinition } from '../model/four/types.js';
import { iconProblems, motionProblems, packetProblems } from '../model/scene/rules.js';
import { LOOK_NAME } from './color.js';

/* What a file says about its look: its format, its colours, its styles, its animations, its packets and its icons, as the person wrote them. */

export { FORMAT_DATA, FORMAT_MAX, FORMAT_STYLES, LOOK_LIMIT, LOOK_NAME, isStyleSelector };

export const FormatSchema = z.custom<number>().superRefine((format, ctx) => {
  const message = formatProblem(format);
  if (message !== undefined) ctx.addIssue({ code: 'custom', message });
});

export type StyleSelector = 'node' | 'edge' | 'shape' | 'zone' | 'page' | `.${string}`;
/** `order` is the place of the style in the file: a later one wins. */
export interface StyleRule {
  order: number;
  [property: string]: string | number | boolean | number[] | string[];
}
/** All but the first two are there only when there is one: most files have none. */
export interface Definitions {
  colors: Record<string, string>;
  styles: Record<string, StyleRule>;
  motions?: Record<string, MotionDefinition>;
  packets?: Record<string, PacketDefinition>;
  /** The text of the .svg of each icon, as it was dropped: it is cleaned when it is drawn. */
  icons?: Record<string, string>;
  datasets?: Record<string, Dataset>;
  bodies?: Record<string, Body>;
  values?: Record<string, string>;
  templates?: Record<string, Template>;
  transitions?: Record<string, TransitionDefinition>;
  effects?: Record<string, EffectDefinition>;
  /** By `owner/name`. */
  packages?: Record<string, PackageCopy>;
  /** The colours of the palette of the packages, by their name. */
  palette?: PackagePalette;
  /** The format of the file, only from `FORMAT_DATA` on. */
  format?: number;
}
/** The definitions that a drawing needs beside its spec. */
export type SceneDefinitions = Pick<Definitions, 'motions' | 'packets' | 'icons'>;

/** A record drops `__proto__` without a word, so it is refused before. */
const ownKeys = (message: (key: string) => string) =>
  z.unknown().superRefine((value, ctx) => {
    if (typeof value === 'object' && value !== null && Object.hasOwn(value, '__proto__')) ctx.addIssue({ code: 'custom', path: ['__proto__'], message: message('__proto__') });
  });

const definitions =
  <T>(problemsOf: (name: string, value: T) => LookProblem[], tooMany: (max: number) => string, max = LOOK_LIMIT) =>
  (found: Record<string, T>, ctx: z.RefinementCtx): void => {
    for (const [name, value] of Object.entries(found)) for (const { path, message } of problemsOf(name, value)) ctx.addIssue({ code: 'custom', path: [name, ...path], message });
    const extra = Object.keys(found)[max];
    if (extra !== undefined) ctx.addIssue({ code: 'custom', path: [extra], message: tooMany(max) });
  };

/** A record of definitions by their name. */
export const named = <T>(problemsOf: (name: string, value: unknown) => LookProblem[], tooMany: (max: number) => string, max?: number): z.ZodType<Record<string, T>> =>
  ownKeys((name) => lookTexts().badName(name)).pipe(z.record(z.string(), z.custom<T>()).superRefine(definitions(problemsOf, tooMany, max)));

/** As `named`, for the definitions that can have any name, also `__proto__`, which a record drops. */
export const namedFreely = <T>(problemsOf: (name: string, value: unknown) => LookProblem[], tooMany: (max: number) => string, max: number): z.ZodType<Record<string, T>> =>
  z.custom<Record<string, T>>((value) => typeof value === 'object' && value !== null && !Array.isArray(value)).superRefine(definitions(problemsOf, tooMany, max));

export const ColorsSchema = named<string>(colorProblems, (max) => lookTexts().tooManyColors(max));
export const MotionsSchema = named<MotionDefinition>(motionProblems, (max) => sceneTexts().tooManyMotions(max));
export const PacketsSchema = named<PacketDefinition>(packetProblems, (max) => sceneTexts().tooManyPackets(max));
export const IconsSchema = named<string>(iconProblems, (max) => sceneTexts().tooManyIcons(max), ICONS_MAX);

const StyleRuleSchema = ownKeys(unknownProperty)
  .pipe(z.looseObject({}))
  .pipe(z.custom<StyleRule>());

export const StylesSchema: z.ZodType<Record<string, StyleRule>> = ownKeys((selector) => lookTexts().badSelector(selector)).pipe(
  z.record(z.string(), StyleRuleSchema).superRefine((found, ctx) => {
    definitions<StyleRule>(styleProblems, (max) => lookTexts().tooManyStyles(max))(found, ctx);
    for (const { path, message } of styleChainProblems(found)) ctx.addIssue({ code: 'custom', path, message });
  }),
);
