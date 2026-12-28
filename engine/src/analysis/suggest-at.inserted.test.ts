import { describe, expect, it } from 'vitest';
import { dslTexts } from '../i18n/dsl.js';
import { exampleTexts } from '../test-utils/examples.js';
import { FOUR_TEXTS } from '../test-utils/four-files.js';
import { analyze } from './analyze.js';
import { suggestAt } from './suggest-at.js';
import { spotAt } from './suggest/spot.js';
import type { Suggestion } from './types.js';

/** A text and the place of its caret. */
interface Written {
  text: string;
  caret: number;
}

const STEPS_MAX = 6;

function take({ text }: Written, from: number, to: number, { insert, back = 0 }: Suggestion): Written {
  return { text: text.slice(0, from) + insert + text.slice(to), caret: from + insert.length - back };
}

/** Takes a suggestion, and then the first one of each place that comes after it; what is only for the person gets a word. */
function follow(start: Written, from: number, to: number, first: Suggestion): Written {
  let now = take(start, from, to, first);
  let item: Suggestion | undefined = first;
  for (let step = 0; item?.more && step < STEPS_MAX; step++) {
    const found = suggestAt(now.text, now.caret);
    item = found?.items[0];
    if (found && item) now = take(now, found.from, found.to, item);
  }
  return item?.back ? { ...now, text: `${now.text.slice(0, now.caret)}x${now.text.slice(now.caret)}` } : now;
}

/** The errors of some of the lines, that start at 1. A box without a title waits for it. */
const errorsIn = (text: string, first = 1, last = Infinity): string[] =>
  analyze(text)
    .problems.filter(({ line, message, isNotice }) => !isNotice && message !== dslTexts().spec.archNodeName && line >= first && line <= last)
    .map(({ message }) => message);

/** The places of a line where a word can start. */
const startsOf = (line: string): number[] => [...new Set([/^\s*/.exec(line)?.[0].length ?? 0, ...[...line.matchAll(/[\s[,:]+/g)].map(({ 0: gap, index }) => index + gap.length)])];

/** What waits for the lines or for the logo that the person writes next. */
const UNFINISHED: readonly RegExp[] = [/^pages/, /^gitgraph/, /^\s*(?:section|chart)/, /si:/, / : $/];

const linesOf = (text: string): number => text.split('\n').length;
const blockLines = (lines: readonly string[]): boolean[] => {
  let isIn = false;
  return lines.map((line) => {
    const isFence = line.includes('"""');
    if (isFence) isIn = !isIn;
    return isIn || isFence;
  });
};

/** What each suggestion of an example breaks when it is taken, without those that were tried in a place like it. */
function brokenBy([name, text]: [string, string], tried: Set<string>): string[] {
  const lines = text.split('\n');
  const isRaw = blockLines(lines);
  return lines.flatMap((line, n) => {
    if (isRaw[n]) return [];
    const above = lines.slice(0, n).map((other) => `${other}\n`).join('');
    const below = lines.slice(n + 1).map((other) => `\n${other}`).join('');
    const without = lazy(() => errorsIn(above + below));
    return startsOf(line).flatMap((col) => {
      const start: Written = { text: above + line.slice(0, col) + below, caret: above.length + col };
      const found = suggestAt(start.text, start.caret);
      const spot = spotAt(start.text, start.caret);
      if (!found || !spot) return [];
      const before = lazy(() => new Set([...without(), ...errorsIn(start.text)]));
      const place = [spot.env?.type, spot.env?.format, spot.kind, spot.holder?.kind, line.slice(0, col).replace(/[^\s[\]:,@"]+/g, 'w')].join('|');
      return found.items.flatMap((item) => {
        // The logos and the icons all go in the same way.
        const like = `${place}|${item.picture.kind === 'icon' ? 'icon' : item.label.replace(/\d+/g, '0')}`;
        // The name that this line gave is not there while the line is cut.
        if (tried.has(like) || (spot.kind === 'box' && /^<?->$/.test(item.label))) return [];
        tried.add(like);
        const end = follow(start, found.from, found.to, item);
        const written = end.text.split('\n').slice(n, n + 1 + linesOf(end.text) - lines.length);
        if (UNFINISHED.some((pattern) => pattern.test(written[0] ?? ''))) return [];
        const wrong = errorsIn(end.text, n + 1, n + written.length).filter((message) => !before().has(message));
        return wrong.length === 0 ? [] : [`${name}:${n + 1}: ${written.join(' / ')}: ${wrong[0]}`];
      });
    });
  });
}

function lazy<T>(make: () => T): () => T {
  let made: { value: T } | undefined;
  return () => (made ??= { value: make() }).value;
}

describe('what is suggested, once it is taken', () => {
  it('reads without a new error in every example', () => {
    const tried = new Set<string>();
    expect(exampleTexts().flatMap((example) => brokenBy(example, tried))).toEqual([]);
    expect(tried.size).toBeGreaterThan(3000);
  }, 100_000);

  it('reads without a new error in files of format 4', () => {
    const tried = new Set<string>();
    expect(FOUR_TEXTS.flatMap(([name, text]) => brokenBy([name, text], tried))).toEqual([]);
    expect(tried.size).toBeGreaterThan(1000);
  }, 100_000);
});
