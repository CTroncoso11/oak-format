import { atPath } from '../model/look/pieces.js';

/* How a scene calls the groups that only have their place in the file (`data-path`), which are those of the types without boxes. */

const PLACE = atPath([]);
export const isPlace = (id: string): boolean => id.startsWith(PLACE);

/** The series of one of its values. */
export const ownerOf = (path = ''): string | undefined => /^(.+)\.values\.\d+$/.exec(path)?.[1];

/** The names of the groups of a drawing, given in its order. Several can have the same place: a series has a group for each of its bars. */
export class PlaceNames {
  private readonly found = new Map<string, string[]>();

  /** `around`: the paths of the groups that it is in. The bars that a series has inside go with it. */
  next(path: string | undefined, around: readonly string[] = []): string | undefined {
    if (path === undefined) return undefined;
    const owner = ownerOf(path);
    if (owner !== undefined && around.includes(owner)) return undefined;
    const place = atPath([owner ?? path]);
    const known = this.found.get(place) ?? [];
    const name = known.length === 0 ? place : `${place} ${known.length}`;
    this.found.set(place, [...known, name]);
    return name;
  }

  of(place: string): readonly string[] {
    return this.found.get(place) ?? [];
  }
}
