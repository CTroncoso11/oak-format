import { ZodError, type z } from 'zod';
import { dslTexts } from './i18n/dsl.js';
import { lookTexts } from './i18n/look.js';
import { NESTING_MAX } from './model/limits.js';
import { isObject, type Json, type JsonObject } from './model/model.js';
import { isTooDeep } from './model/read-json.js';
import { ALL_DEFINITION_KEYS, DATA_KEYS, DEFINITION_KEYS, SCENE_KEYS, definitionsIn, definitionsOf, formatOf, readsLook, type DefinitionKey } from './model/look/definitions.js';
import { expandFour } from './model/four/expand.js';
import { otherNotices } from './model/four/notices.js';
import { partsProblems } from './model/four/parts.js';
import { writtenPath } from './model/four/places.js';
import { STATE_TRANSITIONS } from './model/four/types.js';
import { boxesIn, inlinePages, lookElements } from './model/look/elements.js';
import { DEFINITION_LIMITS } from './model/look/limits.js';
import { formatIssue, lookIssues, type LookIssue } from './model/look/names.js';
import { withoutData } from './model/look/newer.js';
import { DRAWN_KEYS, resolveLook } from './model/look/resolve.js';
import { dressPieces, newKeysOf } from './model/look/pieces.js';
import { FORMAT_FIVE, FORMAT_FOUR, FORMAT_SIX } from './model/look/rules.js';
import { TITLE_KEYS, isNameRef, lookKeys, valueProblem } from './model/look/table.js';
import { pageTransitionProblem } from './model/scene/rules.js';
import { pathText } from './path-text.js';
import { sizeNotices } from './render/drawing-size.js';
import { BodiesSchema, DatasetsSchema } from './specs/data.js';
import { EffectsSchema, PackagesSchema, TemplatesSchema, TransitionsSchema, ValuesSchema } from './specs/four.js';
import { ColorsSchema, FORMAT_DATA, IconsSchema, MotionsSchema, PacketsSchema, StylesSchema, type Definitions } from './specs/look.js';
import { DiagramSpecSchema, IconSchema, PagesSpecSchema, isPagesInput, type DiagramSpec, type PagesSpec } from './types.js';

export type { LookIssue };

export interface ReadDiagram {
  spec: DiagramSpec;
  /** What the drawing leaves out: names that do not exist, things that need a `format` the file does not have. */
  notices: LookIssue[];
}

export type Issue = ZodError['issues'][number];

/** A document after reading it: `issues` stop the drawing, `notices` do not. */
export interface Reading<T> {
  value?: T;
  issues: Issue[];
  notices: LookIssue[];
}

const asIssue = ({ path, message }: LookIssue): Issue => ({ code: 'custom', path, message });
const refused = (issue: LookIssue): Reading<never> => ({ issues: [asIssue(issue)], notices: [] });

const tooDeep = (raw: unknown): Reading<never> | undefined => (isTooDeep(raw) ? refused({ path: [], message: dslTexts().source.tooDeep(NESTING_MAX) }) : undefined);

function readingOf<T>(parsed: { success: true; data: T } | { success: false; error: ZodError }, before: Issue[] = [], notices: LookIssue[] = []): Reading<T> {
  return parsed.success ? { value: parsed.data, issues: before, notices } : { issues: [...before, ...parsed.error.issues], notices };
}

const DEFINITIONS = {
  colors: ColorsSchema,
  styles: StylesSchema,
  motions: MotionsSchema,
  packets: PacketsSchema,
  icons: IconsSchema,
  datasets: DatasetsSchema,
  bodies: BodiesSchema,
  values: ValuesSchema,
  templates: TemplatesSchema,
  transitions: TransitionsSchema,
  effects: EffectsSchema,
  packages: PackagesSchema,
} satisfies Record<DefinitionKey, z.ZodType>;

const keysOf = (format: number): readonly DefinitionKey[] => (format >= FORMAT_FOUR ? ALL_DEFINITION_KEYS : format >= FORMAT_DATA ? [...DEFINITION_KEYS, ...DATA_KEYS] : DEFINITION_KEYS);

const issuesAt = (at: LookIssue['path'], schema: z.ZodType, value: unknown): Issue[] => schema.optional().safeParse(value).error?.issues.map((issue) => ({ ...issue, path: [...at, ...issue.path] })) ?? [];

/** The `transitions` of a state are its connections. */
const isDefinition = (owner: JsonObject, key: DefinitionKey): boolean => key !== 'transitions' || !(owner.type === 'state' || Array.isArray(owner[key]));

function definitionIssues(owner: JsonObject, format: number, at: LookIssue['path'] = []): Issue[] {
  const found = keysOf(format).flatMap((key) => (isDefinition(owner, key) ? issuesAt([...at, key], DEFINITIONS[key], owner[key]) : []));
  if (format < FORMAT_FOUR) return found;
  const fields = [...fourFieldIssues(owner, format), ...(format < FORMAT_FIVE ? [] : fiveFieldIssues(owner))];
  return [...found, ...fields.map((issue) => asIssue({ ...issue, path: [...at, ...issue.path] }))];
}

/** The looks written on the pieces, which the schema of each type does not know. */
function fiveFieldIssues(owner: JsonObject): LookIssue[] {
  const isState = owner.type === 'state';
  const items = [
    ...lookElements(owner).map(({ role, element, path }) => ({ element, path, keys: newKeysOf(role) })),
    ...dressPieces(owner).map(({ role, element, path }) => ({ element, path, keys: isState ? [...TITLE_KEYS] : ['class', ...lookKeys(role)] })),
  ];
  return items.flatMap(({ element, path, keys }) =>
    keys.flatMap((key) => {
      const value = element[key];
      if (value === undefined) return [];
      const message = typeof value === 'boolean' ? lookTexts().paint : valueProblem(key, value);
      return message === undefined ? [] : [{ path: [...path, key], message }];
    }),
  );
}

/** The fields of `format 4` that are not definitions. A file of before can say something else with these words. */
function fourFieldIssues(owner: JsonObject, format: number): LookIssue[] {
  const turn = pageTransitionProblem(owner.pageTransition);
  return [
    ...(turn === undefined ? [] : [{ path: ['pageTransition'], message: turn }]),
    ...(format < FORMAT_SIX ? [] : boxesIn(owner).flatMap(({ element: { parts }, path }) => (parts === undefined ? [] : partsProblems(parts, false).map(({ path: at, message }) => ({ path: [...path, 'parts', ...at], message }))))),
    ...boxesIn(owner).flatMap(({ element: { as }, path }) => (as === undefined || isNameRef(as) ? [] : [{ path: [...path, 'as'], message: lookTexts().badName(typeof as === 'string' ? as : '') }])),
  ];
}

/** A packet is drawn without an icon that nobody has. `lookIssues` does not know the catalogue, which loads packages. */
const packetIconNotices = (owner: JsonObject, at: LookIssue['path'] = []): LookIssue[] =>
  Object.entries(definitionsIn(owner).packets ?? {}).flatMap(([name, { icon }]) => issuesAt([], IconSchema, icon).map(({ message }) => ({ path: [...at, 'packets', name, 'icon'], message })));

/** What the schema reads. The copy is a new key for what `resolveLook` remembers: a caller may change its own object between two readings. */
function looked(diagram: JsonObject, shared?: Definitions): JsonObject {
  const format = formatOf(diagram, shared);
  return { ...resolveLook({ ...(format < FORMAT_DATA ? withoutData(diagram) : diagram) }, shared), format };
}

/** A diagram that does not read a look: what it calls `motions`, `packets` or `icons` does nothing, as before they existed. */
function plain(raw: JsonObject): JsonObject {
  const diagram = withoutData(raw);
  const idle = [...SCENE_KEYS, 'palette', STATE_TRANSITIONS, ...DRAWN_KEYS] as const;
  if (idle.every((key) => diagram[key] === undefined)) return diagram;
  const out = { ...diagram };
  for (const key of idle) delete out[key];
  return out;
}

const placeOf = (path: readonly PropertyKey[]): string => path.map(String).join('\0');

/** Both, each thing once: `lookIssues` already tells the names of `format 4`. */
function noticesOf(raw: JsonObject, shared?: Definitions): LookIssue[] {
  const found = lookIssues(raw, shared);
  const idOf = ({ path, message }: LookIssue): string => `${placeOf(path)}\n${message}`;
  const told = new Set(found.map(idOf));
  return [...found, ...otherNotices(raw, shared).filter((notice) => !told.has(idOf(notice)))];
}

/** What the schema says of the document that it reads, in the place where the person wrote it. */
const inWritten = (issues: readonly Issue[], raw: JsonObject, shared?: Definitions): Issue[] =>
  issues.map((issue) => ({ ...issue, path: writtenPath(raw, expandFour(raw, shared), issue.path.filter((key) => typeof key !== 'symbol')) }));

/** Adds what is said of the size of a drawing that can be made. */
function sized<T>(reading: Reading<T>, hasNotices: boolean, noticesIn: (value: T) => LookIssue[]): Reading<T> {
  if (!hasNotices || reading.value === undefined || reading.issues.length > 0) return reading;
  const found = noticesIn(reading.value);
  return found.length === 0 ? reading : { ...reading, notices: [...reading.notices, ...found] };
}

const inspectDiagram = (raw: unknown, shared?: Definitions, hasNotices = true): Reading<DiagramSpec> => sized(readingOfDiagram(raw, shared, hasNotices), hasNotices, (spec) => sizeNotices(spec));

const inspectPages = (raw: unknown, hasNotices = true): Reading<PagesSpec> =>
  sized(readingOfPages(raw, hasNotices), hasNotices, ({ pages }) =>
    pages.flatMap(({ diagram }, i) => ('file' in diagram ? [] : sizeNotices(diagram).map((notice) => ({ ...notice, path: ['pages', i, 'diagram', ...notice.path] })))),
  );

function readingOfDiagram(raw: unknown, shared: Definitions | undefined, hasNotices: boolean): Reading<DiagramSpec> {
  const deep = tooDeep(raw);
  if (deep) return deep;
  if (!isObject(raw) || isPagesInput(raw)) return readingOf(DiagramSpecSchema.safeParse(raw));
  const wrong = shared === undefined ? formatIssue(raw) : undefined;
  if (wrong) return refused(wrong);
  if (!readsLook(raw, shared)) return readingOf(DiagramSpecSchema.safeParse(plain(raw)), [], hasNotices ? lookIssues(raw, shared) : []);
  const format = formatOf(raw, shared);
  const wrongs = definitionIssues(raw, format);
  const broken = wrongs.length > 0 ? wrongs : limitIssues([{ owner: raw, path: [] }], format);
  const reading = readingOf(DiagramSpecSchema.safeParse(looked(raw, shared)), broken, broken.length > 0 || !hasNotices ? [] : [...noticesOf(raw, shared), ...packetIconNotices(raw)]);
  return format < FORMAT_FOUR ? reading : { ...reading, issues: inWritten(reading.issues, raw, shared) };
}

/** The limit is for the whole file, and the issue goes on the definition that passes it; each level already checked its own. */
function limitIssues(levels: { owner: JsonObject; path: LookIssue['path'] }[], format: number): Issue[] {
  const kinds = keysOf(format);
  const found = levels.map(({ owner, path }) => ({ path, definitions: definitionsIn(owner) }));
  return DEFINITION_LIMITS.filter(({ kind }) => kinds.includes(kind)).flatMap(({ kind, max, message, sizeOf }) => {
    let sum = 0;
    const over = found.flatMap(({ path, definitions }) => Object.entries(definitions[kind] ?? {}).map(([name, value]) => ({ path: [...path, kind, name], size: sizeOf(value) }))).find(({ size }) => (sum += size) > max);
    return over ? [asIssue({ path: over.path, message: message() })] : [];
  });
}

function readingOfPages(raw: unknown, hasNotices: boolean): Reading<PagesSpec> {
  const deep = tooDeep(raw);
  if (deep) return deep;
  if (!isObject(raw)) return readingOf(PagesSpecSchema.safeParse(raw));
  const wrong = formatIssue(raw);
  if (wrong) return refused(wrong);
  const shared = definitionsOf(raw);
  const levels = [{ owner: raw, path: [] }, ...inlinePages(raw).map(({ diagram, path }) => ({ owner: diagram, path }))].filter(({ owner }) => readsLook(owner, shared));
  const resolvePage = (page: Json): Json => (isObject(page) && isObject(page.diagram) ? { ...page, diagram: readsLook(page.diagram, shared) ? looked(page.diagram, shared) : plain(page.diagram) } : page);
  // The title of the file can have values too.
  const { title } = expandFour(raw);
  const resolved = Array.isArray(raw.pages) ? { ...raw, ...(title === undefined ? {} : { title }), pages: raw.pages.map(resolvePage) } : raw;
  if (levels.length === 0) return readingOf(PagesSpecSchema.safeParse(resolved), [], hasNotices ? lookIssues(raw) : []);
  const format = formatOf(raw);
  const wrongs = levels.flatMap(({ owner, path }) => definitionIssues(owner, format, path));
  const broken = wrongs.length > 0 ? wrongs : limitIssues(levels, format);
  const reading = readingOf(PagesSpecSchema.safeParse(resolved), broken, broken.length > 0 || !hasNotices ? [] : [...noticesOf(raw), ...levels.flatMap(({ owner, path }) => packetIconNotices(owner, path))]);
  return format < FORMAT_FOUR ? reading : { ...reading, issues: reading.issues.map((issue) => inPage(issue, raw, shared)) };
}

function inPage(issue: Issue, raw: JsonObject, shared: Definitions): Issue {
  const page = inlinePages(raw).find(({ path }) => path.every((key, i) => issue.path[i] === key));
  if (!page) return issue;
  const [found = issue] = inWritten([{ ...issue, path: issue.path.slice(page.path.length) }], page.diagram, shared);
  return { ...found, path: [...page.path, ...found.path] };
}

/** All that is wrong with the document, each field once: the notice of a field says more than the schema. */
function failure({ issues, notices }: Reading<unknown>): ZodError {
  const said = new Set(notices.map(({ path }) => placeOf(path)));
  return new ZodError([...notices.map(asIssue), ...issues.filter(({ path }) => !said.has(placeOf(path)))]);
}

function valueOf<T>(reading: Reading<T>): T {
  if (reading.value === undefined || reading.issues.length > 0) throw failure(reading);
  return reading.value;
}

/** The checked spec of a diagram as a person wrote it, with the final look of each element. `shared` are the definitions of the file of a page. */
export function readDiagram(raw: unknown, shared?: Definitions): ReadDiagram {
  const reading = inspectDiagram(raw, shared);
  return { spec: valueOf(reading), notices: reading.notices };
}

/** The same for a file with several pages; the paths of the notices start at its root. */
export function readPages(raw: unknown): { doc: PagesSpec; notices: LookIssue[] } {
  const reading = inspectPages(raw);
  return { doc: valueOf(reading), notices: reading.notices };
}

/** What a diagram or a pages file is read as, without refusing it. The notices take a third of the time, and who only asks if it can be drawn does not need them. */
export const inspect = (raw: unknown, hasNotices = true): Reading<DiagramSpec | PagesSpec> => (isPagesInput(raw) ? inspectPages(raw, hasNotices) : inspectDiagram(raw, undefined, hasNotices));

/** Refuses a diagram or a pages file with any mistake, also those that a drawing leaves out with a notice. */
export function checkDiagram(raw: unknown): void {
  const reading = inspect(raw);
  const notices = reading.notices.filter(({ isHint }) => !isHint);
  if (reading.issues.length > 0 || notices.length > 0) throw failure({ ...reading, notices });
}

/** What `checkDiagram` says first; undefined when nothing is wrong. */
export function wrongIn(raw: unknown): string | undefined {
  try {
    checkDiagram(raw);
    return undefined;
  } catch (err) {
    if (!(err instanceof ZodError)) throw err;
    return err.issues[0]?.message;
  }
}

/** Whether a diagram or a pages file can be drawn. */
export const canRead = (raw: unknown): boolean => inspect(raw, false).issues.length === 0;

export const noticeLine = ({ path, message }: LookIssue): string => `${pathText(path)}: ${message}`;
