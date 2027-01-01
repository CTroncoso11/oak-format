import './no-eval.ts';
import type { OakResult } from '@engine/dsl/index';
import { analyze } from '@engine/analysis/analyze';
import { FIRST_LINE as FIRST, textDiagnostic } from '@engine/editable-source';
import { isTooDeep } from '@engine/failure';
import { langFrom } from '@engine/i18n/lang';
import { inOwnLang } from '@engine/i18n/own-lang';
import { serverEs } from '@engine/i18n/es/server';
import { serverTexts } from '@engine/i18n/server';
import type { IconShard } from '@engine/model/icons/shards';
import { MOTION_PRESETS, playedMotion, presetOf, type MotionPreset } from '@engine/motion/index';
import { motionOptionsOf } from '@engine/motion/options';
import { diagramHeader } from '@engine/page';
import { readDiagram, readPages, type LookIssue } from '@engine/read-diagram';
import { heatMoments, heatSpecAt } from '@engine/render/frames';
import { renderDiagram } from '@engine/render/index';
import { PlacingError } from '@engine/render/place-rust';
import { standaloneSvg } from '@engine/standalone-svg';
import { pageTurnOf } from '@engine/scene/page-turn';
import { viewBoxOf } from '@engine/svg';
import { EXPORT_BACKGROUNDS, EXPORT_THEMES, lookClasses, type Look } from '@engine/theme';
import { isPagesInput, type DiagramSpec, type Page } from '@engine/types';
import { css } from 'virtual:oak-theme';
import { ZodError } from 'zod';
import { Pending } from './pending.ts';
import { icons, setSupply } from './platform.ts';
import { DRAW_WORKER, NOT_LOADED, messageOf, workerScope, type Answer, type DrawJob, type Drawing, type FromDraw, type Job, type Need, type Supply, type ToDraw } from './protocol.ts';
import { problemOf, readOak } from './reading.ts';
import { bodiesOf, movesByItself, playableOf, playedOf, programOf } from './programs.ts';
import { cleanXml, isInert } from './safe.ts';
import { hostCss } from './scope-css.ts';
import { TEXTS } from './texts.ts';
import type { OakPlaces, OakProblem } from './types.ts';

type Sheet = Pick<Page, 'id' | 'diagram'>;
type Path = (string | number)[];
type Reading = OakResult & { text: string; lang: Job['lang']; sheets?: Sheets };
type Sheets = { sheets: Sheet[]; notices: LookIssue[] } | { problems: OakProblem[] };

const MAX_PASSES = 5;
const MOST_FAR = 1e7;
const sheetCss = hostCss(css);

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** Where the diagram of a sheet is in the data. */
function pathOf(reading: Reading, sheet: Sheet): Path {
  const pages: unknown = isObject(reading.data) && 'pages' in reading.data ? reading.data.pages : undefined;
  if (!Array.isArray(pages)) return [];
  return ['pages', pages.findIndex((page: unknown) => isObject(page) && 'id' in page && page.id === sheet.id), 'diagram'];
}

/** The paths of the elements with this id. Shapes and comments have ids of their own. */
function pathsWith(id: string, value: unknown, path: Path): Path[] {
  if (!isObject(value)) return [];
  const inside = Object.entries(value).flatMap(([key, child]) => (key === 'shapes' || key === 'comments' ? [] : pathsWith(id, child, [...path, Array.isArray(value) ? Number(key) : key])));
  return 'id' in value && value.id === id ? [path, ...inside] : inside;
}

/** The engine does not say which element repeats the id. Older engines also write this error only in Spanish for some diagrams. */
function repeatedId(reading: Reading, sheet: Sheet, message: string): OakProblem | undefined {
  const id = /"(.*)"/.exec(message)?.[1];
  if (id === undefined) return undefined;
  const text = serverTexts().render.duplicateId(id);
  if (message !== text && message !== serverEs.render.duplicateId(id)) return undefined;
  const [, second = FIRST] = pathsWith(id, sheet.diagram, pathOf(reading, sheet))
    .flatMap((path) => reading.locate(path) ?? [])
    .sort((a, b) => a.line - b.line);
  return problemOf({ ...second, message: text });
}

/** The engine finds the place of an error by its words, so it gets only the text from the sheet on. */
function problemOfError(reading: Reading, error: unknown, sheet?: Sheet): OakProblem {
  const message = isTooDeep(error) ? serverTexts().live.tooDeep : messageOf(error);
  const before = sheet ? (reading.locate(pathOf(reading, sheet))?.line ?? 1) - 1 : 0;
  const { line, ...place } = textDiagnostic(reading.text.split('\n').slice(before).join('\n'), message);
  return (sheet && repeatedId(reading, sheet, message)) ?? problemOf({ ...place, line: line + before, message });
}

/** The issues on their place in the text, without those of the fields that the text itself already complains about. */
function problemsAt(reading: Reading, issues: readonly { path: PropertyKey[]; message: string }[]): OakProblem[] {
  const known = new Set(reading.errors.map(({ path }) => path));
  return issues.flatMap(({ path, message }) => {
    const keys = path.filter((key) => typeof key !== 'symbol');
    return known.has(keys.join('.')) ? [] : [problemOf({ ...(reading.locate(keys) ?? FIRST), message })];
  });
}

/** The diagrams of the text with their final look, and what they leave out; a file with one diagram has one sheet. */
function sheetsOf(reading: Reading): Sheets {
  if (reading.sheets) return reading.sheets;
  const sheets = readSheets(reading);
  // What is said of an icon changes when its file comes, so only a reading that waits for none is kept.
  if (icons.pending().length === 0 && !icons.hasStandIns()) reading.sheets = sheets;
  return sheets;
}

function readSheets(reading: Reading): Sheets {
  const data = inOwnLang(reading.data);
  try {
    if (isPagesInput(data)) {
      const { doc, notices } = readPages(data);
      return { sheets: doc.pages, notices };
    }
    const { spec, notices } = readDiagram(data);
    return { sheets: [{ id: '', diagram: spec }], notices };
  } catch (error) {
    return { problems: error instanceof ZodError ? problemsAt(reading, error.issues) : [problemOfError(reading, error)] };
  }
}

/** What the drawing of a sheet leaves out: its own names, and those of the styles that the pages share. */
function warningsOf(reading: Reading, sheet: Sheet, notices: readonly LookIssue[]): string[] {
  const [, index] = pathOf(reading, sheet);
  const here = notices.filter(({ path }) => path[0] !== 'pages' || path[1] === index);
  return problemsAt(reading, here).map(TEXTS[reading.lang].problem);
}

function fileProblem(reading: Reading, sheet: Sheet, file: string): OakProblem {
  return problemOf({ ...(reading.locate([...pathOf(reading, sheet), 'file']) ?? FIRST), message: TEXTS[reading.lang].filePage(file) });
}

/** The diagram at a moment of its heat map; the last one is the one that it has. */
function atMoment(spec: DiagramSpec, moment: number | undefined): DiagramSpec {
  const found = moment === undefined ? undefined : heatMoments(spec)[moment];
  return found === undefined ? spec : heatSpecAt(spec, found);
}

/** Only real places: they come from who calls. */
const nearOf = (near: OakPlaces | undefined): OakPlaces => Object.fromEntries(Object.entries(near ?? {}).filter(([, box]) => box && [box.x, box.y, box.width, box.height].every((n) => Number.isFinite(n) && Math.abs(n) < MOST_FAR)));

async function render(reading: Reading, sheet: Sheet, moment?: number, near?: OakPlaces): Promise<{ spec: DiagramSpec; rendered: Awaited<ReturnType<typeof renderDiagram>> } | { problem: OakProblem }> {
  if ('file' in sheet.diagram) return { problem: fileProblem(reading, sheet, sheet.diagram.file) };
  try {
    return { spec: sheet.diagram, rendered: await renderDiagram(atMoment(sheet.diagram, moment), { near: nearOf(near) }) };
  } catch (error) {
    // The page does not let WebAssembly run, or its memory ended: nothing is wrong in the text.
    if (error instanceof PlacingError) throw new Error(error.isLoaded ? error.message : NOT_LOADED);
    if (messageOf(error) === NOT_LOADED) throw error;
    return { problem: problemOfError(reading, error, sheet) };
  }
}

/** Everything that is wrong. The drawing knows a few things more, such as a table that does not fit, but it is slow and it stops at the first one. */
async function check(reading: Reading): Promise<OakProblem[]> {
  const { problems } = analyze(reading.text);
  const found = problems.map(problemOf);
  if (problems.some(({ isNotice }) => !isNotice)) return found;
  const read = sheetsOf(reading);
  if ('problems' in read) return [...found, ...read.problems];
  for (const sheet of read.sheets) {
    const out = await render(reading, sheet);
    if ('problem' in out) found.push(out.problem);
  }
  return found;
}

const lookOf = ({ theme, background }: DrawJob): Look => ({
  ...(theme && EXPORT_THEMES.includes(theme) ? { theme } : {}),
  ...(background && EXPORT_BACKGROUNDS.includes(background) ? { background } : {}),
});

/** A name that is not a preset counts as none, like the other options. */
const askedPreset = ({ motion }: DrawJob): MotionPreset | undefined => MOTION_PRESETS.find((preset) => preset === motion?.preset);

async function draw(reading: Reading, job: DrawJob): Promise<Answer> {
  if (reading.errors.length > 0) return { problems: await check(reading) };
  const read = sheetsOf(reading);
  if ('problems' in read) return read;
  const sheet = read.sheets.find(({ id }) => id === job.page) ?? read.sheets[0];
  if (!sheet) return { problems: [] };
  const out = await render(reading, sheet, job.moment, job.near);
  if ('problem' in out) return { problems: [out.problem] };

  const { spec, rendered } = out;
  const play = playableOf(spec);
  const program = programOf(rendered.svg, spec, job);
  const motion = program ? undefined : job.motion && motionOptionsOf(spec, { motion: askedPreset(job), hover: true });
  const moving = motion && playedMotion(rendered.svg, motion);
  const timeline = play && moving?.timeline;
  const look: Look = { ...lookOf(job), animated: motion !== undefined && !presetOf(motion) };
  const svg = program?.svg ?? moving?.svg ?? rendered.svg;
  const round = program?.round ?? (timeline ? { timeline: playedOf(timeline) } : undefined);
  const bodies = bodiesOf(spec, play);
  const { width, height } = viewBoxOf(svg) ?? rendered;
  const turn = pageTurnOf(reading.data);
  const drawing: Drawing = {
    svg: cleanXml(standaloneSvg(svg, look)),
    header: cleanXml(diagramHeader(spec)),
    legend: cleanXml(rendered.legend),
    title: spec.title ?? '',
    page: sheet.id,
    ...(turn ? { turn } : {}),
    width,
    height,
    places: rendered.places ?? {},
    warnings: [...warningsOf(reading, sheet, read.notices), ...(rendered.warnings ?? []), ...(icons.hasStandIns() ? [TEXTS[reading.lang].noIcons] : [])],
    css: sheetCss,
    classes: lookClasses(look),
    animates: spec.animate !== undefined || movesByItself(rendered.svg, spec),
    ...(icons.hasStandIns() ? { hasStandIns: true } : {}),
    ...(play ? { play } : {}),
    ...(round ? { round } : {}),
    ...(bodies ? { bodies } : {}),
  };
  if (![drawing.svg, drawing.header, drawing.legend].every(isInert)) return { problems: [problemOf({ ...FIRST, message: TEXTS[job.lang].unsafe })] };
  return { drawing };
}

/** The last text that was read: a tap, a moment or a theme draws the same one again. */
let lastReading: Reading | undefined;

function readingOf({ text, lang }: Job): Reading {
  if (lastReading?.text !== text || lastReading.lang !== lang) lastReading = { ...readOak(text), text, lang };
  return lastReading;
}

/** Icons are known only once their file is loaded, so the work is done again until nothing is missing. */
async function run(job: Job): Promise<Answer> {
  langFrom(() => job.lang);
  icons.begin();
  const reading = readingOf(job);
  for (let pass = 1; ; pass++) {
    const answer: Answer = job.kind === 'draw' ? await draw(reading, job) : { problems: await check(reading) };
    if (icons.pending().length === 0 || pass === MAX_PASSES) return answer;
    await icons.loadPending();
  }
}

/** Draws one job at a time: the engine keeps the language of the drawing in one place. */
export function createDrawer(supply: Supply): (job: Job) => Promise<Answer> {
  setSupply(supply);
  let last: Promise<unknown> = Promise.resolve();
  return (job) => {
    const answer = last.then(() => run(job));
    last = answer.catch(() => undefined);
    return answer;
  };
}

const scope = workerScope<ToDraw, FromDraw>(DRAW_WORKER);
if (scope) {
  const shards = new Pending<IconShard | undefined>();
  const ask = (id: number, need: Need): void => scope.postMessage({ type: 'need', id, need });
  const answer = createDrawer({
    icons: (shard) => shards.open((id) => ask(id, { need: 'icons', shard })),
  });
  scope.onmessage = ({ data }) => {
    const { id } = data;
    if (data.type === 'icons') shards.settle(id, data.shard);
    else if (data.type === 'failed') shards.fail(id, new Error(data.message));
    else
      answer(data.job).then(
        (out) => scope.postMessage({ type: 'answer', id, answer: out }),
        (error: unknown) => scope.postMessage({ type: 'failed', id, message: messageOf(error) }),
      );
  };
  scope.postMessage({ type: 'ready' });
}
