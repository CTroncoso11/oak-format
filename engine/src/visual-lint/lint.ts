import { findNodeAtLocation } from 'jsonc-parser';
import { withoutBom } from '../editable-source.js';
import { analyze } from '../analysis/analyze.js';
import { visualLintTexts } from '../i18n/visual-lint.js';
import { isObject, type JsonObject } from '../model/model.js';
import { definitionsOf } from '../model/look/definitions.js';
import { isPagesDoc, pagesOf, viewOf } from '../model/pages.js';
import { parseOak } from '../dsl/index.js';
import { readDiagram } from '../read-diagram.js';
import { renderDiagram, type RenderOptions } from '../render/index.js';
import { sha256 } from '../sha256.js';
import { LineIndex, parseSource } from '../source-map.js';
import type { ExportTheme } from '../theme.js';
import type { DiagramSpec, RenderedDiagram } from '../types.js';
import { Check } from './check.js';
import type { Indexing } from './indexing.js';
import { checkMotion } from './motion/index.js';
import { roundsOf } from './motion/rounds.js';
import { RULE_IDS, ruleInfo, type Limits } from './policy.js';
import { reportOf, type Plan } from './report.js';
import { checkThemes } from './rules/color-rules.js';
import { STILL_RULES } from './rules/index.js';
import { snapshotOf, type SnapshotOptions } from './snapshot.js';
import type { Exception, Pending, Profile, Report, RuleId, Snapshot, SourceSpot } from './types.js';
import type { TextFormat } from '../text-format.js';

/** A drawing that somebody made already, and what it is of. */
export interface FinishedDrawing {
  text: string;
  /** The id of its page; a file without pages has none. */
  page?: string;
  /** How `renderDiagram` made it. */
  options?: RenderOptions;
  rendered: RenderedDiagram;
}

export interface LintOptions {
  profile?: Profile;
  rules?: readonly RuleId[];
  themes?: readonly ExportTheme[];
  /** The widths of the places where it is seen; without them, at its own size. */
  widths?: readonly number[];
  exceptions?: readonly Exception[];
  today?: string;
  limits?: Partial<Limits>;
  uri?: string;
  format?: TextFormat;
  /** The id of the only page to look at. */
  page?: string;
  /** Saves making this drawing again. One of another text, of another page or made with other options is not used. */
  drawn?: FinishedDrawing;
  indexing?: Indexing;
  /** The only rounds of the animation to look at: the id of a case, `initial`, or `tap:<box>`. */
  scenarios?: readonly string[];
  /** Whether who sees it can stop it. */
  hasControls?: boolean;
}

/** One diagram of a file: the whole file, or one of its pages. */
interface Leaf {
  path: (string | number)[];
  spec: DiagramSpec;
  page?: number;
  id?: string;
}

/** What the rules without time say of a snapshot. */
export function checkSnapshot(snapshot: Snapshot, { profile = 'standard', rules = RULE_IDS, indexing, limits, isFirstTheme = true }: Pick<LintOptions, 'profile' | 'rules' | 'indexing' | 'limits'> & { isFirstTheme?: boolean } = {}): Check {
  const check = new Check(snapshot, profile, indexing, limits);
  for (const { id, run, isByTheme } of STILL_RULES) if (rules.includes(id) && (isFirstTheme || isByTheme)) check.run(id, run);
  return check;
}

/** Takes away the faults that the look at all the themes together already tells. */
function leaveOut({ findings, counts }: Check, keys: ReadonlySet<string>): void {
  const kept = findings.filter(({ key, id, measurement }) => {
    if (!keys.has(key)) return true;
    const own = counts[id];
    if (own) own.fail -= typeof measurement.affected === 'number' ? measurement.affected : 1;
    return false;
  });
  findings.splice(0, findings.length, ...kept);
}

type DrawingOptions = Omit<LintOptions, 'page' | 'drawn'> & Pick<SnapshotOptions, 'legend' | 'page'>;

interface Seen {
  theme: ExportTheme;
  width: number | undefined;
  snapshot: Snapshot;
  check: Check;
}

const shotOf = (drawn: RenderedDiagram, spec: DiagramSpec, theme: ExportTheme, width: number | undefined, { page, legend }: DrawingOptions): Snapshot =>
  snapshotOf(drawn, spec, { theme, ...(width === undefined ? {} : { width }), ...(page === undefined ? {} : { page }), ...(legend ? { legend } : {}) });

/** What the rules of time say, in each theme. They look at the drawing at its own size, whatever the widths are. */
function motionChecks(drawn: RenderedDiagram, spec: DiagramSpec, seen: readonly Seen[], options: DrawingOptions): Check[] {
  const { themes = ['light'], widths, profile = 'standard', rules = RULE_IDS, indexing, limits, scenarios, hasControls } = options;
  if (!rules.some((id) => ruleInfo(id).isMotion)) return [];
  // What does not move only needs a snapshot to say so: any one will do.
  const isOther = widths !== undefined && roundsOf(spec, drawn, scenarios).length > 0;
  return themes.flatMap((theme, i) => {
    const still = isOther ? undefined : seen.find((s) => s.theme === theme)?.snapshot;
    return checkMotion(spec, drawn, still ?? shotOf(drawn, spec, theme, undefined, options), { profile, rules, isFirstTheme: i === 0, ...(indexing ? { indexing } : {}), ...(limits ? { limits } : {}), ...(scenarios ? { scenarios } : {}), ...(hasControls === undefined ? {} : { hasControls }) });
  });
}

/** Looks at a drawing already made, in every theme and width. */
export function checkDrawing(drawn: RenderedDiagram, spec: DiagramSpec, options: DrawingOptions = {}): Check[] {
  return lookAt(drawn, spec, options).checks;
}

function lookAt(drawn: RenderedDiagram, spec: DiagramSpec, options: DrawingOptions): { checks: Check[]; seen: Seen[] } {
  const { themes = ['light'], widths, profile = 'standard', rules = RULE_IDS, indexing } = options;
  const seen = themes.flatMap((theme, i) =>
    (widths ?? [undefined]).map((width) => {
      const snapshot = shotOf(drawn, spec, theme, width, options);
      return { theme, width, snapshot, check: checkSnapshot(snapshot, { ...options, isFirstTheme: i === 0 }) };
    }),
  );
  const checks = seen.map(({ check }) => check);
  if (!rules.includes('C04') || new Set(themes).size < 2) return { checks, seen };
  const compared = [...new Set(widths ?? [undefined])].map((width) => {
    const same = seen.filter((s) => s.width === width);
    const causes = new Set<string>();
    const themesCheck = checkThemes(same.map(({ snapshot }) => snapshot), profile, { ...(indexing ? { indexing } : {}), causes });
    for (const { check } of same) leaveOut(check, causes);
    return themesCheck;
  });
  return { checks: [...checks, ...compared], seen };
}

export const revisionOf = (text: string): string => sha256(text);

/** From a path of the data to its place in the text, or the one of the nearest thing that holds it. */
export function locatorOf(text: string, format: TextFormat, uri?: string): (path: readonly (string | number)[]) => SourceSpot | undefined {
  const own = withoutBom(text);
  const by = text.length - own.length;
  const index = new LineIndex(own);
  const source = format === 'oak' ? parseOak(own) : undefined;
  const tree = source ? undefined : parseSource(own).tree;
  return (path) => {
    for (let n = path.length; n > 0; n--) {
      const node = tree && findNodeAtLocation(tree, path.slice(0, n));
      const spot = source ? source.locate(path.slice(0, n)) : node && index.range(node.offset, node.length);
      if (!spot) continue;
      const { line, col, endCol } = spot;
      return { ...(uri === undefined ? {} : { uri }), from: by + index.offsetOf(line - 1, col - 1), to: by + index.offsetOf(line - 1, endCol - 1), line, col, endCol };
    }
    return undefined;
  };
}

/** The path in the file of an element of what can be drawn of it, where what is wrong was taken away and the rest has other places. */
export function writtenPath(path: readonly (string | number)[], drawable: unknown, data: unknown): readonly (string | number)[] | undefined {
  if (drawable === data) return path;
  const out: (string | number)[] = [];
  let [mine, theirs] = [drawable, data];
  for (const key of path) {
    if (Array.isArray(mine) && Array.isArray(theirs) && typeof key === 'number') {
      const item: unknown = mine[key];
      const own = JSON.stringify(item);
      const same = theirs.findIndex((other) => JSON.stringify(other) === own);
      const id = isObject(item) ? item.id : undefined;
      const at = same >= 0 ? same : id === undefined ? -1 : theirs.findIndex((other) => isObject(other) && other.id === id);
      if (at < 0) return out.length > 0 ? out : undefined;
      out.push(at);
      [mine, theirs] = [item, theirs[at]];
    } else if (isObject(mine) && isObject(theirs)) {
      out.push(key);
      [mine, theirs] = [mine[key], theirs[key]];
    } else return out;
  }
  return out;
}

function leavesOf(data: JsonObject, only: string | undefined): Leaf[] {
  if (!isPagesDoc(data)) return [{ path: [], spec: readDiagram(data).spec }];
  return pagesOf(data).flatMap(({ id, index }) => {
    if (only !== undefined && only !== id) return [];
    const view = viewOf(data, id);
    return view?.kind === 'inline' ? [{ path: ['pages', index, 'diagram'], spec: readDiagram(view.doc, definitionsOf(data)).spec, page: index, id }] : [];
  });
}

/** Reads a file, draws it and says all that a person would see wrong. It throws nothing for a file with mistakes: it says that it is incomplete. */
export async function lint(text: string, options: LintOptions = {}): Promise<Report> {
  const { profile = 'standard', rules = RULE_IDS, themes = ['light'], widths, exceptions, today, format = 'oak', uri } = options;
  const { problems, drawable } = analyze(text, format);
  const wrong = problems.filter((p) => !p.isNotice);
  const pending: Pending[] = wrong.length > 0 ? [{ id: 'G01', reason: visualLintTexts().pending.drawable(wrong[0]?.line, wrong[0]?.message ?? ''), count: wrong.length }] : [];
  const spotOf = locatorOf(text, format, uri);
  const data = drawable === undefined ? undefined : format === 'oak' ? parseOak(withoutBom(text)).data : parseSource(withoutBom(text)).data;
  // Read twice, the same file gives other objects: without mistakes the paths are the same ones.
  const locate = (path: readonly (string | number)[]): SourceSpot | undefined => {
    const own = wrong.length === 0 ? path : writtenPath(path, drawable, data);
    return own && spotOf(own);
  };
  const plan: Plan = { profile, revision: revisionOf(text), rules, themes, widths: widths ?? [null], pages: 0, pending, ...(exceptions ? { exceptions } : {}), ...(today === undefined ? {} : { today }), locate };
  if (!isObject(drawable)) return reportOf([], { ...plan, isBroken: true });
  const leaves = leavesOf(drawable, options.page);
  const { page: _only, drawn: made, ...rest } = options;
  const isMade = (id: string | undefined): boolean => made?.text === text && made.page === id && made.options?.editor !== true;
  const checks: Check[] = [];
  for (const { path, spec, page, id } of leaves) {
    const drawn = made && isMade(id) ? made.rendered : await renderDiagram(spec);
    const given = { ...rest, ...(page === undefined ? {} : { page }) };
    const { checks: still, seen } = lookAt(drawn, spec, given);
    const own = [...still, ...motionChecks(drawn, spec, seen, given)];
    // A page says its paths from its own start, and the file from the root.
    for (const check of own) for (const finding of check.findings) finding.paths = finding.paths.map((p) => [...path, ...p]);
    checks.push(...own);
  }
  return reportOf(checks, { ...plan, pages: leaves.length });
}
