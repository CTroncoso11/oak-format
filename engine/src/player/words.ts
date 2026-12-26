import { playTexts } from '../i18n/play.js';
import type { CaseResult, PlayableCase } from './programs.js';
import { scoreOf, type StageState } from './stage.js';

/* What a player says of its stage, for every place that has one. */

export interface Verdict {
  isGood: boolean;
  /** "As expected". */
  mark: string;
  /** What it answered and what was expected. */
  detail: string;
}

export function verdictOf({ expect }: PlayableCase, result: CaseResult | undefined): Verdict | undefined {
  if (expect === undefined || result?.isAsExpected === undefined) return undefined;
  const t = playTexts().stage;
  return { isGood: result.isAsExpected, mark: result.isAsExpected ? t.expected : t.notExpected, detail: t.result(result.answer, String(expect)) };
}

export const caseTitle = ({ id, title }: PlayableCase): string => title ?? id;

/** One line that says what goes on. */
export function statusOf({ showing, waiting, results, isAll, playback }: StageState, cases: readonly PlayableCase[], hasTaps: boolean): string {
  const t = playTexts().stage;
  const [next] = waiting;
  if (next !== undefined) return t.waiting(next);
  if (isAll) return t.playing;
  const { good, count } = scoreOf(cases, results);
  if (showing.kind === 'case') {
    const shown = cases.find(({ id }) => id === showing.id);
    const result = results.get(showing.id);
    if (shown && result && !playback?.playing) {
      const verdict = verdictOf(shown, result);
      const own = verdict ? `${verdict.mark}: ${verdict.detail}` : result.answer === undefined ? '' : t.gave(result.answer);
      return [own, ...(count > 1 ? [t.summary(good, count)] : [])].filter(Boolean).join(' · ');
    }
  }
  if (showing.kind === 'tap') return showing.name;
  return hasTaps && !playback?.playing ? t.tapHere : '';
}
