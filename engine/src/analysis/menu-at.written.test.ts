import { describe, expect, it } from 'vitest';
import { exampleTexts } from '../test-utils/examples.js';
import { FOUR_TEXTS } from '../test-utils/four-files.js';
import { menuTexts } from '../i18n/menu.js';
import { chosen, nameOf } from '../test-utils/menu.js';
import { analyze } from './analyze.js';
import { menuAt } from './menu-at.js';
import type { Menu, MenuAsked, MenuItem, Writing } from './types.js';

const errorsIn = (text: string): string[] => analyze(text).problems.filter(({ isNotice }) => !isNotice).map(({ message }) => message);
const ASKED: readonly MenuAsked[] = [{}, ...(['create', 'connect', 'change', 'animate', 'style', 'data'] as const).map((action) => ({ action, isWhole: true })), { query: 'cosa nueva' }];

/** Takes a choice, and then the first one of what comes after it. */
function finished(text: string, menu: Menu, writing: Writing): string {
  let now = chosen(text, menu, writing);
  let more = writing.more;
  for (let step = 0; more && step < 8; step++) {
    const next = menuAt(now.text, now.caret);
    const item: MenuItem | undefined = next?.items[0];
    more = item?.more;
    if (next && item) now = chosen(now.text, next, item);
  }
  return now.text;
}

/** One line of each kind of file for each way that an item is written. */
/** What waits for the lines or for the logo that the person writes next, and what a file of pages has over its first page. */
const UNFINISHED: readonly RegExp[] = [/section ""$/, /si:\]?$/];
const isPages = (text: string): boolean => text.startsWith('pages');

const kindOf = (type: string, group: string, writing: Writing): string => [type, group, writing.insert.replace(/[\p{L}\p{N}_.-]+/gu, 'w'), writing.also?.length ?? 0, writing.also?.[0]?.insert.replace(/[\p{L}\p{N}_.-]+/gu, 'w')].join('|');

function brokenBy([name, whole]: [string, string], tried: Set<string>): string[] {
  const text = `${whole.trimEnd()}\n`;
  const type = text.split(/\s/, 1)[0] ?? '';
  let before: Set<string> | undefined;
  return ASKED.flatMap((asked) => {
    const menu = menuAt(text, text.length, asked);
    return (menu?.items ?? []).flatMap((item) => {
      if (!menu || item.into) return [];
      return [item, ...(item.ways ?? [])].flatMap((writing) => {
        const like = kindOf(type, item.group ?? '', writing);
        if (tried.has(like)) return [];
        tried.add(like);
        before ??= new Set(errorsIn(text));
        const made = finished(text, menu, writing);
        if (isPages(text) || UNFINISHED.some((pattern) => pattern.test(made.trimEnd()))) return [];
        const wrong = errorsIn(made).filter((message) => !before?.has(message));
        return wrong.length === 0 ? [] : [`${name}: ${asked.action ?? asked.query ?? ''} > ${item.group ?? ''} > ${nameOf(item)}: ${wrong[0]}\n${made.slice(-160)}`];
      });
    });
  });
}

describe('what the menu writes', () => {
  it('reads without a new error in every example', () => {
    const tried = new Set<string>();
    expect(exampleTexts().flatMap((example) => brokenBy(example, tried))).toEqual([]);
    expect(tried.size).toBeGreaterThan(200);
  }, 100_000);

  it('reads without a new error in files of format 4', () => {
    const tried = new Set<string>();
    expect(FOUR_TEXTS.flatMap(([name, text]) => brokenBy([name, text], tried))).toEqual([]);
    expect(tried.size).toBeGreaterThan(100);
  }, 100_000);

  it('turns no line of format 4 into one with a new error', () => {
    for (const [name, text] of FOUR_TEXTS) {
      const before = new Set(errorsIn(text));
      for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) {
        const menu = menuAt(text, at, { isManual: true });
        for (const item of menu?.items ?? []) {
          if (!menu || item.group !== menuTexts().groups.four) continue;
          const made = chosen(text, menu, item).text;
          expect(errorsIn(made).filter((message) => !before.has(message)), `${name}: ${nameOf(item)}\n${made}`).toEqual([]);
        }
      }
    }
  }, 60_000);
});
