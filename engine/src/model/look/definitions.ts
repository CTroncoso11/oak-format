import type { Definitions, SceneDefinitions, StyleRule } from '../../specs/look.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { isPagesDoc, viewOf } from '../pages.js';
import type { MotionDefinition, PacketDefinition } from '../scene/data.js';
import { iconProblems, motionProblems, packetProblems } from '../scene/rules.js';
import { colorProblems, isStyleSelector, type LookProblem } from './rules.js';
import { valueProblem } from './table.js';

/* The colours, the styles, the animations, the packets and the icons that a diagram sees: its own ones, and those that its file shares between pages. */

/** What a file without `format` gives. It is this same object, which says that the file does not have the key to read a look. */
export const NO_DEFINITIONS: Definitions = { colors: {}, styles: {} };

const entriesOf = (v: Json | undefined): [string, Json][] => (isObject(v) ? Object.entries(v) : []);
const isLookValue = (entry: [string, Json]): entry is [string, StyleRule[string]] => valueProblem(...entry) === undefined;

const wellWritten =
  <T extends Json>(problemsOf: (name: string, value: unknown) => LookProblem[]) =>
  (entry: [string, Json]): entry is [string, T] =>
    problemsOf(...entry).length === 0;
const isColor = wellWritten<string>(colorProblems);
const isMotion = wellWritten<MotionDefinition>(motionProblems);
const isPacket = wellWritten<PacketDefinition>(packetProblems);
const isIcon = wellWritten<string>(iconProblems);

export const SCENE_KEYS = ['motions', 'packets', 'icons'] as const satisfies readonly (keyof SceneDefinitions)[];
/** The keys of a file that hold definitions. */
export const DEFINITION_KEYS = ['colors', 'styles', ...SCENE_KEYS] as const satisfies readonly (keyof Definitions)[];

/** Only the lists that have something, so what has none stays as it always was. */
function present({ motions, packets, icons }: SceneDefinitions): SceneDefinitions {
  const hasSome = (v: object | undefined): boolean => v !== undefined && Object.keys(v).length > 0;
  return { ...(hasSome(motions) ? { motions } : {}), ...(hasSome(packets) ? { packets } : {}), ...(hasSome(icons) ? { icons } : {}) };
}

/** The definitions written on this object, with or without `format`. What is badly written is left out: `readDiagram` is who refuses it. */
export function definitionsIn(owner: JsonObject): Definitions {
  const styles = entriesOf(owner.styles).flatMap(([selector, rule]): [string, StyleRule][] =>
    isStyleSelector(selector) && isObject(rule) ? [[selector, { ...Object.fromEntries(entriesOf(rule).filter(isLookValue)), order: typeof rule.order === 'number' ? rule.order : 0 }]] : [],
  );
  return {
    colors: Object.fromEntries(entriesOf(owner.colors).filter(isColor)),
    styles: Object.fromEntries(styles),
    ...present({
      motions: Object.fromEntries(entriesOf(owner.motions).filter(isMotion)),
      packets: Object.fromEntries(entriesOf(owner.packets).filter(isPacket)),
      icons: Object.fromEntries(entriesOf(owner.icons).filter(isIcon)),
    }),
  };
}

/** The definitions of one level: those of a diagram, or the ones a pages file shares. */
export const definitionsOf = (owner: JsonObject): Definitions => (owner.format === undefined ? NO_DEFINITIONS : definitionsIn(owner));

/** Whether the names of a look mean something here: the diagram has `format`, or it is a page of a file that has it. */
export const readsLook = (diagram: JsonObject, shared?: Definitions): boolean => diagram.format !== undefined || (shared !== undefined && shared !== NO_DEFINITIONS);

/** The styles from the weakest to the strongest. */
export const inOrder = (styles: Definitions['styles']): [string, StyleRule][] =>
  Object.entries(styles).sort(([a, { order: x }], [b, { order: y }]) => x - y || (a < b ? -1 : 1));

export const isEmpty = (definitions: Definitions): boolean => DEFINITION_KEYS.every((key) => Object.keys(definitions[key] ?? {}).length === 0);

/** Both levels in one: a name of the page replaces the shared one whole, and the shared styles go before those of the page. */
export function joinDefinitions(shared: Definitions, page: Definitions): Definitions {
  if (isEmpty(page)) return shared;
  if (isEmpty(shared)) return page;
  const rules = [...inOrder(shared.styles).filter(([selector]) => !Object.hasOwn(page.styles, selector)), ...inOrder(page.styles)];
  return {
    colors: { ...shared.colors, ...page.colors },
    styles: Object.fromEntries(rules.map(([selector, rule], i) => [selector, { ...rule, order: i + 1 }])),
    ...present({ motions: { ...shared.motions, ...page.motions }, packets: { ...shared.packets, ...page.packets }, icons: { ...shared.icons, ...page.icons } }),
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
