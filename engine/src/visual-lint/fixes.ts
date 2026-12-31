import { applyEdits, modify } from 'jsonc-parser';
import type { TextEdit } from '../analysis/types.js';
import { parseOak, toOak } from '../dsl/index.js';
import { tokenize } from '../dsl/lexer.js';
import { withoutBom } from '../editable-source.js';
import { isObject, type Json, type JsonObject } from '../model/model.js';
import { getAt, joinPath, objectAt, patchAt } from '../model/path.js';
import { sha256 } from '../sha256.js';
import { parseSource } from '../source-map.js';
import { lint, revisionOf, type LintOptions } from './lint.js';
import { RANK } from './policy.js';
import type { Finding, Patch, Report } from './types.js';
import type { TextFormat } from '../text-format.js';

/*
 * Changes of the text that leave fewer things wrong. Each one is tried on a copy, read again and looked at with the same rules: it stays
 * only when the diagram says the same and nothing serious is new. The automatic drawing already does its best, so what is left here is
 * what the file itself says: lines and pieces placed by hand, colours and sizes.
 */

export interface FixOptions extends LintOptions {
  /** The keys of the findings to put right; all of them without this. */
  findings?: readonly string[];
  /** A line that a person placed by hand stays as it is. It is `true` when it is not said. */
  preserveManualRoutes?: boolean;
  /** How many different drawings it can try in all. */
  maxCandidates?: number;
  /** How long the search can last, for who has a person waiting. Without it the clock is never read, so the same text always gives the same fix. */
  limitMs?: number;
  /** The clock of `limitMs`, in milliseconds. */
  now?: () => number;
  /** What `lint` said of this same text with these same options, to not look at it twice. One of another text is not used. */
  first?: Report;
}

/** `budget`: it tried as many drawings as it can. `time`: it got to `limitMs`. */
export type LeftReason = 'manual' | 'no-way' | 'not-supported' | 'budget' | 'time';

export interface FixResult {
  /** The revision of the text that it started from. */
  revision: string;
  /** Missing when nothing gets better. */
  patch?: Patch;
  /** The text with the patch; the same one without it. */
  text: string;
  before: Report;
  after: Report;
  /** The names of the elements that change. */
  changed: string[];
  /** What stays wrong, by key, and why. */
  left: { key: string; reason: LeftReason }[];
}

/** The text changed after the patch was made. */
export class StalePatchError extends Error {}

const ROUNDS = 5;
const MOST_CANDIDATES = 64;
/** How many of the ones that work are compared for a finding. */
const ENOUGH = 3;
/** With a limit of time, a finding has at least this part of it: with less, none of a long list would get to the change that works. */
const LEAST_SHARE = 1 / 8;

/** A change of some elements: what each one says now, by its path. */
interface Candidate {
  changes: { path: string; set: JsonObject | Record<string, undefined> }[];
}

/* ---------- What can be tried ---------- */

const SIDES = ['left', 'right', 'top', 'bottom'] as const;
const LINE_RULES = new Set(['G03', 'R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'R11']);
const TEXT_RULES = new Set(['G04', 'G05', 'R04', 'R08', 'R09', 'R10']);
/** The kinds whose lines can have a way of their own. */
const WITH_WAYS = new Set(['flow', 'architecture', 'state', 'er', 'class']);
const WAY = ['via', 'exit', 'enter', 'labelAt'] as const;
const FONT = { least: 8, most: 48 };

interface Target {
  path: string;
  data: JsonObject;
  /** The path of the diagram that holds it: '' or the one of its page. */
  root: string;
}

const isLine = ({ data }: Target): boolean => typeof data.from === 'string' && typeof data.to === 'string';
const isManual = ({ data }: Target): boolean => WAY.some((key) => data[key] !== undefined);

function targetsOf(finding: Finding, data: JsonObject): Target[] {
  return finding.paths.flatMap((keys) => {
    const path = joinPath(...keys);
    const own = path === '' ? undefined : objectAt(data, path);
    return own ? [{ path, data: own, root: keys[0] === 'pages' ? joinPath(...keys.slice(0, 3)) : '' }] : [];
  });
}

const without = (...keys: string[]): Record<string, undefined> => Object.fromEntries(keys.map((key) => [key, undefined]));

function* lineCandidates(finding: Finding, line: Target): Generator<Candidate> {
  const one = (set: Candidate['changes'][number]['set']): Candidate => ({ changes: [{ path: line.path, set }] });
  const said = WAY.filter((key) => line.data[key] !== undefined);
  if (TEXT_RULES.has(finding.id)) {
    if (line.data.labelAt !== undefined) yield one(without('labelAt'));
    if (line.data.label !== undefined) for (const labelAt of [0.5, 0.33, 0.67, 0.25, 0.75]) if (labelAt !== line.data.labelAt) yield one({ labelAt });
  }
  if (!LINE_RULES.has(finding.id)) return;
  const way = said.filter((key) => key !== 'labelAt');
  if (way.length > 0) yield one(without(...way));
  if (said.length > way.length && way.length > 0) yield one(without(...said));
  if (way.includes('via') && way.length > 1) yield one(without('via'));
  for (const exit of SIDES) for (const enter of SIDES) if (exit !== line.data.exit || enter !== line.data.enter || way.includes('via')) yield one({ exit, enter, ...(way.includes('via') ? { via: [] } : {}) });
}

/** The place of a piece that was put by hand, moved. */
function moved(target: Target, data: JsonObject, [dx, dy]: readonly [number, number]): Candidate[] {
  const { id } = target.data;
  const path = typeof id === 'string' ? joinPath(target.root, 'positions') : '';
  const places = path === '' ? undefined : objectAt(data, path);
  const at = places && typeof id === 'string' && Object.hasOwn(places, id) ? places[id] : undefined;
  if (!isObject(at) || typeof at.x !== 'number' || typeof at.y !== 'number' || typeof id !== 'string') return [];
  const away = (v: number): number => Math.sign(v) * Math.ceil(Math.abs(v));
  return [{ changes: [{ path: `${path}.${id}`, set: { x: at.x + away(dx), y: at.y + away(dy) } }] }];
}

const COLOR_KEYS: Readonly<Record<string, (target: Target) => string>> = {
  'text-color': (t) => (isLine(t) ? 'color' : 'textColor'),
  'line-color': (t) => (isLine(t) ? 'color' : 'stroke'),
  'fill-color': () => 'fill',
};

function* candidatesOf(finding: Finding, targets: readonly Target[], data: JsonObject, keepsManual: boolean): Generator<Candidate> {
  for (const { kind, candidate } of finding.suggestions) {
    const colorKey = Object.hasOwn(COLOR_KEYS, kind) ? COLOR_KEYS[kind] : undefined;
    if (colorKey && typeof candidate === 'string') yield { changes: targets.map((t) => ({ path: t.path, set: { [colorKey(t)]: candidate } })) };
    if (kind === 'font-size' && typeof candidate === 'number' && targets.every((t) => !isLine(t))) {
      const fontSize = Math.min(FONT.most, Math.max(FONT.least, Math.ceil(candidate)));
      yield { changes: targets.map(({ path }) => ({ path, set: { fontSize } })) };
    }
    if (kind === 'widen' && typeof candidate === 'number') for (const t of targets) if (!isLine(t)) yield { changes: [{ path: t.path, set: { [t.data.width === undefined ? 'w' : 'width']: Math.ceil(candidate) } }] };
    if (kind === 'move' && Array.isArray(candidate)) {
      const [first, second] = targets;
      if (first) yield* moved(first, data, candidate);
      if (second) yield* moved(second, data, [-candidate[0], -candidate[1]]);
    }
  }
  for (const target of targets) {
    const type = target.root === '' ? data.type : objectAt(data, target.root)?.type;
    if (isLine(target) && typeof type === 'string' && WITH_WAYS.has(type) && !(keepsManual && isManual(target))) yield* lineCandidates(finding, target);
  }
}

/* ---------- How it is written ---------- */

const dataOf = (text: string, format: TextFormat): unknown => (format === 'oak' ? parseOak(text).data : parseSource(text).data);

/** A value with its keys in order, to know whether two say the same. */
const said = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) => (isObject(v) ? Object.fromEntries(Object.entries(v).filter(([, own]) => own !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/** The least text to change to go from one to the other. */
function editBetween(before: string, after: string, at = 0): TextEdit | undefined {
  if (before === after) return undefined;
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) start++;
  let end = 0;
  while (end < most - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return { from: at + start, to: at + before.length - end, insert: after.slice(start, after.length - end) };
}

const applied = (text: string, edits: readonly TextEdit[]): string => [...edits].sort((a, b) => b.from - a.from).reduce((out, { from, to, insert }) => out.slice(0, from) + insert + out.slice(to), text);

const keysOf = (path: string): (string | number)[] => path.split('.').map((key) => (/^\d+$/.test(key) ? Number(key) : key));
/** The line of an element that has its place apart is the one of the element. */
const writtenAt = (path: string, data: JsonObject): string => {
  const keys = path.split('.');
  const id = keys.at(-1);
  if (keys.at(-2) !== 'positions' || id === undefined) return path;
  const root = keys.slice(0, -2).join('.');
  const holder = root === '' ? data : objectAt(data, root);
  const find = (value: Json | undefined, at: string): string | undefined => {
    if (Array.isArray(value)) return value.map((v, i) => find(v, joinPath(at, i))).find((p) => p !== undefined);
    if (!isObject(value)) return undefined;
    if (value.id === id) return at;
    return Object.entries(value).filter(([key]) => key !== 'positions').map(([key, v]) => find(v, joinPath(at, key))).find((p) => p !== undefined);
  };
  return find(holder, root) ?? path;
};

interface Attribute {
  key: string;
  start: number;
  end: number;
}

/** The attributes of the last brackets of a line, each one with its value. */
function attributesOf(line: string): { list: Attribute[]; close: number } | undefined {
  const { tokens } = tokenize(line);
  let close = tokens.length - 1;
  while (close >= 0 && !(tokens[close]?.kind === 'punct' && tokens[close]?.value === ']')) close--;
  let depth = 0;
  let open = close;
  for (; open >= 0; open--) {
    const { kind, value } = tokens[open] ?? {};
    if (kind === 'punct' && value === ']') depth++;
    if (kind === 'punct' && value === '[' && --depth === 0) break;
  }
  if (close < 0 || open < 0) return undefined;
  const list: Attribute[] = [];
  let from = open + 1;
  depth = 0;
  for (let i = open + 1; i <= close; i++) {
    const { kind, value } = tokens[i] ?? {};
    if (kind === 'punct' && value !== undefined && '[{'.includes(value)) depth++;
    const isEnd = i === close || (kind === 'punct' && value === ',' && depth === 0);
    if (kind === 'punct' && value !== undefined && ']}'.includes(value)) depth--;
    const [first, last] = [tokens[from], tokens[i - 1]];
    if (!isEnd) continue;
    if (first && last && i > from) list.push({ key: first.value, start: first.start, end: last.end });
    from = i + 1;
  }
  return { list, close: tokens[close]?.start ?? line.length };
}

/** The line as its author wrote it, with only the attributes that say another thing in `fresh`; undefined when the change is not of attributes. */
function patched(line: string, fresh: string): string | undefined {
  const [own, next] = [attributesOf(line), attributesOf(fresh)];
  if (!own || !next || own.list.length === 0) return undefined;
  const textOf = (source: string, { start, end }: Attribute): string => source.slice(start, end);
  const kept = own.list.flatMap((a) => {
    const same = next.list.find((b) => b.key === a.key);
    return same ? [said(dataOfAttribute(textOf(line, a))) === said(dataOfAttribute(textOf(fresh, same))) ? textOf(line, a) : textOf(fresh, same)] : [];
  });
  const added = next.list.filter((b) => !own.list.some((a) => a.key === b.key)).map((b) => textOf(fresh, b));
  const first = own.list[0];
  const all = [...kept, ...added];
  if (!first || all.length === 0) return undefined;
  return line.slice(0, first.start) + all.join(', ') + line.slice(own.close);
}

/** The words of an attribute, without how they are spaced or quoted. */
const dataOfAttribute = (text: string): string[] => tokenize(`[${text}]`).tokens.map(({ value }) => value);

/** The edits that make an Oak text say `data`, where only the elements of `paths` changed: their lines are written again and the rest stays as it is. */
function oakEdits(text: string, data: JsonObject, paths: readonly string[], keepsWords: boolean): TextEdit[] | undefined {
  const [old, fresh] = [parseOak(text), toOak(data)];
  const read = parseOak(fresh);
  const [oldLines, newLines] = [text.split('\n'), fresh.split('\n')];
  const lineIn = (source: typeof old, path: string): number | undefined => source.locate(keysOf(path))?.line;
  const starts = oldLines.reduce<number[]>((all, line) => [...all, (all.at(-1) ?? 0) + line.length + 1], [0]);
  const edits: TextEdit[] = [];
  for (const line of new Set(paths.map((path) => lineIn(old, writtenAt(path, data))))) {
    const raw = line === undefined ? undefined : oldLines[line - 1];
    if (line === undefined || raw === undefined) return undefined;
    // A chain of arrows says several connections in one line: all of them are written again.
    const together = paths.map((path) => writtenAt(path, data)).filter((path) => lineIn(old, path) === line);
    const list = together[0]?.split('.').slice(0, -1).join('.') ?? '';
    const beside = getAt(data, list);
    const mates = Array.isArray(beside) ? beside.map((_, i) => joinPath(list, i)).filter((path) => lineIn(old, path) === line) : [];
    const lines = [...new Set((mates.length > 0 ? mates : together).map((path) => lineIn(read, path)))].map((n) => (n === undefined ? undefined : newLines[n - 1]?.trim()));
    if (lines.some((l) => l === undefined)) return undefined;
    const indent = /^\s*/.exec(raw)?.[0] ?? '';
    const { end } = tokenize(raw);
    const code = raw.slice(0, end).trimEnd();
    const [only = ''] = lines;
    const kept = keepsWords && lines.length === 1 ? patched(code, only) : undefined;
    const edit = editBetween(code, kept ?? lines.map((l) => indent + l).join('\n'), starts[line - 1]);
    if (edit) edits.push(edit);
  }
  return edits;
}

function jsonEdits(text: string, data: JsonObject, paths: readonly string[]): TextEdit[] {
  const [step] = [/^( +|\t)"/m.exec(text)?.[1] ?? '  '];
  let out = text;
  for (const path of paths) {
    const [old, now] = [dataOf(out, 'json'), objectAt(data, path)];
    const before = isObject(old) ? objectAt(old, path) : undefined;
    for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(now ?? {})])) {
      if (said(before?.[key]) === said(now?.[key])) continue;
      out = applyEdits(out, modify(out, [...keysOf(path), key], now?.[key], { formattingOptions: { insertSpaces: step !== '\t', tabSize: step.length } }));
    }
  }
  const edit = editBetween(text, out);
  return edit ? [edit] : [];
}

/** The edits, only when the text that they leave says exactly `data`. */
function writeEdits(text: string, format: TextFormat, data: JsonObject, paths: readonly string[]): TextEdit[] | undefined {
  const isRight = (edits: TextEdit[] | undefined): edits is TextEdit[] => edits !== undefined && said(dataOf(applied(text, edits), format)) === said(data);
  if (format === 'json') return [jsonEdits(text, data, paths)].find(isRight);
  // First as the author wrote it; what cannot be said so, as Oak writes it.
  const kept = oakEdits(text, data, paths, true);
  return isRight(kept) ? kept : [oakEdits(text, data, paths, false)].find(isRight);
}

/* ---------- Which one is better ---------- */

type Quality = readonly number[];

/** How far a finding is from what was asked, from 0 to 1 for each one. */
function shortfall({ measurement: { value, threshold } }: Finding): number {
  if (value === null || threshold === null) return 1;
  return Math.min(1, Math.abs(value - threshold) / Math.max(1, Math.abs(threshold)));
}

function qualityOf(report: Report): Quality {
  const active = report.findings.filter((f) => !f.suppressed);
  const count = (rank: number): number => active.filter((f) => RANK[f.severity] === rank).length;
  return [active.filter((f) => f.blocking).length, count(3), count(2), count(1), Math.round(active.reduce((sum, f) => sum + shortfall(f), 0) * 1000) / 1000];
}

const compare = (a: Quality, b: Quality): number => a.map((v, i) => v - (b[i] ?? 0)).find((d) => d !== 0) ?? 0;

const unmeasured = ({ pending }: Report): number => pending.reduce((sum, { count }) => sum + count, 0);
const keysIn = ({ findings }: Report, least = 0): Set<string> => new Set(findings.filter((f) => !f.suppressed && RANK[f.severity] >= least).map((f) => f.key));

/** Whether a change can stay: it puts the finding right, it measures as much as before and it brings nothing serious. */
function isAllowed(next: Report, now: Report, target: string): boolean {
  if (next.pending.some(({ id }) => id === 'G01') || unmeasured(next) > unmeasured(now) || (now.valid && !next.valid)) return false;
  const [had, has] = [keysIn(now), keysIn(next, RANK.high)];
  return !keysIn(next).has(target) && [...has].every((key) => had.has(key)) && compare(qualityOf(next), qualityOf(now)) < 0;
}

/* ---------- The search ---------- */

interface State {
  data: JsonObject;
  paths: string[];
  edits: TextEdit[];
  report: Report;
}

/** Looks for changes of the text that leave fewer things wrong. It only proposes: the text given stays as it is. */
export async function fixDiagram(text: string, options: FixOptions = {}): Promise<FixResult> {
  const { findings: asked, preserveManualRoutes: keepsManual = true, maxCandidates = MOST_CANDIDATES, limitMs, now = () => performance.now(), first, ...rest } = options;
  const format: TextFormat = rest.format ?? 'oak';
  const own = withoutBom(text);
  const before = first && first.revision === revisionOf(own) ? first : await lint(own, rest);
  const revision = revisionOf(text);
  const start = dataOf(own, format);
  const isAsked = (f: Finding): boolean => !f.suppressed && (asked === undefined || asked.includes(f.key));
  const same: FixResult = { revision, text, before, after: before, changed: [], left: [] };
  if (!isObject(start) || !before.valid || before.pending.some(({ id }) => id === 'G01')) return { ...same, left: before.findings.filter(isAsked).map(({ key }) => ({ key, reason: 'not-supported' })) };

  let state: State = { data: start, paths: [], edits: [], report: before };
  let tries = 0;
  const end = limitMs === undefined ? undefined : now() + limitMs;
  /** Why the search cannot go on, if it cannot. */
  const stopped = (): LeftReason | undefined => (tries >= maxCandidates ? 'budget' : end !== undefined && now() >= end ? 'time' : undefined);
  /** When the turn of a finding ends: one without a way out would take all the time of those that wait after it. */
  const turnEnd = (waiting: number): number | undefined => {
    if (end === undefined || limitMs === undefined) return undefined;
    const at = now();
    return at + Math.max((end - at) / waiting, limitMs * LEAST_SHARE);
  };
  const reasons = new Map<string, LeftReason>();
  const seen = new Set([said(start)]);

  /** The state with the best change for this finding, or nothing. `until` is when its turn ends. */
  const better = async (finding: Finding, until = Number.POSITIVE_INFINITY): Promise<State | undefined> => {
    const targets = targetsOf(finding, state.data);
    let best: State | undefined;
    let [good, offered] = [0, 0];
    for (const { changes } of candidatesOf(finding, targets, state.data, keepsManual)) {
      offered++;
      const stop = stopped() ?? (end !== undefined && now() >= until ? 'time' : undefined);
      if (stop) {
        if (!best) reasons.set(finding.key, stop);
        return best;
      }
      const data = changes.reduce((doc, { path, set }) => patchAt(doc, path, set), state.data);
      const id = said(data);
      if (seen.has(id)) continue;
      seen.add(id);
      const paths = [...new Set([...state.paths, ...changes.map(({ path }) => path)])];
      const edits = writeEdits(own, format, data, paths);
      if (!edits) continue;
      tries++;
      const report = await lint(applied(own, edits), rest);
      if (!isAllowed(report, state.report, finding.key) || (best && compare(qualityOf(report), qualityOf(best.report)) >= 0)) continue;
      best = { data, paths, edits, report };
      if (++good >= ENOUGH || report.findings.length === 0) break;
    }
    if (!best) reasons.set(finding.key, offered > 0 ? 'no-way' : keepsManual && targets.some((t) => isLine(t) && isManual(t)) ? 'manual' : 'not-supported');
    return best;
  };

  for (let n = 0; n < ROUNDS; n++) {
    let isBetter = false;
    const round = state.report.findings.filter(isAsked);
    for (const [i, { key }] of round.entries()) {
      const finding = state.report.findings.find((f) => f.key === key);
      const next = finding && (await better(finding, turnEnd(round.length - i)));
      if (!next) continue;
      state = next;
      isBetter = true;
    }
    if (!isBetter || stopped()) break;
  }

  const unseen = stopped() ?? 'budget';
  const left = state.report.findings.filter(isAsked).map(({ key }) => ({ key, reason: reasons.get(key) ?? unseen }));
  if (state.edits.length === 0) return { ...same, left };
  const by = text.length - own.length;
  const edits = state.edits.map(({ from, to, insert }) => ({ from: from + by, to: to + by, insert })).sort((a, b) => a.from - b.from);
  const still = keysIn(state.report);
  const gone = [...keysIn(before)].filter((key) => !still.has(key));
  const changed = [...new Set(state.paths.map((path) => nameAt(state.data, path)))];
  return { revision, patch: { id: sha256(revision + JSON.stringify(edits)).slice(0, 12), revision, edits, findings: gone }, text: applied(text, edits), before, after: state.report, changed, left };
}

function nameAt(data: JsonObject, path: string): string {
  const own = objectAt(data, path);
  if (own && typeof own.from === 'string' && typeof own.to === 'string') return `${own.from} -> ${own.to}`;
  return typeof own?.id === 'string' ? own.id : (path.split('.').at(-1) ?? path);
}

/** The text with the patch. It throws `StalePatchError` when the text is not the one that the patch was made for. */
export function applyPatch(text: string, patch: Patch): string {
  if (revisionOf(text) !== patch.revision) throw new StalePatchError('The text changed after the patch was made.');
  return applied(text, patch.edits);
}
