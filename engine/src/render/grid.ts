import { grown, type Box } from './geometry.js';

/** Side of the smallest cells, and how much larger each next size is: a search looks at every size, so they are few. */
const SMALLEST = 256;
const GROWTH = 8;

/** How far from the area an item still counts as near it. */
const AROUND = 20;

interface Entry<T> {
  item: T;
  order: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * The entries that fit in cells of one size, each one only in the cell that holds its top left corner: by column, then by row.
 * The width and the height of a cell are apart, so that a long thin line does not go with all the others of its length.
 */
interface Level<T> {
  width: number;
  height: number;
  columns: Map<number, Map<number, Entry<T>[]>>;
}

function cellSide(length: number): number {
  let side = SMALLEST;
  while (side < length) side *= GROWTH;
  return side;
}

/** The value of a key, made and kept when it is new. */
function valueAt<V>(line: Map<number, V>, at: number, make: () => V): V {
  let value = line.get(at);
  if (value === undefined) {
    value = make();
    line.set(at, value);
  }
  return value;
}

/**
 * Whether the test holds for a value with its key between two places. It looks up each key, or goes over the values that
 * exist when they are fewer, and also when the places are so far that the key plus 1 is the same number.
 */
function someBetween<V>(line: Map<number, V>, from: number, to: number, test: (value: V) => boolean): boolean {
  if (to - from < line.size && Number.isSafeInteger(from) && Number.isSafeInteger(to)) {
    for (let at = from; at <= to; at++) {
      const value = line.get(at);
      if (value !== undefined && test(value)) return true;
    }
    return false;
  }
  for (const [at, value] of line) if (at >= from && at <= to && test(value)) return true;
  return false;
}

/** Finds the items near an area without a look at all of them. */
export class BoxGrid<T> {
  private readonly levels: Level<T>[] = [];
  private count = 0;

  constructor(private readonly boxOf: (item: T) => Box) {}

  add(item: T): void {
    const { x, y, width, height } = this.boxOf(item);
    const level = this.levelFor(cellSide(width), cellSide(height));
    const rows = valueAt(level.columns, Math.floor(x / level.width), () => new Map<number, Entry<T>[]>());
    const cell = valueAt(rows, Math.floor(y / level.height), (): Entry<T>[] => []);
    cell.push({ item, order: this.count++, left: x, right: x + width, top: y, bottom: y + height });
  }

  /** Every item that touches the area or is only a few pixels from it, in the order they were added. */
  near(area: Box): T[] {
    const found: Entry<T>[] = [];
    this.someEntry(grown(area, AROUND), (entry) => {
      found.push(entry);
      return false;
    });
    return found.sort((a, b) => a.order - b.order).map(({ item }) => item);
  }

  /** Whether the test holds for one of the items that touch the area. */
  some(area: Box, test: (item: T) => boolean): boolean {
    return this.someEntry(area, ({ item }) => test(item));
  }

  private levelFor(width: number, height: number): Level<T> {
    let level = this.levels.find((l) => l.width === width && l.height === height);
    if (!level) {
      level = { width, height, columns: new Map() };
      this.levels.push(level);
    }
    return level;
  }

  /**
   * Goes through the entries that touch the area, each one once and in no order, until the test holds for one. No entry is
   * larger than its cell, so those that touch the area start at most one cell before it.
   */
  private someEntry({ x, y, width, height }: Box, test: (entry: Entry<T>) => boolean): boolean {
    const right = x + width;
    const bottom = y + height;
    return this.levels.some((level) => {
      const top = Math.floor(y / level.height) - 1;
      const last = Math.floor(bottom / level.height);
      return someBetween(level.columns, Math.floor(x / level.width) - 1, Math.floor(right / level.width), (rows) =>
        someBetween(rows, top, last, (cell) => cell.some((e) => e.left <= right && e.right >= x && e.top <= bottom && e.bottom >= y && test(e))),
      );
    });
  }
}

/** The box between two points, in any order. */
export const spanOf = (a: { x: number; y: number }, b: { x: number; y: number }): Box => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
};
