import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import type { Definitions } from '../../specs/look.js';
import { iconBytes } from '../icons/own.js';
import { ICONS_BYTES_MAX, ICONS_MAX } from '../limits.js';
import { LOOK_LIMIT } from './rules.js';

/** A limit of the definitions of a whole file, with its pages: how many of a kind, or how much they weigh together. */
export interface DefinitionLimit {
  kind: keyof Definitions;
  max: number;
  message: () => string;
  sizeOf: (value: unknown) => number;
}

const one = (): number => 1;

export const DEFINITION_LIMITS: readonly DefinitionLimit[] = [
  { kind: 'colors', max: LOOK_LIMIT, message: () => lookTexts().tooManyColors(LOOK_LIMIT), sizeOf: one },
  { kind: 'styles', max: LOOK_LIMIT, message: () => lookTexts().tooManyStyles(LOOK_LIMIT), sizeOf: one },
  { kind: 'motions', max: LOOK_LIMIT, message: () => sceneTexts().tooManyMotions(LOOK_LIMIT), sizeOf: one },
  { kind: 'packets', max: LOOK_LIMIT, message: () => sceneTexts().tooManyPackets(LOOK_LIMIT), sizeOf: one },
  { kind: 'icons', max: ICONS_MAX, message: () => sceneTexts().tooManyIcons(ICONS_MAX), sizeOf: one },
  { kind: 'icons', max: ICONS_BYTES_MAX, message: () => sceneTexts().iconsTooBig(ICONS_BYTES_MAX / 1024), sizeOf: (svg) => (typeof svg === 'string' ? iconBytes(svg) : 0) },
];
