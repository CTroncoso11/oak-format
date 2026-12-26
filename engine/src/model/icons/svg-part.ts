import { isFigure, isPaint, sizesIn } from './svg-values.js';

/** An element that stays in an own icon, with its values written again. */
export interface Part {
  name: string;
  attrs: ReadonlyMap<string, string>;
  children: readonly Part[];
}

export function writePart({ name, attrs, children }: Part): string {
  const open = `<${name}${[...attrs].map(([key, value]) => ` ${key}="${value}"`).join('')}`;
  return children.length > 0 ? `${open}>${children.map(writePart).join('')}</${name}>` : `${open}/>`;
}

const allParts = (part: Part): Part[] => [part, ...part.children.flatMap(allParts)];

export const hasFigures = (part: Part): boolean => allParts(part).some(({ name }) => isFigure(name));

const COLORED = ['fill', 'stroke', 'stop-color'];
export const hasColors = (part: Part): boolean => allParts(part).some(({ attrs }) => COLORED.some((key) => /^(?:#|url)/.test(attrs.get(key) ?? '')));

const DASHES = 'stroke-dasharray';
/** The most dashes of an icon. A browser makes them one by one, seen or not: with some millions the page stops. */
const DASHES_MAX = 200_000;

const total = (numbers: readonly number[]): number => numbers.reduce((sum, n) => sum + Math.abs(n), 0);

/** More than the line of a figure can be: no command goes further than a turn around its numbers, but each `T` can go further than the one before. */
function reachOf({ attrs }: Part, side: number): number {
  const numbers = [...attrs].flatMap(([key, value]) => (isPaint(key) ? [] : sizesIn(value, side)));
  return 2 * Math.PI * total(numbers) * (/[Tt]/.test(attrs.get('d') ?? '') ? numbers.length : 1);
}

const without = (part: Part, key: string): Part => ({ ...part, attrs: new Map([...part.attrs].filter(([name]) => name !== key)), children: part.children.map((child) => without(child, key)) });

/** The same drawing, with whole lines when its dashes are too many. `side` is the longest one of the icon. */
export function withFewDashes(part: Part, side: number): Part {
  const parts = allParts(part);
  const turns = parts.flatMap(({ attrs }) => total(sizesIn(attrs.get(DASHES) ?? '', side)) || []);
  if (turns.length === 0) return part;
  const reach = total(parts.filter(({ name }) => isFigure(name)).map((figure) => reachOf(figure, side)));
  return reach / Math.min(...turns) > DASHES_MAX ? without(part, DASHES) : part;
}
