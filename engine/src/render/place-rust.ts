import { serverTexts } from '../i18n/server.js';
import type { Direction } from '../types.js';
import type { CornerRoom } from './corner-loops.js';
import type { Box, Size } from './geometry.js';
import { GROUP_PAD, type Layout, type LayoutItem, type LayoutLeaf } from './graph.js';
import { portPoint, type LayoutEdgeIn, type Side } from './route.js';
import { Answer, askRust, rustProblem, rustReady } from './rust-module.js';

/** How many orders of the boxes are tried, how many times each one is swept, and how many get their places and their lines. */
const EFFORT = [24, 12, 6] as const;

export interface PlaceOptions {
  /** Where the boxes were in the drawing of before: they stay as near as they can. */
  near?: ReadonlyMap<string, Box> | undefined;
  /** How many times as wide as high the drawing should be. */
  aspect?: number | undefined;
  /** The loops are drawn over the corner of their boxes and take this room there. */
  corner?: CornerRoom | undefined;
  /** The groups are lanes: all as long as the drawing, in their order. */
  lanes?: boolean | undefined;
}

/** The boxes have no places. */
export class PlacingError extends Error {
  /** `isLoaded`: the module stopped with this drawing. When it is false, WebAssembly does not work here. */
  constructor(readonly isLoaded: boolean) {
    super(serverTexts().render.layoutBroken(rustProblem()));
  }
}

/** As the module counts them. */
const SIDES: Record<Side, number> = { left: 0, right: 1, top: 2, bottom: 3 };

const maybe = (list: readonly number[] | undefined): number[] => (list ? [1, ...list] : [0]);

const middleOf = (box: Box | undefined): number[] | undefined => box && [box.x + box.width / 2, box.y + box.height / 2];

/** The boxes and the lines of a graph, placed together by the module of rust/. `sizeOf`: the room that each box takes. */
export async function placed(items: readonly LayoutItem[], edges: readonly LayoutEdgeIn[], direction: Direction, sizeOf: (leaf: LayoutLeaf) => Size, { aspect, corner, lanes, near }: PlaceOptions): Promise<Layout> {
  const leaves: (Size & { leaf: LayoutLeaf; id: string; zone: number })[] = [];
  const zones: { id: string; numbers: number[] }[] = [];
  const visit = (item: LayoutItem, zone: number): void => {
    if (item.kind === 'leaf') {
      leaves.push({ leaf: item, id: item.id, zone, ...sizeOf(item) });
      return;
    }
    zones.push({ id: item.id, numbers: [zone, item.padTop, GROUP_PAD + (item.padBottom ?? 0), Math.ceil(item.minWidth ?? 0)] });
    const own = zones.length;
    for (const child of item.children) visit(child, own);
  };
  for (const item of items) visit(item, 0);
  if (leaves.length === 0) return { x: 0, y: 0, width: 0, height: 0, boxes: new Map(), edges: new Map() };

  const ends = new Map([...leaves, ...zones].map(({ id }, n) => [id, n]));
  /** Where a line has to end on its box: its side and how far along it. The lines of a turned box end around it. */
  const portOf = (at: number, side: Side | undefined, along: number | undefined): number[] => {
    const leaf = leaves[at]?.leaf;
    if (!leaf || side === undefined || along === undefined || (leaf.turn?.angle ?? 0) !== 0) return maybe(undefined);
    const { x, y } = portPoint({ x: 0, y: 0, width: leaf.width, height: leaf.height }, side, along, leaf.turn);
    return maybe([SIDES[side], side === 'left' || side === 'right' ? y : x]);
  };
  const links = edges.flatMap((edge) => {
    const [from, to] = [ends.get(edge.from), ends.get(edge.to)];
    return from === undefined || to === undefined ? [] : [{ id: edge.id, numbers: [from, to, ...maybe(edge.label && [edge.label.width, edge.label.height]), edge.loop ?? 0, ...portOf(from, edge.exit, edge.exitAt), ...portOf(to, edge.enter, edge.enterAt)] }];
  });
  // `Reader` of rust/src/lib.rs takes them in this order.
  const numbers = [
    Number(direction === 'down'),
    Number(lanes ?? false),
    ...maybe(corner && [corner.right, corner.up]),
    ...maybe(aspect ? [aspect] : undefined),
    leaves.length,
    ...leaves.flatMap(({ id, width, height, zone }) => [Math.round(width), Math.round(height), zone, ...maybe(middleOf(near?.get(id)))]),
    zones.length,
    ...zones.flatMap((zone) => zone.numbers),
    links.length,
    ...links.flatMap((link) => link.numbers),
    ...EFFORT,
  ];
  const isLoaded = await rustReady();
  const data = askRust('place', numbers);
  if (!data || data.length === 0) throw new PlacingError(isLoaded);
  const answer = new Answer(data);
  const [width, height] = [answer.next(), answer.next()];
  const boxes = new Map([...leaves, ...zones].map(({ id }) => [id, { x: answer.next(), y: answer.next(), width: answer.next(), height: answer.next() }]));
  return { x: 0, y: 0, width, height, boxes, edges: new Map(links.map(({ id }) => [id, answer.line(id)])) };
}
