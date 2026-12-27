import { ZodError } from 'zod';
import { analyze } from '../analysis/analyze.js';
import type { Analysis, Fix, Problem } from '../analysis/types.js';
import { parseOak } from '../dsl/index.js';
import { isPagesInput } from '../types.js';
import { readDiagram, readPages } from '../read-diagram.js';
import { renderDiagram } from '../render/index.js';
import { applyFix } from './apply-fix.js';
import type { Random } from './broken-texts.js';

/* What the analysis promises for any text, checked against the reader and the drawing themselves. */

export type FaultRule =
  | 'throws'
  /** Refused today, and the analysis tells no error. */
  | 'missed'
  /** Drawn today, and the analysis tells an error. */
  | 'invented'
  | 'place'
  | 'drawable'
  /** A fix that leaves its problem there. */
  | 'fixStays'
  /** A fix that brings a new error to its line: with a fix of its own, or without any. */
  | 'fixNext'
  | 'fixWorse'
  /** A fix that brings a new error to another line. */
  | 'fixElsewhere';

export interface Fault {
  rule: FaultRule;
  detail: string;
}

function messagesOf(err: unknown): string[] {
  if (err instanceof ZodError) return err.issues.map(({ path, message }) => `${path.map(String).join('.')}: ${message}`);
  return [err instanceof Error ? err.message : String(err)];
}

/** What the reader or the drawing refuses some data with. */
async function refusedData(data: unknown): Promise<string[]> {
  try {
    const specs = isPagesInput(data) ? readPages(data).doc.pages.flatMap(({ diagram }) => ('file' in diagram ? [] : [diagram])) : [readDiagram(data).spec];
    for (const spec of specs) await renderDiagram(spec);
    return [];
  } catch (err) {
    return messagesOf(err);
  }
}

/** The answer without the analysis: what reading and drawing a text says today. */
async function refusedText(text: string): Promise<string[]> {
  const { data, errors } = parseOak(text);
  return errors.length > 0 ? errors.map(({ message }) => message) : refusedData(data);
}

const isWrong = ({ isNotice }: Problem): boolean => !isNotice;
const saidIn = ({ problems }: Analysis): string[] => problems.filter(isWrong).map(({ message }) => message);
const times = (list: readonly string[], message: string): number => list.filter((other) => other === message).length;

function placeFaults(text: string, { problems }: Analysis): Fault[] {
  const lines = text.split(/\r?\n/);
  return problems.flatMap(({ line, col, endCol, message }): Fault[] => {
    const raw = lines[line - 1];
    // A place needs one letter at least, also in an empty line or after its end.
    const isGood = raw !== undefined && col >= 1 && endCol > col && endCol <= Math.max(raw.length, 1) + 1;
    return isGood ? [] : [{ rule: 'place', detail: `${line}:${col}-${endCol} ${message}` }];
  });
}

/** The lines that a fix wrote on, in the text after it. */
function linesOf(fixed: string, { edits }: Fix): Set<number> {
  const lineAt = (offset: number): number => fixed.slice(0, offset).split('\n').length;
  let shift = 0;
  const lines = new Set<number>();
  for (const { from, to, insert } of [...edits].sort((a, b) => a.from - b.from)) {
    const start = from + shift;
    for (let line = lineAt(start); line <= lineAt(start + insert.length); line++) lines.add(line);
    shift += insert.length - (to - from);
  }
  return lines;
}

function fixFaults(text: string, { problems }: Analysis, { message, line: place }: Problem, fix: Fix): Fault[] {
  const fixed = applyFix(text, fix);
  const now = analyze(fixed).problems;
  const messages = (list: readonly Problem[]): string[] => list.map((problem) => problem.message);
  const said = messages(problems);
  const lines = linesOf(fixed, fix);
  const ruleOf = ({ line, fixes }: Problem): FaultRule => (!lines.has(line) ? 'fixElsewhere' : fixes.length > 0 ? 'fixNext' : 'fixWorse');
  const detail = `${message} | ${fix.kind} ${JSON.stringify(fix.edits)}`;
  // Another one can say the same, and be seen only now.
  const isLeft = times(messages(now), message) >= times(said, message) && now.some((problem) => problem.message === message && (problem.line === place || lines.has(problem.line)));
  const fresh = now.find((problem) => isWrong(problem) && !said.includes(problem.message));
  return [
    ...(isLeft ? [{ rule: 'fixStays' as const, detail }] : []),
    ...(fresh ? [{ rule: ruleOf(fresh), detail: `${fresh.line}: ${fresh.message} | ${detail}` }] : []),
  ];
}

/** Some of the fixes, from any of them on: all would take too long. */
function someFixes({ problems }: Analysis, random: Random, max: number): { problem: Problem; fix: Fix }[] {
  const all = problems.flatMap((problem) => problem.fixes.map((fix) => ({ problem, fix })));
  const start = random(Math.max(all.length, 1));
  return [...all.slice(start), ...all.slice(0, start)].slice(0, max);
}

export interface Checked {
  isRefused: boolean;
  /** How many fixes were tried. */
  fixes: number;
  faults: Fault[];
}

export async function checkAnalysis(text: string, random: Random, fixesMax = 4): Promise<Checked> {
  const refused = await refusedText(text);
  const isRefused = refused.length > 0;
  let analysis: Analysis;
  try {
    analysis = analyze(text);
  } catch (err) {
    return { isRefused, fixes: 0, faults: [{ rule: 'throws', detail: messagesOf(err)[0] ?? '' }] };
  }
  const wrong = saidIn(analysis);
  const undrawn = analysis.drawable === undefined ? [] : await refusedData(analysis.drawable);
  const tried = someFixes(analysis, random, fixesMax);
  return {
    isRefused,
    fixes: tried.length,
    faults: [
      ...(isRefused && wrong.length === 0 ? [{ rule: 'missed' as const, detail: refused[0] ?? '' }] : []),
      ...(!isRefused && wrong.length > 0 ? [{ rule: 'invented' as const, detail: wrong[0] ?? '' }] : []),
      ...undrawn.slice(0, 1).map((detail) => ({ rule: 'drawable' as const, detail })),
      ...placeFaults(text, analysis),
      ...tried.flatMap(({ problem, fix }) => fixFaults(text, analysis, problem, fix)),
    ],
  };
}
