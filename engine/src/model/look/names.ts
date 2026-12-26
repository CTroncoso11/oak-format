import { suggest } from '../../suggest.js';
import { lookTexts } from '../../i18n/look.js';
import { FormatSchema, type Definitions } from '../../specs/look.js';
import type { Json, JsonObject } from '../model.js';
import { isPagesDoc } from '../pages.js';
import { NO_DEFINITIONS, definitionsIn, definitionsOf, formatOf, joinDefinitions, readsLook } from './definitions.js';
import { inlinePages, lookElements } from './elements.js';
import { definitionIssues, sceneIssues } from '../scene/names.js';
import { firstMeant, firstUse } from './format.js';
import { issueAt, paintIssue, type LookIssue } from './issues.js';
import { PAINT_KEYS, classNames } from './resolve.js';
import { FORMAT_DATA } from './rules.js';
import { selectorKeys, takesLook } from './table.js';

export { paintIssue, type LookIssue };

/** What is wrong with the `format` of a file: it is not a number, or this program is too old for it. */
export function formatIssue(file: JsonObject): LookIssue | undefined {
  const parsed = FormatSchema.optional().safeParse(file.format);
  return parsed.success ? undefined : { path: ['format'], message: parsed.error.issues[0]?.message ?? lookTexts().formatNumber };
}

/** What is wrong with a class name, or undefined. */
export function classIssue(name: Json, styles: Definitions['styles']): string | undefined {
  if (typeof name !== 'string') return lookTexts().classValue;
  if (Object.hasOwn(styles, `.${name}`)) return undefined;
  const known = Object.keys(styles).flatMap((selector) => (selector.startsWith('.') ? [selector.slice(1)] : []));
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

function nameIssues(diagram: JsonObject, shared: Definitions): LookIssue[] {
  const definitions = { ...joinDefinitions(shared, definitionsIn(diagram)), format: formatOf(diagram, shared) };
  const { colors, styles } = definitions;
  const inElements = lookElements(diagram).flatMap(({ role, element, path }) => [
    ...classNames(element).flatMap((name, i) => issueAt([...path, 'class', ...(Array.isArray(element.class) ? [i] : [])], classIssue(name, styles))),
    ...PAINT_KEYS.flatMap((key) => {
      const value = element[key];
      return value !== undefined && takesLook(role, key, value) ? issueAt([...path, key], paintIssue(key, value, colors)) : [];
    }),
  ]);
  return [...styleIssues(diagram, colors), ...inElements, ...sceneIssues(diagram, definitions)];
}

/** What a diagram uses without its `format`. Only the first place: one number fixes all of them. */
const missingFormat = (owner: JsonObject, known: number): LookIssue[] => {
  const use = firstUse(owner, known);
  if (use) return issueAt(use.path, lookTexts().needsFormat(use.format));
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
    ...(diagram.format === undefined ? [] : [...styleIssues(diagram, common.colors), ...definitionIssues(diagram, common)]),
    ...inlinePages(diagram).flatMap((page) => pageIssues(page.diagram, common).map((issue) => ({ ...issue, path: [...page.path, ...issue.path] }))),
  ];
}
