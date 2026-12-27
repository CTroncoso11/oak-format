import { unionBox } from '../render/chart-common.js';
import { center, grown, type Box } from '../render/geometry.js';
import { measure, type TextStyle } from '../text.js';
import { groupOf, isElement, readMarkup, setAttribute, type MarkupElement } from '../motion/markup.js';
import { letters, text, windowChannel } from './card.js';
import { datumLooks, datumTexts, pointAt, type DatumLook, type DatumTrack } from './content/case-data.js';
import type { SceneContent } from './content/types.js';
import type { PieceFinder } from './find.js';
import type { Channel } from './keyframes.js';
import { packetBox } from './packet.js';
import { TAGS, type Parts } from './parts.js';
import type { Sheet } from './sheet.js';
import type { Scene, ScenePiece, SceneTag, SceneTrip, TripTag } from './types.js';

/* The data of a case in the drawing: tags over the lower edge of a box, and labels that go with the packets. */

const LABELS = 'oak-trip-tags';
const LETTERS: TextStyle = { size: 11, weight: 600, mono: true };
const HEIGHT = 18;
const PAD = 7;
const GAP = 4;
/** Tags can be a little wider than their box before they go to another row. */
const OVER_SIDES = 24;
/** From the base line of a text to the tags under it. */
const UNDER_TEXT = 5;
const RIM = 1.5;
const USUAL_COLOR = '#1f4d3a';
const CHANGED_COLOR = '#c33c00';

const tenths = (value: number): number => Math.round(value * 10) / 10;
const widthOf = (track: DatumTrack): number => Math.ceil(Math.max(...datumTexts(track).map((said) => measure(said, LETTERS)))) + PAD * 2;

/** Side by side with their middle in `x`; what does not fit in `most` goes to a row under them. */
function placed(tracks: readonly DatumTrack[], x: number, top: number, most: number): Box[] {
  const rows: number[][] = [];
  const lengthOf = (row: readonly number[]): number => row.reduce((sum, width) => sum + width + GAP, -GAP);
  for (const width of tracks.map(widthOf)) {
    const row = rows.at(-1);
    if (row && lengthOf([...row, width]) <= most) row.push(width);
    else rows.push([width]);
  }
  return rows.flatMap((row, i) => {
    let left = x - lengthOf(row) / 2;
    return row.map((width) => {
      const box = { x: tenths(left), y: tenths(top + i * (HEIGHT + GAP)), width, height: HEIGHT };
      left += width + GAP;
      return box;
    });
  });
}

function tagMarkup({ text: said, hasChanged }: DatumLook, { x, y, width, height }: Box): string {
  const paint = `fill:${hasChanged ? CHANGED_COLOR : USUAL_COLOR};stroke:var(--surface);stroke-width:${RIM}`;
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="4" style="${paint}"/>${text(tenths(x + width / 2), tenths(y + height / 2 + LETTERS.size * 0.35), said, letters(LETTERS.size, '#ffffff', `;font-weight:${LETTERS.weight};text-anchor:middle`))}`;
}

const drawnLooks = (track: DatumTrack, box: Box): string[] => datumLooks(track).map((look) => tagMarkup(look, box));

/** The tags of the boxes, and what each one says after the first instant. */
export function boxTags(tracks: readonly DatumTrack[], finder: PieceFinder): { tags: SceneTag[]; contents: SceneContent[] } {
  const onPiece = new Map<ScenePiece, DatumTrack[]>();
  for (const track of tracks) {
    const piece = track.place?.on === undefined ? undefined : finder.of(track.place.on);
    if (piece && piece.ref.in !== 'edge') onPiece.set(piece, [...(onPiece.get(piece) ?? []), track]);
  }
  const all = [...onPiece].flatMap(([piece, own]) => {
    const { box, lowText = -Infinity } = piece;
    const boxes = placed(own, center(box).x, Math.max(box.y + box.height - HEIGHT / 2, lowText + UNDER_TEXT), box.width + OVER_SIDES);
    return own.flatMap((track, i) => {
      const at = boxes[i];
      return at ? [{ piece: piece.index, track, at }] : [];
    });
  });
  const drawn = all.map(({ piece, track, at }, i) => ({ piece, slot: `tag-${i}`, at, track, looks: drawnLooks(track, at) }));
  return {
    tags: drawn.map(({ piece, slot, at, looks }) => ({ piece, slot, box: at, svg: looks[0] ?? '' })),
    contents: drawn.flatMap(({ piece, slot, track, looks }): SceneContent[] =>
      looks.length < 2 ? [] : [{ piece, slot, frames: track.points.slice(1).map(({ atMs, overMs }, i) => ({ atMs, overMs, enter: 'over', content: { svg: looks[i + 1] ?? '' } })) }],
    ),
  };
}

/** The labels of a packet while it is on its way, counted from its centre: over it, whatever it looks like. */
export function tripTags(tracks: readonly DatumTrack[], { packet, changes = [], startMs, durationMs }: SceneTrip): Pick<SceneTrip, 'tags'> {
  const own = tracks.filter(({ place }) => place?.travels);
  if (own.length === 0) return {};
  const top = Math.min(...[packet, ...changes.map((change) => change.packet)].map((seen) => packetBox(seen).y));
  const boxes = placed(own, 0, top - GAP - HEIGHT, Infinity);
  const tags = own.flatMap((track, i): TripTag[] => {
    const box = boxes[i];
    if (!box) return [];
    const [first, last] = [pointAt(track, startMs), pointAt(track, startMs + durationMs)];
    return [{ box, looks: drawnLooks(track, box).slice(first, last + 1).map((svg, k) => ({ atMs: k === 0 ? startMs : (track.points[first + k]?.atMs ?? startMs), svg })) }];
  });
  return { tags };
}

/** What the tags of each piece take. */
export function tagRooms(tags: readonly SceneTag[]): ReadonlyMap<number, Box> {
  const rooms = new Map<number, Box>();
  for (const { piece, box } of tags) rooms.set(piece, unionBox([...[rooms.get(piece)].flatMap((known) => known ?? []), grown(box, RIM)]) ?? box);
  return rooms;
}

const elements = (markup: string): MarkupElement[] => readMarkup(markup).children.flatMap((child) => (typeof child === 'string' ? [] : [child]));

const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Draws the boxes with tags after the other boxes, so none of them covers a tag. One that has another box over it stays under it. */
function raise(parent: MarkupElement, tagged: ReadonlySet<MarkupElement>, boxes: ReadonlyMap<MarkupElement, Box>): void {
  const over = (el: MarkupElement, i: number): boolean => {
    const own = boxes.get(el);
    return own !== undefined && parent.children.slice(i + 1).some((next) => {
      const box = isElement(next) ? boxes.get(next) : undefined;
      return box !== undefined && overlap(own, box);
    });
  };
  const last = Math.max(...parent.children.map((child, i) => (isElement(child) && boxes.has(child) ? i : -1)));
  const up = new Set(parent.children.filter((child, i): child is MarkupElement => isElement(child) && tagged.has(child) && !over(child, i)));
  if (up.size === 0) return;
  const isUp = (child: MarkupElement | string): boolean => isElement(child) && up.has(child);
  const before = parent.children.slice(0, last + 1);
  parent.children.splice(0, last + 1, ...before.filter((child) => !isUp(child)), ...before.filter(isUp));
}

/** Puts in each box its tags of the first instant; `drawContents` plays their changes. */
export function addTags(parts: Parts, { tags = [], pieces }: Scene): void {
  const byIndex = new Map(pieces.map(({ index, ref }) => [index, ref]));
  const layers = new Map<number, MarkupElement>();
  const tagged = new Set<MarkupElement>();
  for (const { piece, slot, svg } of tags) {
    const ref = byIndex.get(piece);
    const group = ref && ref.in !== 'edge' ? parts.box(ref.in, ref.id) : undefined;
    if (!group) continue;
    const layer = layers.get(piece) ?? groupOf(TAGS, []);
    if (!layers.has(piece)) group.children.push(layer);
    layers.set(piece, layer);
    tagged.add(group);
    const el = groupOf('oak-tag', elements(svg));
    setAttribute(el, 'data-slot', slot);
    layer.children.push(el);
  }
  if (tagged.size === 0) return;
  const boxes = new Map(pieces.flatMap(({ ref, box }): [MarkupElement, Box][] => {
    const group = ref.in === 'edge' ? undefined : parts.box(ref.in, ref.id);
    return group ? [[group, box]] : [];
  }));
  for (const parent of parts.holdersOf(tagged)) raise(parent, tagged, boxes);
}

/** The labels of the packets, over all the rest because they have to be read. `moveOf`: where a packet is, for the whole round. */
export function addTripTags(sheet: Sheet, drawing: MarkupElement, { trips, totalMs }: Scene, moveOf: (trip: SceneTrip) => Channel): void {
  const groups = trips.flatMap((trip) => {
    if (!trip.tags) return [];
    const looks = trip.tags.flatMap(({ looks: own }) =>
      own.map(({ atMs, svg }, i) => {
        const el = groupOf('oak-tag', elements(svg));
        if (own.length > 1) sheet.run([el], windowChannel(i === 0 ? 0 : atMs, own[i + 1]?.atMs, totalMs));
        return el;
      }),
    );
    const el = groupOf('oak-trip-tag', looks);
    setAttribute(el, 'opacity', '0');
    const endMs = trip.startMs + trip.durationMs;
    sheet.run([el], windowChannel(trip.startMs, endMs < totalMs ? endMs : undefined, totalMs));
    sheet.run([el], moveOf(trip));
    return [el];
  });
  if (groups.length > 0) drawing.children.push(groupOf(LABELS, groups));
}
