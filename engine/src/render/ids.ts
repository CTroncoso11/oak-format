/* Ids made of the content they name: numbers, colours and names of the code, never a text of the person. */

/** A number as part of an id. */
export const idNumber = (n: number): string => String(n).replace('.', '_');

/** A colour as part of an id: `1e1a16`, or `surface` for `var(--surface)`. */
export const idColor = (color: string): string => color.replace(/^#|^var\(--|\)$/g, '').replace(/[^\w-]+/g, '-');
