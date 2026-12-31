import { menuTexts } from '../../i18n/menu.js';
import type { Ctx } from '../suggest/ctx.js';
import type { InBrackets } from '../suggest/bracket.js';
import { FIRST } from '../suggest/keys.js';
import { ownOf } from '../suggest/own.js';
import type { MenuItem, Suggestion } from '../types.js';
import { boxEntry, ownBoxes } from './boxes.js';
import { group, type Entry, type Group } from './entry.js';
import { tailOf, type Row } from './rows.js';

const THEMES: Readonly<Record<'paint' | 'form' | 'motion' | 'data', readonly string[]>> = {
  paint: ['fill', 'fillTo', 'fillAngle', 'stroke', 'textColor', 'color', 'weight', 'line', 'dash', 'dashed', 'thick', 'opacity', 'shadow', 'shadowColor', 'shadowX', 'shadowY', 'shadowBlur', 'shadowOpacity', 'class', 'iconColor'],
  form: ['radius', 'rotate', 'font', 'fontSize', 'align', 'valign', 'variant', 'box3d', 'figure', 'titleCase', 'titlePlace', 'corner', 'scale', 'shiftX', 'shiftY', 'labelFont', 'labelSize', 'pattern', 'patternSize', 'pad', 'width', 'height', 'w', 'h', 'route', 'curved', 'start', 'end', 'headSize', 'exit', 'enter', 'labelAt', 'z', 'shape', 'sides'],
  motion: ['motion', 'patternMotion', 'auraMotion', 'speed', 'travel', 'carry', 'every'],
  data: ['table', 'show', 'rows', 'data', 'meter', 'meterAs', 'value', 'warn', 'crit', 'max', 'unit', 'latency', 'body'],
};
/** The kinds of line that have enough attributes to need an order. */
const THEMED = ['box', 'edge', 'zone', 'participant', 'entity', 'class', 'style', 'shape'];

const itemOf = (item: Suggestion): MenuItem => {
  const title = ownOf(menuTexts().keys, item.label);
  return title === undefined ? item : { ...item, title };
};

/** The attributes of a line by what they are for; what is looked for goes by itself. */
export function attributeGroups(items: readonly Suggestion[], area: string, isLooking: boolean): Group[] {
  const named = items.map(itemOf);
  if (isLooking || !THEMED.includes(area)) return [group('', named)];
  const { groups } = menuTexts();
  const asked = FIRST[area] ?? [];
  const first = named.filter(({ label }) => asked.includes(label));
  const rest = named.filter((item) => !first.includes(item));
  const themes = (['paint', 'form', 'motion', 'data'] as const).map((theme) => group(groups[theme], rest.filter(({ label }) => THEMES[theme].includes(label))));
  const placed = new Set(themes.flatMap(({ entries }) => entries));
  return [group(groups.first, first), ...themes, group(groups.more, rest.filter((item) => !placed.has(item)))];
}

/** The boxes with a colour that this one can have too. */
export function sameFill(ctx: Ctx, rows: readonly Row[], { used, closers }: InBrackets): Entry[] {
  if (ctx.spot.kind !== 'box' || used.has('fill')) return [];
  return ownBoxes(ctx, rows).flatMap((box) => {
    const words = box.row && tailOf(box.row)?.words;
    const at = words?.findIndex(({ value }) => value === 'fill') ?? -1;
    const fill = at < 0 ? undefined : words?.[at + 2];
    if (!fill || !box.row) return [];
    const said = box.row.visit.line.raw.slice(fill.start, fill.end);
    return [boxEntry(box, { insert: `fill: ${said}${closers}` }, fill.value)];
  });
}
