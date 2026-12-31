import type { Box } from '../render/geometry.js';
import { BoxGrid } from '../render/grid.js';
import { touching } from '../geometry.js';

/*
 * The wide phase: which pairs may be near. `exhaustive` looks at all of them, and gives the same pairs in the same order: the tests
 * hold the two together.
 */

export interface Placed {
  id: string;
  box: Box;
}

export interface Indexing {
  exhaustive?: boolean;
}

export class Index<T extends Placed> {
  private readonly grid = new BoxGrid<T>((item) => item.box);

  constructor(
    readonly items: readonly T[],
    private readonly how: Indexing = {},
  ) {
    if (!how.exhaustive) items.forEach((item) => this.grid.add(item));
  }

  /** The items whose box is at most this far from the area, in the order they were given. */
  near(area: Box, room = 0): T[] {
    const found = this.how.exhaustive ? this.items : this.grid.near({ x: area.x - room, y: area.y - room, width: area.width + 2 * room, height: area.height + 2 * room });
    return found.filter((item) => touching(area, item.box, room));
  }
}

/** Each pair of different items once, whatever their order in the list. */
export function* pairs<T extends Placed>(items: readonly T[], room: number, how: Indexing = {}): Generator<[T, T]> {
  const sorted = [...items].sort((a, b) => Number(a.id > b.id) - Number(a.id < b.id));
  const place = new Map(sorted.map((item, i) => [item, i]));
  const index = new Index(sorted, how);
  for (const a of sorted) for (const b of index.near(a.box, room)) if ((place.get(b) ?? 0) > (place.get(a) ?? 0)) yield [a, b];
}
