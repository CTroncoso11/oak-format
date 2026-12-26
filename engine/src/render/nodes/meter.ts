import { boxContentWords } from '../../i18n/box-content.js';
import { METER, type BoxContent } from '../../size/arch-content.js';
import { measure } from '../../text.js';
import { decimalsOf, ellipsize, formatNumber, niceDomain, withUnit } from '../chart-common.js';
import { r, type Point } from '../geometry.js';
import { contentText } from './content-text.js';

/* The meter of a box: how much one metric has, on which scale, and whether that is good. All is counted from its corner. */

export type MeterLook = Pick<BoxContent, 'meter' | 'meterAs' | 'value' | 'warn' | 'crit' | 'max' | 'unit'>;
export type MeterState = 'ok' | 'warn' | 'crit';

const USUAL_MAX = 100;
const WRITTEN_DECIMALS = 3;
/** What the scale has over its last limit. */
const OVER_LIMIT = 1.15;
const TONE: Readonly<Record<MeterState, readonly [strong: string, soft: string]>> = {
  ok: ['var(--ok)', 'var(--ok-soft)'],
  warn: ['var(--prop)', 'var(--prop-soft)'],
  crit: ['var(--risk)', 'var(--risk-soft)'],
};
const NO_STATE = ['var(--blue)', 'var(--line)'] as const;

/** Low values are the bad ones when `crit` is under `warn`. Without limits nothing is good or bad. */
export function meterState({ warn, crit }: MeterLook, value: number | undefined): MeterState | undefined {
  if (value === undefined || (warn === undefined && crit === undefined)) return undefined;
  const isLowBad = warn !== undefined && crit !== undefined && crit < warn;
  const isPast = (limit: number | undefined): boolean => limit !== undefined && (isLowBad ? value <= limit : value >= limit);
  return isPast(crit) ? 'crit' : isPast(warn) ? 'warn' : 'ok';
}

/** The end of the scale, the same during a whole scene. */
export function meterMax({ max, warn = 0, crit = 0, value = 0, unit }: MeterLook): number {
  if (max !== undefined) return max;
  const top = Math.max(warn, crit, value) * OVER_LIMIT;
  if (unit === '%' && Math.max(warn, crit, value) <= USUAL_MAX) return USUAL_MAX;
  return warn <= 0 && crit <= 0 ? niceDomain(0, Math.max(top, USUAL_MAX), {}).max : niceDomain(0, top, {}).max;
}

/** A number with more decimals than a person would write has only those that the size of the scale needs. */
function numberText(look: MeterLook, value: number, decimals?: number): string {
  const most = meterMax(look);
  const passing = most >= 50 ? 0 : most >= 5 ? 1 : 2;
  const own = decimalsOf(value);
  return withUnit(formatNumber(value, decimals ?? (own <= WRITTEN_DECIMALS ? own : passing)), look.unit);
}

const shareOf = (look: MeterLook, value: number): number => Math.min(1, Math.max(0, value / meterMax(look)));
const limitsOf = ({ warn, crit }: MeterLook): { at: number; tone: string }[] => [
  ...(warn === undefined ? [] : [{ at: warn, tone: TONE.warn[0] }]),
  ...(crit === undefined ? [] : [{ at: crit, tone: TONE.crit[0] }]),
];

interface Seen {
  number: string;
  state: string | undefined;
  strong: string;
  soft: string;
}

function seenOf(look: MeterLook, value: number | undefined, decimals: number | undefined): Seen {
  const state = meterState(look, value);
  const [strong, soft] = state ? TONE[state] : NO_STATE;
  return { number: value === undefined ? '—' : numberText(look, value, decimals), state: state && boxContentWords().state[state], strong, soft };
}

const NAME = { size: 9 } as const;
const STATE = { size: 10, weight: 600 } as const;
/** Real letters are a little wider than `measure` says. */
const LONGER = 1.06;

function fittedNumber(x: number, y: number, words: string, room: number, size: number, anchor: 'start' | 'end' = 'start'): string {
  const long = measure(words, { size, weight: 700 }) * LONGER;
  return contentText(x, y, words, { size: long > room ? Math.max(8, Math.floor((size * room * 10) / long) / 10) : size, weight: 700, anchor });
}

/** The number, the name of the metric and the state, in one line. */
function headLine({ meter = '' }: MeterLook, { number, state, strong }: Seen, width: number): string {
  const word = state ? measure(state, STATE) * LONGER + 11 : 0;
  const size = 14;
  const room = width - word - 6;
  const taken = Math.min(room, measure(number, { size, weight: 700 }) * LONGER) + 6;
  const name = room - taken > 20 ? contentText(taken, 12, ellipsize(meter, room - taken, NAME), { size: NAME.size, fill: 'var(--muted)' }) : '';
  return (
    fittedNumber(0, 12, number, room, size) +
    name +
    (state ? `<circle cx="${r(width - word + 6)}" cy="8.5" r="3" style="fill:${strong}"/>${contentText(width, 12, state, { ...STATE, anchor: 'end' })}` : '')
  );
}

function drawBar(look: MeterLook, value: number | undefined, width: number, decimals?: number): string {
  const seen = seenOf(look, value, decimals);
  const long = value === undefined ? 0 : shareOf(look, value) * width;
  const [top, high] = [21, 8];
  const marks = limitsOf(look).map(({ at, tone }) => {
    const x = shareOf(look, at) * width;
    return `<path d="M${r(x)} ${top - 2}v${high + 4}" style="fill:none;stroke:${tone};stroke-width:1.5"/>`;
  });
  const end = numberText(look, meterMax(look));
  return (
    headLine(look, seen, width) +
    `<rect x="0" y="${top}" width="${r(width)}" height="${high}" rx="4" style="fill:var(--line)"/>` +
    (long > 0 ? `<rect x="0" y="${top}" width="${r(Math.max(high, long))}" height="${high}" rx="4" style="fill:${seen.strong}"/>` : '') +
    marks.join('') +
    contentText(0, 40, '0', { size: 8, fill: 'var(--muted)' }) +
    contentText(width, 40, end, { size: 8, fill: 'var(--muted)', anchor: 'end' })
  );
}

function drawDial(look: MeterLook, value: number | undefined, width: number, decimals?: number): string {
  const seen = seenOf(look, value, decimals);
  const radius = Math.min(44, (width - 62) / 2);
  const thick = 9;
  const middle = radius - thick / 2;
  const c: Point = { x: radius, y: 50 };
  const at = (share: number, from: number): Point => ({ x: c.x - from * Math.cos(Math.PI * share), y: c.y - from * Math.sin(Math.PI * share) });
  const arc = (from: number, to: number, tone: string): string => {
    const [a, b] = [at(from, middle), at(to, middle)];
    return `<path d="M${r(a.x)} ${r(a.y)}A${r(middle)} ${r(middle)} 0 0 1 ${r(b.x)} ${r(b.y)}" style="fill:none;stroke:${tone};stroke-width:${thick}"/>`;
  };
  const line = (share: number, inner: number, outer: number, look: string): string => {
    const [a, b] = [at(share, inner), at(share, outer)];
    return `<path d="M${r(a.x)} ${r(a.y)}L${r(b.x)} ${r(b.y)}" style="fill:none;${look}"/>`;
  };
  const share = value === undefined ? 0 : shareOf(look, value);
  const room = width - radius * 2 - 8;
  const y = seen.state ? 22 : 32;
  return (
    arc(0, 1, 'var(--line)') +
    (share > 0 ? arc(0, share, seen.strong) : '') +
    limitsOf(look).map(({ at: limit, tone }) => line(shareOf(look, limit), radius - thick - 2, radius + 2, `stroke:${tone};stroke-width:1.5`)).join('') +
    (value === undefined ? '' : line(share, 0, radius - thick - 5, 'stroke:var(--ink);stroke-width:2;stroke-linecap:round')) +
    `<circle cx="${r(c.x)}" cy="${c.y}" r="3.5" style="fill:var(--ink)"/>` +
    fittedNumber(width, y, seen.number, room, 15, 'end') +
    (seen.state ? contentText(width, y + 14, ellipsize(seen.state, room, STATE), { ...STATE, anchor: 'end' }) : '') +
    contentText(width, y + (seen.state ? 27 : 14), ellipsize(look.meter ?? '', room, NAME), { size: NAME.size, fill: 'var(--muted)', anchor: 'end' })
  );
}

/** How many of the last values a line shows. */
export const LINE_POINTS = 26;

function drawLine(look: MeterLook, values: readonly number[], width: number, decimals?: number): string {
  const value = values.at(-1);
  const seen = seenOf(look, value, decimals);
  const [top, bottom] = [22, METER.line.height - 2];
  const [left, right] = [0, width - 4];
  const y = (v: number): number => bottom - shareOf(look, v) * (bottom - top);
  const last = values.slice(-LINE_POINTS);
  const step = (right - left) / (LINE_POINTS - 1);
  const points = last.map((v, i) => `${r(right - (last.length - 1 - i) * step)} ${r(y(v))}`);
  const first = right - (last.length - 1) * step;
  return (
    headLine(look, seen, width) +
    `<path d="M0 ${bottom}H${r(width)}" style="fill:none;stroke:var(--line);stroke-width:1.5"/>` +
    limitsOf(look).map(({ at, tone }) => `<path d="M0 ${r(y(at))}H${r(width)}" style="fill:none;stroke:${tone};stroke-width:1;stroke-dasharray:3 3"/>`).join('') +
    (points.length > 1
      ? `<path d="M${r(first)} ${bottom}L${points.join('L')}V${bottom}Z" style="fill:${seen.strong};opacity:.14"/><path d="M${points.join('L')}" style="fill:none;stroke:${seen.strong};stroke-width:1.75;stroke-linejoin:round"/>`
      : '') +
    (value === undefined ? '' : `<circle cx="${r(right)}" cy="${r(y(value))}" r="3" style="fill:${seen.strong}"/>`)
  );
}

function drawNumber(look: MeterLook, value: number | undefined, width: number, decimals?: number): string {
  const { number, state, strong } = seenOf(look, value, decimals);
  const word = state ? measure(state, STATE) * LONGER + 16 : 0;
  return (
    fittedNumber(0, 22, number, width, 24) +
    (state ? `<circle cx="3" cy="35.5" r="3" style="fill:${strong}"/>${contentText(10, 39, state, STATE)}` : '') +
    contentText(word, 39, ellipsize(look.meter ?? '', Math.max(0, width - word), NAME), { size: NAME.size, fill: 'var(--muted)' })
  );
}

/** The decimals of a value on its way between those of `written`; undefined for one of them, which keeps its own. */
export function passingDecimals(written: readonly number[], value: number | undefined): number | undefined {
  if (value === undefined || written.length === 0 || written.some((one) => Math.abs(one - value) < 1e-9)) return undefined;
  return Math.max(0, ...written.map(decimalsOf).filter((decimals) => decimals <= WRITTEN_DECIMALS));
}

export interface MeterMoment {
  /** The values before this one, for the line. */
  history?: readonly number[];
  decimals?: number | undefined;
}

export function drawMeter(look: MeterLook, width: number, value: number | undefined, { history = [], decimals }: MeterMoment = {}): string {
  switch (look.meterAs ?? 'bar') {
    case 'dial':
      return drawDial(look, value, width, decimals);
    case 'line':
      return drawLine(look, value === undefined ? history : [...history, value], width, decimals);
    case 'number':
      return drawNumber(look, value, width, decimals);
    case 'bar':
      return drawBar(look, value, width, decimals);
  }
}
