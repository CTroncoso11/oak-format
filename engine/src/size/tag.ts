import { word } from '../words.js';
import type { Status } from '../specs/style.js';
import { measure } from '../text.js';

export const STATUS_LABEL: Record<Status, string> = {
  exist: 'Implementado',
  prop: 'Propuesta',
  risk: 'Riesgo',
  open: 'Abierto',
};

export const TAG_HEIGHT = 13;

export function tagWidth(status: Status): number {
  return measure(word(STATUS_LABEL[status]), { size: 7.5, weight: 700, letterSpacing: 0.08, upper: true }) + 10;
}

/** The states a node says with a tag; the others change its look. */
export const showTag = (s: Status | undefined): s is 'exist' | 'open' => s === 'exist' || s === 'open';