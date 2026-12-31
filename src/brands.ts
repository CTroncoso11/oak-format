import { brands } from 'virtual:oak-icon-names';
import type { Suggestion, Suggestions } from './editor-types.ts';

/** A logo that goes after `si:`. */
export interface Brand {
  slug: string;
  title: string;
}

const MOST = 40;
const NOT_FOUND = 3;

/** How near a logo is to a search in small letters: the same name, one that starts with it, one that has it. */
function distanceOf([slug, title]: readonly [slug: string, title: string], wanted: string): number {
  if (slug === wanted) return 0;
  const names = [slug, title.toLowerCase()];
  if (names.some((name) => name.startsWith(wanted))) return 1;
  return names.some((name) => name.includes(wanted)) ? 2 : NOT_FOUND;
}

/** The logos of a search by name or by title, at most 40, the nearest first. */
export function searchBrands(query: string): Brand[] {
  const wanted = query.toLowerCase();
  return brands
    .map((brand) => ({ brand, distance: distanceOf(brand, wanted) }))
    .filter(({ distance }) => distance < NOT_FOUND)
    .sort((a, b) => a.distance - b.distance || a.brand[0].length - b.brand[0].length)
    .slice(0, MOST)
    .map(({ brand: [slug, title] }) => ({ slug, title }));
}

/** The logos for what is written after `si:`, to add to the items of `suggestAt`. They go in quotes, because the name has a colon. */
export function brandSuggestions({ brands: query }: Suggestions): Suggestion[] {
  if (query === undefined) return [];
  return searchBrands(query).map(({ slug, title }) => {
    const name = `si:${slug}`;
    return { label: name, insert: `"${name}"`, help: title, picture: { kind: 'icon', name } };
  });
}
