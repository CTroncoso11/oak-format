/** What an `oak` block of a note shows: its own text, or a file and maybe one of its pages. */
export type BlockSource = { text: string } | { file: string; page?: string };

export interface OakPage {
  id: string;
  name: string;
}

const FENCE = /^\s*oak(?:\s|$)/;
const FILE = /^file:\s*(\S.*?)\s*$/;
const PAGE = /^page:\s*(\S+)\s*$/;

/** Whether the words after the marks of a Markdown block say that it is Oak. */
export const isOakFence = (info: string): boolean => FENCE.test(info);

/** `file: maps/shop.oak`, and maybe `page: plan` in the next line, show a file. Anything else is the text itself. */
export function readBlock(text: string): BlockSource {
  const [first = '', second, ...rest] = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const file = FILE.exec(first)?.[1];
  if (file === undefined || rest.length > 0) return { text };
  if (second === undefined) return { file };
  const page = PAGE.exec(second)?.[1];
  return page === undefined ? { text } : { file, page };
}

/** Whether a text is the language: neither a diagram in JSON nor a file to show. */
export const isOakText = (text: string): boolean => !text.trimStart().startsWith('{') && 'text' in readBlock(text);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The pages of the data of a text; none when it has only one diagram. */
export function pagesOf(data: unknown): OakPage[] {
  if (!isObject(data) || !Array.isArray(data.pages)) return [];
  return data.pages.filter(isObject).flatMap(({ id, name }) => (typeof id === 'string' ? [{ id, name: typeof name === 'string' ? name : id }] : []));
}
