import { isObject } from '../model/model.js';
import type { LabelItem } from './types.js';

/*
 * The engine ends with «…» a text that has no room. This finds in the file the text that it had, and whether the drawing tells it whole
 * in another place. Only the «…» is a sign of it: a drawing can also say something else than the file on purpose.
 */

const ELLIPSIS = /…\s*$/;
/** The lines before the one with the «…» that can be of the same text. */
const LINES = 8;

/** The lines of a text are cut at its spaces, and some styles write it in capitals. */
const squash = (text: string): string => text.replace(/\s+/g, '').toLowerCase();

function* stringsIn(value: unknown): Generator<string> {
  if (typeof value === 'string') yield value;
  else if (Array.isArray(value)) for (const item of value) yield* stringsIn(item);
  else if (isObject(value)) for (const item of Object.values(value)) yield* stringsIn(item);
}

const valueAt = (spec: unknown, path: readonly (string | number)[]): unknown => path.reduce<unknown>((value, key) => (Array.isArray(value) && typeof key === 'number' ? value[key] : isObject(value) ? value[key] : undefined), spec);

/** The text after its first `count` letters, without counting the spaces. */
function after(text: string, count: number): string {
  let [i, seen] = [0, 0];
  for (; i < text.length && seen < count; i++) if (!/\s/.test(text[i] ?? '')) seen++;
  return text.slice(i).trim();
}

const saidBy = ({ runs }: LabelItem): string => runs.map((run) => run.text).join(' ');

/** The only text that starts with this and goes on; `undefined` when there are more, because it is not known which one it is. */
function sourceOf(start: string, texts: Iterable<string>): string | undefined {
  const found = new Map<string, string>();
  for (const text of texts) {
    const flat = squash(text);
    if (flat.length > start.length && flat.startsWith(start)) found.set(flat, text);
  }
  return found.size === 1 ? [...found.values()][0] : undefined;
}

/** `titles`: what each thing says when the pointer is on it, by its id. */
export function tellWhole(labels: readonly LabelItem[], spec: unknown, titles: ReadonlyMap<string, readonly string[]>): void {
  const written = new Map([...stringsIn(spec)].map((text) => [squash(text), text]));
  const byOwner = new Map<string, LabelItem[]>();
  for (const label of labels) {
    const all = byOwner.get(label.owner ?? '') ?? [];
    all.push(label);
    byOwner.set(label.owner ?? '', all);
  }
  let drawn: string[] | undefined;
  for (const all of byOwner.values()) {
    for (const [i, label] of all.entries()) {
      const said = saidBy(label);
      const same = written.get(squash(said));
      if (same !== undefined) {
        label.whole = same;
        continue;
      }
      if (!ELLIPSIS.test(said)) continue;
      const own = squash(said.replace(ELLIPSIS, ''));
      let before = '';
      for (let k = 0; k <= Math.min(LINES, i); k++) {
        if (k > 0) before = squash(saidBy(all[i - k] as LabelItem)) + before;
        const start = before + own;
        if (start === '') continue;
        const source = sourceOf(start, label.path ? stringsIn(valueAt(spec, label.path)) : []) ?? sourceOf(start, written.values());
        if (source === undefined) continue;
        // The lines before this one say their part: what is compared is the rest.
        label.whole = after(source, before.length);
        const flat = squash(source);
        drawn ??= [...byOwner.values()].map((list) => squash(list.map(saidBy).join('')));
        if ((label.owner !== undefined && titles.get(label.owner)?.some((title) => squash(title).includes(flat))) || drawn.some((text) => text.includes(flat))) label.isToldElsewhere = true;
        break;
      }
    }
  }
}
