import { afterEach, describe, expect, it } from 'vitest';
import { langFrom } from '../i18n/lang.js';
import { checkAnalysis, type FaultRule } from '../test-utils/analysis-faults.js';
import { breakText } from '../test-utils/broken-texts.js';
import { exampleTexts } from '../test-utils/examples.js';
import { randomFrom } from '../test-utils/hostile.js';
import { hiddenLines, manyErrors } from '../test-utils/many-errors.js';
import { SMALL_FILES } from '../test-utils/small-files.js';
import { analyze } from './analyze.js';

/*
 * A robot that writes badly: it breaks good files in all the ways it knows and looks at what the analysis says of each one.
 * More rounds, or others: OAK_ROBOT_ROUNDS=50000 OAK_ROBOT_SEED=7 npx vitest run engine/src/analysis/robot.test.ts
 */

const numberOf = (name: string, usual: number): number => Number(process.env[name] ?? usual);

const ROUNDS = numberOf('OAK_ROBOT_ROUNDS', 1500);
const SEED = numberOf('OAK_ROBOT_SEED', 1);
/** Alone it takes a sixth of this; the rest is for a machine that also runs the other suites. */
const TIME_MAX = 120_000 * Math.max(1, ROUNDS / 1500);

const small = SMALL_FILES.map(([, text]) => text);
// The small ones have each word once, so they are broken more times.
const files = [...small, ...small, ...exampleTexts().map(([, text]) => text)];

/** What never happens. */
const NEVER: readonly FaultRule[] = ['throws', 'missed', 'invented', 'place', 'drawable'];

/** A fix is tried with its own lines before it is shown, and not with the whole file: a few of each hundred show what was behind. */
const FIXES_WRONG_MAX = 0.02;
const FIXES_NEXT_MAX = 0.05;
/** A line that means something else when another one is wrong can hide its own error. */
const HIDDEN_MAX = 0.01;

afterEach(() => langFrom(() => 'es'));

describe('the analysis of texts that a robot breaks', () => {
  it.each(SMALL_FILES)('finds nothing wrong in the small file: %s', (_name, text) => {
    expect(analyze(text).problems).toEqual([]);
  });

  it.each(['es', 'en'] as const)('says the same as the reader and the drawing (%s)', { timeout: TIME_MAX }, async (lang) => {
    langFrom(() => lang);
    const random = randomFrom(SEED + (lang === 'en' ? 1 : 0));
    const counts = new Map<FaultRule, number>();
    let refused = 0;
    let fixes = 0;
    for (let round = 0; round < ROUNDS / 2; round++) {
      const { how, text } = breakText(files[random(files.length)] ?? '', { random, others: files });
      const checked = await checkAnalysis(text, random);
      expect(checked.faults.filter(({ rule }) => NEVER.includes(rule)), `${how}\n${text}`).toEqual([]);
      if (checked.isRefused) refused++;
      fixes += checked.fixes;
      for (const { rule } of checked.faults) counts.set(rule, (counts.get(rule) ?? 0) + 1);
    }
    const count = (rule: FaultRule): number => counts.get(rule) ?? 0;
    expect(refused).toBeGreaterThan(ROUNDS / 4);
    expect((count('fixStays') + count('fixWorse') + count('fixElsewhere')) / fixes).toBeLessThan(FIXES_WRONG_MAX);
    expect(count('fixNext') / fixes).toBeLessThan(FIXES_NEXT_MAX);
  });

  it('tells three errors in three lines, all of them', { timeout: TIME_MAX }, () => {
    const random = randomFrom(SEED);
    const texts = Array.from({ length: ROUNDS / 3 }, () => manyErrors(files[random(files.length)] ?? '', 3, random)).flatMap((many) => many ?? []);
    const hidden = texts.filter((many) => hiddenLines(many).length > 0);
    expect(texts.length).toBeGreaterThan(ROUNDS / 4);
    expect(hidden.length / texts.length, JSON.stringify(hidden, undefined, 2)).toBeLessThanOrEqual(HIDDEN_MAX);
  });
});
