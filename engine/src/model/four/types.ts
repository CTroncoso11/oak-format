import type { JsonObject } from '../model.js';
import type { Action, MotionFrame, MotionDefinition, PacketDefinition } from '../scene/data.js';
import type { StyleRule } from '../../specs/look.js';

/* What came with `format 4`: values, templates, transitions, effects and packages. In the document they stay as the person wrote them; `expandFour` solves them before anything is drawn. */

/** A box without its id and its place: any other field of it. */
export type Template = JsonObject;

/** The points of an entrance; backwards, it is the exit. What a point does not say at 100% is the look of the piece itself. */
export type TransitionDefinition = { durationMs: number; frames: MotionFrame[] };

/** The word that stands for the piece in the actions of an effect. */
export const EFFECT_TARGET = 'target';
/** An effect cannot run another one. */
export type EffectDefinition = { actions: Action[] };

/** `teal: ['#0b4f59', '#7fd1de']`: the colour of a name of the palette, for light and for dark. */
export type PackagePalette = Record<string, [light: string, dark: string]>;

/** What a package can hold. The same shapes as in a file. */
export type PackageContent = {
  palette?: PackagePalette;
  colors?: Record<string, string>;
  styles?: Record<string, StyleRule>;
  motions?: Record<string, MotionDefinition>;
  packets?: Record<string, PacketDefinition>;
  icons?: Record<string, string>;
  values?: Record<string, string>;
  templates?: Record<string, Template>;
  transitions?: Record<string, TransitionDefinition>;
  effects?: Record<string, EffectDefinition>;
};

/** The copy of a package that a file carries, whole. In shared data it is one single value: it changes whole or not at all. */
export type PackageCopy = PackageContent & {
  version: number;
  /** The place of the package in the file: a later one wins over the ones before. */
  order: number;
  title?: string;
  author?: string;
  /** One of `PACKAGE_LICENSES`. */
  license?: string;
  /** The fingerprint of the content when it was made (`packageHash`); another one says that somebody changed the copy by hand. */
  hash?: string;
};

/** The keys that `format 4` adds to the root of a file, or of a page. */
export interface FourDefinitions {
  values?: Record<string, string>;
  templates?: Record<string, Template>;
  transitions?: Record<string, TransitionDefinition>;
  effects?: Record<string, EffectDefinition>;
  /** By `owner/name`. */
  packages?: Record<string, PackageCopy>;
}
export const FOUR_KEYS = ['values', 'templates', 'transitions', 'effects', 'packages'] as const satisfies readonly (keyof FourDefinitions)[];
/** Where a state diagram that was opened has its transitions: its `transitions` are the connections of its states. */
export const STATE_TRANSITIONS = 'entrances';
export const PACKAGE_CONTENT_KEYS = ['palette', 'colors', 'styles', 'motions', 'packets', 'icons', 'values', 'templates', 'transitions', 'effects'] as const satisfies readonly (keyof PackageContent)[];

/** Who gives a value that is not written on the piece itself. */
export type FourOrigin = { from: 'template'; name: string } | { from: 'package'; package: string; selector: string };

export type FourPath = (string | number)[];
/** Something that does not stop the drawing: a name that does not exist, a copy without lines, a copy changed by hand. */
export interface FourNotice {
  path: FourPath;
  message: string;
  /** The names of the file are right: it is told, and it does not stop anything. */
  isHint?: true;
}
