import { topicWords } from '../i18n/topic.js';
import type { TopicSpec } from '../specs/topic.js';
import { dataBox, esc, r, svgDoc, text } from '../svg.js';
import type { RenderedDiagram } from '../types.js';
import { baseline, colorClass } from './chart-common.js';
import { ownLayer } from './effects.js';
import {
  CARD_H,
  TABLE_ROW,
  TOPIC_TEXT,
  markX,
  markY,
  stillMoment,
  topicLayout,
  topicTimeline,
  type GroupMoment,
  type TopicCard,
  type TopicLane,
  type TopicLayout,
  type TopicLog,
  type TopicRow,
} from './topic-layout.js';
import type { TextStyle } from '../text.js';

const MARGIN = 12;

const written = ({ size, weight }: TextStyle, more = ''): string => ` style="font-size:${size}px;${weight === undefined ? '' : `font-weight:${weight};`}${more}"`;
/** Of the marks of a group that is off; the table says it in words. */
export const OFF_OPACITY = 0.45;
const INK = 'fill:var(--ink)';
const MUTED = 'fill:var(--muted)';

export const eventId = (index: number): string => `events.${index}`;
export const groupId = (index: number): string => `groups.${index}`;
export const markId = (group: number, partition: number): string => `groups.${group}.p${partition}`;
export const chipId = (partition: number): string => `more.p${partition}`;

export const layoutOf = (spec: TopicLog): TopicLayout => topicLayout(spec, topicWords());

function drawProducer({ producer: b }: TopicLayout, keyName: string | undefined): string {
  const words = topicWords();
  const middle = b.y + b.height / 2;
  const note = keyName ? text(b.x + b.width + 10, baseline(middle, TOPIC_TEXT.label), words.key(keyName), 't-sm', 'start', false, written(TOPIC_TEXT.label)) : '';
  return `<rect class="n" x="${r(b.x)}" y="${r(b.y)}" width="${r(b.width)}" height="${r(b.height)}" rx="5"/>${text(b.x + b.width / 2, baseline(middle, TOPIC_TEXT.group), words.producer, 't-title', 'middle', false, written(TOPIC_TEXT.group))}${note}`;
}

function drawCard({ index, event, box, key, label, color }: TopicCard): string {
  const cx = box.x + box.width / 2;
  const frame = `x="${r(box.x)}" y="${r(box.y)}" width="${r(box.width)}" height="${r(box.height)}" rx="5"`;
  const inner =
    key === undefined
      ? `<rect data-body class="n" ${frame}/>${text(cx, baseline(box.y + CARD_H / 2, TOPIC_TEXT.label), label, 't-title', 'middle', false, written(TOPIC_TEXT.label, INK))}`
      : `<g class="${colorClass(color ?? 0)}"><rect data-body ${frame} fill="currentColor"/></g>${text(cx, box.y + 14.5, key, 'ch-val ch-val-in', 'middle', false, written(TOPIC_TEXT.key))}${text(cx, box.y + 27, label, 'ch-val ch-val-in', 'middle', false, written({ ...TOPIC_TEXT.label, weight: 500 }))}`;
  const id = eventId(index);
  return `<g class="oak-node" data-id="${id}" data-path="${id}" ${dataBox(box)}><title>${esc(topicWords().event(event.key, event.label, event.partition, event.offset))}</title>${inner}</g>`;
}

export function chipText({ chip }: TopicLane, count: number): string {
  return chip && count > 0 ? text(chip.x + chip.width / 2, baseline(chip.y + chip.height / 2, TOPIC_TEXT.small), topicWords().more(count), 't-sm', 'middle') : '';
}

function drawLane(lane: TopicLane): string {
  const { box: b, partition, cards, chip, hidden } = lane;
  const frame = `<rect x="${r(b.x)}" y="${r(b.y)}" width="${r(b.width)}" height="${r(b.height)}" rx="6" style="fill:var(--soft);stroke:var(--line)"/>`;
  const name = text(b.x - 9, baseline(b.y + b.height / 2, TOPIC_TEXT.lane), `P${partition}`, 't-title', 'end', false, written(TOPIC_TEXT.lane));
  const offsets = cards.map(({ box, event }) => text(box.x + box.width / 2, b.y - 4, String(event.offset), 't-sm', 'middle')).join('');
  const more = chip ? `<g class="oak-node" data-id="${chipId(partition)}" ${dataBox(chip)}><g data-slot="more">${chipText(lane, hidden)}</g></g>` : '';
  return frame + name + offsets + more;
}

/** The colours of the groups are only a help: each mark has its name. */
const groupInk = (index: number): string => (index % 2 === 0 ? 'color:var(--accent);' : 'color:var(--ink);');

function drawMark(lane: TopicLane, { index, title, short, box: row }: TopicRow, moment: GroupMoment): string {
  const committed = moment.committed[lane.partition] ?? 0;
  const [x, y] = [markX(lane, committed), markY(lane, index)];
  const box = { x: x - 5, y, width: Math.min(row.width, lane.box.x + lane.box.width - x), height: 11 };
  const drawing = `<path d="M${r(x)} ${r(y)}L${r(x + 5)} ${r(y + 8)}H${r(x - 5)}Z" fill="currentColor" style="${groupInk(index)}"/>${text(x + 8, y + 9, short, 't-title', 'start', false, written(TOPIC_TEXT.group, INK))}`;
  return (
    `<g class="oak-node" data-id="${markId(index, lane.partition)}" data-path="${groupId(index)}" ${dataBox(box)}><title>${esc(topicWords().committed(title, lane.partition, committed))}</title>` +
    `${ownLayer(moment.isOff ? OFF_OPACITY : undefined, drawing)}</g>`
  );
}

function lagText({ lag, isOff }: GroupMoment): string {
  const words = topicWords();
  const behind = lag === 0 ? words.upToDate : words.behind(lag);
  return isOff ? `${words.off}, ${behind}` : behind;
}

/** What changes in the row of a group: its lag in each partition and in all of them. */
export function lagCells({ table }: TopicLayout, { box }: TopicRow, moment: GroupMoment): string {
  if (!table) return '';
  const y = baseline(box.y + TABLE_ROW / 2, TOPIC_TEXT.cell);
  const cells = moment.lags.map((lag, p) => text(table.columns[p] ?? 0, y, String(lag), 't-sm', 'middle', false, written(TOPIC_TEXT.cell, INK))).join('');
  const tone = moment.isOff || moment.lag > 0 ? 'fill:var(--risk)' : 'fill:var(--ok)';
  return cells + text(table.lagX, y, lagText(moment), 't-sm', 'start', false, written({ ...TOPIC_TEXT.cell, weight: 700 }, tone));
}

function drawTable(layout: TopicLayout, moments: readonly GroupMoment[]): string {
  const { table, rows, lanes } = layout;
  if (!table) return '';
  const words = topicWords();
  const head = (x: number, label: string, anchor: 'start' | 'middle'): string => text(x, baseline(table.y + TABLE_ROW / 2, TOPIC_TEXT.head), label, 't-sm', anchor, false, written(TOPIC_TEXT.head, MUTED));
  const heads = head(table.x, words.group, 'start') + lanes.map(({ partition }) => head(table.columns[partition] ?? 0, `P${partition}`, 'middle')).join('') + head(table.lagX, words.lag, 'start');
  const body = rows.map((row) => {
    const { box, index, short } = row;
    const id = groupId(index);
    const y = box.y + TABLE_ROW / 2;
    const mark = `<path d="M${r(box.x + 5)} ${r(y - 4)}l5 8h-10Z" fill="currentColor" style="${groupInk(index)}"/>`;
    const rule = `<path d="M${r(box.x)} ${r(box.y)}H${r(box.x + box.width)}" style="fill:none;stroke:var(--line)"/>`;
    const moment = moments[index];
    return `${rule}<g class="oak-node" data-id="${id}" data-path="${id}" ${dataBox(box)}>${mark}${text(box.x + 16, baseline(y, TOPIC_TEXT.group), short, 't-title', 'start', false, written(TOPIC_TEXT.group, INK))}<g data-slot="lag">${moment ? lagCells(layout, row, moment) : ''}</g></g>`;
  });
  return heads + body.join('');
}

export async function renderTopic(spec: TopicSpec): Promise<RenderedDiagram> {
  const layout = layoutOf(spec);
  const timeline = topicTimeline(spec, layout.placed);
  const moments = layout.rows.map(({ index }) => stillMoment(spec, timeline, index));
  const { lanes, rows } = layout;
  const marks = lanes.flatMap((lane) => rows.map((row, i) => drawMark(lane, row, moments[i] ?? { committed: [], lags: [], lag: 0, isOff: false })));
  // The cards go last: they fly over everything.
  const body = drawProducer(layout, spec.keyName) + lanes.map(drawLane).join('') + marks.join('') + drawTable(layout, moments) + lanes.flatMap(({ cards }) => cards.map(drawCard)).join('');
  const width = Math.ceil(layout.width + MARGIN * 2);
  const height = Math.ceil(layout.height + MARGIN * 2);
  return { svg: svgDoc(width, height, body, { x: -MARGIN, y: -MARGIN, kind: 'topic' }), width, height, legend: '' };
}
