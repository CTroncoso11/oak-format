export const ID_PATTERN = /^[A-Za-z0-9_.-]+$/;

export type IdSeparator = '-' | '_';

const FALLBACK_ID = 'nodo';
const MAX_SLUG = 32;

export function slugId(text: string, sep: IdSeparator = '-'): string {
  const slug = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, sep)
    .replace(new RegExp(`^${sep}+|${sep}+$`, 'g'), '')
    .slice(0, MAX_SLUG);
  return slug || FALLBACK_ID;
}

/** Reserves and returns a free id derived from `base`; `taken` is updated in place. */
export function takeId(base: string, taken: Set<string>, sep: IdSeparator = '-'): string {
  const root = slugId(base, sep).replace(new RegExp(`${sep}\\d+$`), '') || FALLBACK_ID;
  let id = root;
  for (let i = 2; taken.has(id); i++) id = `${root}${sep}${i}`;
  taken.add(id);
  return id;
}
