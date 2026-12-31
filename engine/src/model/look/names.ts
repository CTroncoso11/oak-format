import { suggest } from '../../suggest.js';
import { lookTexts } from '../../i18n/look.js';
import { FormatSchema, type Definitions } from '../../specs/look.js';
import { expandFour, expansionOf, type FourExpansion } from '../four/expand.js';
import { nameNotices } from '../four/notices.js';
import { valueAt, writtenPath } from '../four/places.js';
import { STATE_TRANSITIONS } from '../four/types.js';
import { OWN_PREFIX } from '../icons/own.js';
import type { Json, JsonObject } from '../model.js';
import { isPagesDoc } from '../pages.js';
import { DEFINITION_KEYS, NO_DEFINITIONS, definitionsIn, definitionsOf, formatOf, joinDefinitions, readsLook } from './definitions.js';
import { inlinePages, lookElements } from './elements.js';
import { definitionIssues, sceneIssues } from '../scene/names.js';
import { firstMeant, firstUse } from './format.js';
import { issueAt, paintIssue, type LookIssue } from './issues.js';
import { classNames } from './resolve.js';
import { dressPieces } from './pieces.js';
import { FORMAT_DATA, FORMAT_FIVE } from './rules.js';
import { PAINT_KEYS, selectorKeys, takesLook } from './table.js';

export { paintIssue, type LookIssue };

/** What is wrong with the `format` of a file: it is not a number, or this program is too old for it. */
export function formatIssue(file: JsonObject): LookIssue | undefined {
  const parsed = FormatSchema.optional().safeParse(file.format);
  return parsed.success ? undefined : { path: ['format'], message: parsed.error.issues[0]?.message ?? lookTexts().formatNumber };
}

const classesOf = (styles: Definitions['styles']): string[] => Object.keys(styles).flatMap((selector) => (selector.startsWith('.') ? [selector.slice(1)] : []));

/** What is wrong with a class name, or undefined. `known`: the classes of `styles`, for who asks about many names. */
export function classIssue(name: Json, styles: Definitions['styles'], known = classesOf(styles)): string | undefined {
  if (typeof name !== 'string') return lookTexts().classValue;
  if (Object.hasOwn(styles, `.${name}`)) return undefined;
  return lookTexts().missingClass(name, suggest(name, known));
}

/** The styles written on `owner`: the colours they name, and what the connections of its type do not take. */
export function styleIssues(owner: JsonObject, colors: Definitions['colors']): LookIssue[] {
  const kind = typeof owner.type === 'string' ? owner.type : '';
  return Object.entries(definitionsIn(owner).styles).flatMap(([selector, { order: _, ...look }]) =>
    Object.entries(look).flatMap(([key, value]) => {
      const path = ['styles', selector, key];
      if (!selectorKeys(selector, kind).includes(key)) return issueAt(path, lookTexts().notForSelector(key, selector));
      return PAINT_KEYS.some((k) => k === key) ? issueAt(path, paintIssue(key, value, colors)) : [];
    }),
  );
}

/** The names that the elements use, and those of what moves. */
function useIssues(diagram: JsonObject, definitions: Definitions): LookIssue[] {
  // The root of a pages file only has definitions.
  if (isPagesDoc(diagram)) return definitionIssues(diagram, definitions);
  const { colors, styles } = definitions;
  const known = classesOf(styles);
  const pieces = (definitions.format ?? 1) >= FORMAT_FIVE ? dressPieces(diagram) : [];
  const found = new Map([...lookElements(diagram), ...pieces].map((item) => [item.element, item] as const));
  const inElements = [...found.values()].flatMap(({ role, element, path }) => [
    ...classNames(element).flatMap((name, i) => issueAt([...path, 'class', ...(Array.isArray(element.class) ? [i] : [])], classIssue(name, styles, known))),
    ...PAINT_KEYS.flatMap((key) => {
      const value = element[key];
      return value !== undefined && takesLook(role, key, value) ? issueAt([...path, key], paintIssue(key, value, colors)) : [];
    }),
  ]);
  return [...inElements, ...sceneIssues(diagram, definitions)];
}

const LISTS: readonly LookIssue['path'][number][] = [...DEFINITION_KEYS, 'transitions', STATE_TRANSITIONS];
/** `transitions.2` is a connection of a state. */
const isInDefinition = ({ path: [key, name] }: LookIssue): boolean => key !== undefined && LISTS.includes(key) && typeof name !== 'number';
const placeOf = ({ path }: LookIssue): string => JSON.stringify(path);

/** The same for a diagram that uses `format 4`: it looks at the opened document, and tells each thing where the person wrote it. */
function openedIssues(diagram: JsonObject, doc: JsonObject, { own, shared, lost }: FourExpansion): LookIssue[] {
  const seen = joinDefinitions(shared, definitionsIn(doc));
  const given = Object.fromEntries(Object.entries(seen.palette ?? {}).map(([name, [light]]) => [name, light]));
  const definitions = { ...seen, colors: { ...seen.colors, ...given }, format: formatOf(doc, shared) };
  const isLost = ({ path }: LookIssue, owner: JsonObject): boolean => {
    const value = valueAt(owner, path);
    return value === lost || value === `${OWN_PREFIX}${lost}`;
  };
  const inOwn = [...styleIssues(own, definitions.colors), ...definitionIssues(own, definitions)].filter((issue) => !isLost(issue, own));
  const inUses = useIssues(doc, definitions).filter((issue) => !isInDefinition(issue) && !isLost(issue, doc));
  const told = new Set<string>();
  // Several boxes can have the same template.
  return [...inOwn, ...inUses.map((issue) => ({ ...issue, path: writtenPath(diagram, doc, issue.path) }))].filter((issue) => {
    const id = `${placeOf(issue)}${issue.message}`;
    return !told.has(id) && told.add(id);
  });
}

function nameIssues(diagram: JsonObject, shared: Definitions): LookIssue[] {
  const format = formatOf(diagram, shared);
  const notices = nameNotices(diagram, shared);
  const saidAt = new Set(notices.map(placeOf));
  const doc = expandFour(diagram, shared);
  const expansion = expansionOf(doc);
  const definitions = { ...joinDefinitions(shared, definitionsIn(diagram)), format };
  const issues = expansion ? openedIssues(diagram, doc, expansion) : [...styleIssues(diagram, definitions.colors), ...useIssues(diagram, definitions)];
  return [...issues.filter((issue) => !saidAt.has(placeOf(issue))), ...notices];
}

/** What a diagram uses without its `format`. Only the first place: one number fixes all of them. */
const missingFormat = (owner: JsonObject, known: number): LookIssue[] => {
  const use = firstUse(owner, known);
  if (use) return issueAt(use.path, lookTexts().needsFormat(use.format)).map((issue) => (use.isHint ? { ...issue, isHint: true } : issue));
  const meant = firstMeant(owner, known);
  // A box called `on` or `dataset` was right before these words meant something.
  return meant ? issueAt(meant.path, lookTexts().needsFormat(meant.format)).map((issue) => (meant.format < FORMAT_DATA ? issue : { ...issue, isHint: true })) : [];
};

const pageIssues = (diagram: JsonObject, shared: Definitions): LookIssue[] => [
  ...(diagram.format === undefined ? [] : issueAt(['format'], lookTexts().formatInPage)),
  ...(readsLook(diagram, shared) ? nameIssues(diagram, shared) : []),
];

/**
 * Names that do not exist and things that need a `format` the file does not have, each with the path of its field. None of
 * them stops the drawing. `diagram` is a diagram, a pages file, or a page, with the definitions of its file in `shared`.
 */
export function lookIssues(diagram: JsonObject, shared?: Definitions): LookIssue[] {
  if (shared !== undefined) return [...missingFormat(diagram, formatOf(diagram, shared)), ...pageIssues(diagram, shared)];
  const wrong = formatIssue(diagram);
  if (wrong) return [wrong];
  const missing = missingFormat(diagram, formatOf(diagram));
  if (!isPagesDoc(diagram)) return diagram.format === undefined ? missing : [...missing, ...nameIssues(diagram, NO_DEFINITIONS)];
  const common = definitionsOf(diagram);
  return [
    ...missing,
    ...(diagram.format === undefined ? [] : nameIssues(diagram, NO_DEFINITIONS)),
    ...inlinePages(diagram).flatMap((page) => pageIssues(page.diagram, common).map((issue) => ({ ...issue, path: [...page.path, ...issue.path] }))),
  ];
}
