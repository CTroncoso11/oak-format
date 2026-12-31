import type { Definitions, SceneDefinitions, StyleRule } from '../../specs/look.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { isPagesDoc, viewOf } from '../pages.js';
import { bodyProblems } from '../data/body-rules.js';
import { datasetProblems } from '../data/dataset-rules.js';
import { FOUR_KEYS, STATE_TRANSITIONS } from '../four/types.js';
import { effectProblems, packageProblems, templateProblems, transitionProblems, valueProblems } from '../four/rules.js';
import { iconProblems, motionProblems, packetProblems } from '../scene/rules.js';
import { FORMAT_DATA, FORMAT_STYLES, colorProblems, isStyleSelector, type LookProblem } from './rules.js';
import { isLookValue } from './table.js';
import { entriesOf } from '../read-json.js';

/* The colours, the styles, the animations, the packets and the icons that a diagram sees: its own ones, and those that its file shares between pages. */

/** What a file without `format` gives. It is this same object, which says that the file does not have the key to read a look. */
export const NO_DEFINITIONS: Definitions = { colors: {}, styles: {} };

const isColor = (entry: [string, Json]): entry is [string, string] => colorProblems(...entry).length === 0;
const isLook = (entry: [string, Json]): entry is [string, StyleRule[string]] => isLookValue(...entry);

type Problems = (name: string, value: unknown) => LookProblem[];
const wellWritten = (owner: Json | undefined, problemsOf: Problems): [string, Json][] => entriesOf(owner).filter((entry) => problemsOf(...entry).length === 0);

export const SCENE_KEYS = ['motions', 'packets', 'icons'] as const satisfies readonly (keyof SceneDefinitions)[];
/** The keys of a file that hold definitions. */
export const DEFINITION_KEYS = ['colors', 'styles', ...SCENE_KEYS] as const satisfies readonly (keyof Definitions)[];
/** The ones that only a file with `format 3` has. */
export const DATA_KEYS = ['datasets', 'bodies'] as const satisfies readonly (keyof Definitions)[];
export const ALL_DEFINITION_KEYS = [...DEFINITION_KEYS, ...DATA_KEYS, ...FOUR_KEYS] as const;
export type DefinitionKind = (typeof DEFINITION_KEYS)[number];
export type DefinitionKey = (typeof ALL_DEFINITION_KEYS)[number];
/** The kinds that a level without them does not have; the palette comes from the packages, and nobody writes it. */
type ListedKind = Exclude<DefinitionKey, 'colors' | 'styles'>;
type Listed = Pick<Definitions, ListedKind>;

/** What is wrong with a definition of each kind, in the order in which a level has them. A new kind is added here and nowhere else in this file. */
const PROBLEMS: Readonly<Record<ListedKind, Problems>> = {
  motions: motionProblems,
  packets: packetProblems,
  icons: iconProblems,
  datasets: datasetProblems,
  bodies: bodyProblems,
  values: valueProblems,
  templates: templateProblems,
  transitions: transitionProblems,
  effects: effectProblems,
  packages: packageProblems,
};
const LISTED_KINDS = ALL_DEFINITION_KEYS.filter((key): key is ListedKind => Object.hasOwn(PROBLEMS, key));

const hasSome = (v: object | undefined): v is object => v !== undefined && Object.keys(v).length > 0;

/** Only the lists that have something, so what has none stays as it always was. */
const listed = (listOf: (kind: ListedKind) => object): Listed =>
  Object.fromEntries(
    LISTED_KINDS.flatMap((kind) => {
      const list = listOf(kind);
      return hasSome(list) ? [[kind, list]] : [];
    }),
  );

/** The `transitions` of a state are its connections. */
const writtenIn = (owner: JsonObject, kind: ListedKind): Json | undefined => (kind === 'transitions' && Array.isArray(owner.transitions) ? owner[STATE_TRANSITIONS] : owner[kind]);

/** The definitions written on this object, with or without `format`. What is badly written is left out: `readDiagram` is who refuses it. */
export function definitionsIn(owner: JsonObject): Definitions {
  const styles = entriesOf(owner.styles).flatMap(([selector, rule]): [string, StyleRule][] =>
    isStyleSelector(selector) && isObject(rule) ? [[selector, { ...Object.fromEntries(entriesOf(rule).filter(isLook)), order: typeof rule.order === 'number' ? rule.order : 0 }]] : [],
  );
  return {
    colors: Object.fromEntries(entriesOf(owner.colors).filter(isColor)),
    styles: Object.fromEntries(styles),
    ...listed((kind) => Object.fromEntries(wellWritten(writtenIn(owner, kind), PROBLEMS[kind]))),
  };
}

/** The definitions of one level: those of a diagram, or the ones a pages file shares. */
export function definitionsOf(owner: JsonObject): Definitions {
  if (owner.format === undefined) return NO_DEFINITIONS;
  const found = definitionsIn(owner);
  return typeof owner.format === 'number' && owner.format >= FORMAT_DATA ? { ...found, format: owner.format } : found;
}

/** Whether the names of a look mean something here: the diagram has `format`, or it is a page of a file that has it. */
export const readsLook = (diagram: JsonObject, shared?: Definitions): boolean => diagram.format !== undefined || (shared !== undefined && shared !== NO_DEFINITIONS);

/** The format that a diagram is read with: its own one, or that of the file of a page; 1 without one. */
export function formatOf(diagram: JsonObject, shared?: Definitions): number {
  if (!readsLook(diagram, shared)) return 1;
  return shared?.format ?? (typeof diagram.format === 'number' ? diagram.format : FORMAT_STYLES);
}

/** The styles from the weakest to the strongest. */
export const inOrder = (styles: Definitions['styles']): [string, StyleRule][] =>
  Object.entries(styles).sort(([a, { order: x }], [b, { order: y }]) => x - y || (a < b ? -1 : 1));

export const isEmpty = (definitions: Definitions): boolean =>
  ALL_DEFINITION_KEYS.every((key) => Object.keys(definitions[key] ?? {}).length === 0) && Object.keys(definitions.palette ?? {}).length === 0;

/** Both levels in one: a name of the page replaces the shared one whole, and the shared styles go before those of the page. */
export function joinDefinitions(shared: Definitions, page: Definitions): Definitions {
  if (isEmpty(page)) return shared;
  const format = shared.format === undefined ? {} : { format: shared.format };
  if (isEmpty(shared)) return shared.format === undefined ? page : { ...page, ...format };
  const rules = [...inOrder(shared.styles).filter(([selector]) => !Object.hasOwn(page.styles, selector)), ...inOrder(page.styles)];
  const palette = shared.palette || page.palette ? { ...shared.palette, ...page.palette } : undefined;
  return {
    colors: { ...shared.colors, ...page.colors },
    styles: Object.fromEntries(rules.map(([selector, rule], i) => [selector, { ...rule, order: i + 1 }])),
    ...listed((kind) => ({ ...shared[kind], ...page[kind] })),
    ...(hasSome(palette) ? { palette } : {}),
    ...format,
  };
}

const seen = new WeakMap<JsonObject, Map<string | undefined, Definitions>>();

/** What the page `page` of a file sees (the first one when it is missing, as `viewOf` does), or a file of one diagram. The same object for the same file. */
export function definitionsFor(file: JsonObject, page?: string): Definitions {
  const known = seen.get(file) ?? new Map<string | undefined, Definitions>();
  const found = known.get(page);
  if (found) return found;
  const shared = definitionsOf(file);
  const view = isPagesDoc(file) && shared !== NO_DEFINITIONS ? viewOf(file, page) : undefined;
  const out = view?.kind === 'file' ? NO_DEFINITIONS : view?.kind === 'inline' ? joinDefinitions(shared, definitionsIn(view.doc)) : shared;
  seen.set(file, known.set(page, out));
  return out;
}
