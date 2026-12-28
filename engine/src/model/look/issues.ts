import { lookTexts } from '../../i18n/look.js';
import { LOOK_NAME, PALETTE, isHexColor, isPaletteName, isSeeThrough } from '../../specs/color.js';
import type { Definitions } from '../../specs/look.js';
import { suggest } from '../../suggest.js';
import type { Json, JsonObject } from '../model.js';
import { PAINT_KEYS, paintOf } from './resolve.js';
import { takesAlpha } from './table.js';

export interface LookIssue {
  path: (string | number)[];
  message: string;
  /** The file is right as it is: it is told, and it does not stop anything. */
  isHint?: true;
}

export const issueAt = (path: LookIssue['path'], message: string | undefined): LookIssue[] => (message === undefined ? [] : [{ path, message }]);

/** What is wrong with a colour written in `key`, or undefined. */
export function paintIssue(key: string, value: Json, colors: Definitions['colors']): string | undefined {
  if (typeof value !== 'string' || isHexColor(value)) return undefined;
  if (!LOOK_NAME.test(value)) return lookTexts().paint;
  if (paintOf(key, value, colors) === undefined) return lookTexts().missingColor(value, suggest(value, [...Object.keys(colors), ...Object.keys(PALETTE)]));
  return !takesAlpha(key) && !isPaletteName(value) && isSeeThrough(colors[value]) ? lookTexts().solidName(value) : undefined;
}

/** The colours of `look` that do not exist or do not fit, each in its field. */
export const paintIssues = (at: LookIssue['path'], look: Readonly<Partial<JsonObject>>, colors: Definitions['colors']): LookIssue[] =>
  PAINT_KEYS.flatMap((key) => {
    const value = look[key];
    return value === undefined ? [] : issueAt([...at, key], paintIssue(key, value, colors));
  });
