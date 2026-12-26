import { sceneTexts } from '../../i18n/scene.js';
import { words } from '../look/table.js';
import { amount, isText, text, whole, type Checks } from '../scene/checks.js';
import { positive } from './query-rules.js';
import { DATA_LIMITS, METER_KINDS } from './types.js';

/* The fields of a box that shows a live table or a meter. */

const columns = (v: unknown): string | undefined => (Array.isArray(v) && v.length > 0 && v.length <= DATA_LIMITS.columns && v.every(isText) ? undefined : sceneTexts().data.show);

export const TABLE_CHECKS = { table: text('table'), show: columns, rows: whole('rows', 1, DATA_LIMITS.tableRows) } as const satisfies Checks;
export const METER_CHECKS = {
  meter: text('meter'),
  meterAs: words('meterAs', METER_KINDS),
  value: amount('value'),
  warn: amount('warn'),
  crit: amount('crit'),
  max: positive('max'),
  unit: text('unit'),
} as const satisfies Checks;

export const VIEW_KEYS: readonly string[] = [...Object.keys(TABLE_CHECKS), ...Object.keys(METER_CHECKS)];
