import { LOOK_NAME, PALETTE, isPaletteName, longHex, opaqueHex } from '../../specs/color.js';
import type { Definitions, SceneDefinitions } from '../../specs/look.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { DATA_KEYS, NO_DEFINITIONS, SCENE_KEYS, definitionsFor, definitionsIn, formatOf, inOrder, joinDefinitions, readsLook } from './definitions.js';
import { viewOf } from '../pages.js';
import { lookElements, type LookElement } from './elements.js';
import { fitRowAction } from '../data/fit.js';
import { settledData } from '../data/settled.js';
import { FORMAT_DATA, togetherProblems } from './rules.js';
import { lookKeys, takesAlpha, takesLook, type LookRole } from './table.js';

declare const RESOLVED: unique symbol;
/** A diagram whose elements hold their final look: no styles, classes or colour names are left. It is what draws and measures; edits go to the raw one. */
export type ResolvedDoc = JsonObject & { readonly [RESOLVED]: true };

export type Origin = { from: 'own' } | { from: 'style'; selector: string };

export const PAINT_KEYS = ['fill', 'fillTo', 'stroke', 'color', 'textColor', 'shadowColor'] as const;
const isPaintKey = (key: string): boolean => PAINT_KEYS.some((k) => k === key);
/** The renderer knows the names of the palette only in the texts and the lines; in the others the name is changed for its colour. */
const KEEPS_NAME: readonly string[] = ['color', 'textColor'];

/** The colour to draw, or undefined for a name that does not exist. A name loses its transparency where none is taken. What is not a colour stays, for the schema to refuse it. */
export function paintOf(key: string, value: string, colors: Definitions['colors']): string | undefined {
  if (isPaletteName(value)) return KEEPS_NAME.includes(key) ? value : PALETTE[value];
  if (!LOOK_NAME.test(value)) return longHex(value);
  const own = Object.hasOwn(colors, value) ? colors[value] : undefined;
  return own && (takesAlpha(key) ? longHex(own) : opaqueHex(own));
}

const finalValue = (key: string, value: Json, colors: Definitions['colors']): Json | undefined => (typeof value === 'string' && isPaintKey(key) ? paintOf(key, value, colors) : value);

export const classNames = (element: JsonObject): Json[] => (element.class === undefined ? [] : Array.isArray(element.class) ? element.class : [element.class]);

const BASE: Record<LookRole, 'node' | 'edge' | 'shape'> = { node: 'node', edge: 'edge', relation: 'edge', shape: 'shape', arrow: 'shape' };

/** The same object with all its colours as hex ones, without the ones that do not exist: what moves goes from one number to another. */
function inHex(look: JsonObject, colors: Definitions['colors']): JsonObject {
  const entries = Object.entries(look).flatMap(([key, value]): [string, Json][] => {
    const final = finalValue(key, value, colors);
    return final === undefined ? [] : [[key, isPaintKey(key) && isPaletteName(final) ? PALETTE[final] : final]];
  });
  return Object.fromEntries(entries);
}

const mapObject = (v: Json | undefined, make: (value: JsonObject) => JsonObject): JsonObject => (isObject(v) ? Object.fromEntries(Object.entries(v).map(([key, value]) => [key, isObject(value) ? make(value) : value])) : {});
const mapList = (v: Json | undefined, make: (value: JsonObject) => JsonObject): Json[] => (Array.isArray(v) ? v.map((value) => (isObject(value) ? make(value) : value)) : []);

/** The animations, the packets and the icons with their final colours; their names stay, as in the pieces that use them. */
function sceneOf(scene: SceneDefinitions, colors: Definitions['colors']): JsonObject {
  const { motions, packets, icons } = scene;
  return {
    ...(motions ? { motions: mapObject(motions, (motion) => ({ ...motion, frames: mapList(motion.frames, (frame) => inHex(frame, colors)) })) } : {}),
    ...(packets ? { packets: mapObject(packets, (packet) => inHex(packet, colors)) } : {}),
    ...(icons ? { icons } : {}),
  };
}

const finalAction = (action: JsonObject, { colors, datasets }: Definitions): JsonObject => ({
  ...fitRowAction(action, datasets),
  ...(isObject(action.look) ? { look: inHex(action.look, colors) } : {}),
  ...(Array.isArray(action.then) ? { then: mapList(action.then, (next) => finalAction(next, { colors, styles: {}, ...(datasets ? { datasets } : {}) })) } : {}),
});

const finalStep = <T extends JsonObject>(step: T, definitions: Definitions): T | JsonObject => (Array.isArray(step.actions) ? { ...step, actions: mapList(step.actions, (action) => finalAction(action, definitions)) } : step);

/** The `animate` block, or a scenario, with the final colours of what its actions `set`; the same one when no step has actions. */
function finalAnimate(animate: Json | undefined, definitions: Definitions): Json | undefined {
  if (!isObject(animate) || !Array.isArray(animate.steps) || !animate.steps.some((step) => isObject(step) && step.actions !== undefined)) return animate;
  return { ...animate, steps: mapList(animate.steps, (step) => finalStep(step, definitions)) };
}

/** What only `format 3` has, ready for the drawing. */
const finalData = ({ scenarios, taps }: JsonObject, { format, ...definitions }: Definitions): JsonObject => ({
  format: format ?? FORMAT_DATA,
  ...(definitions.datasets ? { datasets: definitions.datasets } : {}),
  ...(definitions.bodies ? { bodies: definitions.bodies } : {}),
  ...(Array.isArray(scenarios) ? { scenarios: scenarios.map((scenario) => finalAnimate(scenario, definitions) ?? null) } : {}),
  ...(Array.isArray(taps) ? { taps: mapList(taps, (tap) => finalStep(tap, definitions)) } : {}),
});

/** Without what cannot go together (`togetherProblems`): the movement stays, or gives way to the rest. */
function settled(look: JsonObject, movementStays: boolean): JsonObject {
  const clashes = togetherProblems(look).map(({ path }) => (movementStays ? path[0] : 'motion'));
  return clashes.length === 0 ? look : Object.fromEntries(Object.entries(look).filter(([key]) => !clashes.includes(key)));
}

/** `strong` over `weak`. What clashes in `strong` itself is an error of whoever wrote it, and stays. A `dash` would hide the `line` that is stronger than it. */
const over = (weak: JsonObject, strong: JsonObject): JsonObject => {
  const { dash, ...rest } = weak;
  const look = { ...(dash === undefined || strong.line !== undefined ? rest : weak), ...strong };
  return togetherProblems(strong).length > 0 ? look : settled(look, strong.motion !== undefined);
};

/** The definitions of a diagram, ready to look up. */
interface Sheet {
  colors: Definitions['colors'];
  scene: SceneDefinitions;
  /** The number of the format, with all that the diagram sees. */
  definitions: Definitions & { format: number };
  /** The styles of an element, from the weakest to the strongest. */
  selectors: (role: LookRole, element: JsonObject) => string[];
  /** What a style gives to a kind of element, with its colours final. */
  look: (role: LookRole, selector: string) => JsonObject;
}

function buildSheet(diagram: JsonObject, shared: Definitions | undefined): Sheet {
  const joined = readsLook(diagram, shared) ? joinDefinitions(shared ?? NO_DEFINITIONS, definitionsIn(diagram)) : NO_DEFINITIONS;
  const { colors, styles, motions, packets, icons } = joined;
  const scene: SceneDefinitions = { ...(motions ? { motions } : {}), ...(packets ? { packets } : {}), ...(icons ? { icons } : {}) };
  const place = new Map(inOrder(styles).map(([selector], i) => [selector, i]));
  const looks = new Map<string, JsonObject>();
  return {
    colors,
    scene,
    definitions: { ...joined, format: formatOf(diagram, shared) },
    selectors: (role, element) => {
      const classes = [...new Set(classNames(element).flatMap((name) => (typeof name === 'string' ? [`.${name}`] : [])))].filter((selector) => place.has(selector));
      return [...(place.has(BASE[role]) ? [BASE[role]] : []), ...classes.sort((a, b) => (place.get(a) ?? 0) - (place.get(b) ?? 0))];
    },
    look: (role, selector) => {
      const id = `${role} ${selector}`;
      const known = looks.get(id);
      if (known) return known;
      const taken = Object.entries(styles[selector] ?? {}).flatMap(([key, value]): [string, Json][] => {
        const final = takesLook(role, key, value) ? finalValue(key, value, colors) : undefined;
        return final === undefined ? [] : [[key, final]];
      });
      const made = settled(Object.fromEntries(taken), true);
      looks.set(id, made);
      return made;
    },
  };
}

/** `make`, remembered for the last shared definitions of each document. Documents are never changed in place. */
function remembered<T>(make: (diagram: JsonObject, shared: Definitions | undefined) => T): (diagram: JsonObject, shared: Definitions | undefined) => T {
  const memory = new WeakMap<JsonObject, { shared: Definitions | undefined; value: T }>();
  return (diagram, shared) => {
    const known = memory.get(diagram);
    if (known && known.shared === shared) return known.value;
    const value = make(diagram, shared);
    memory.set(diagram, { shared, value });
    return value;
  };
}

const sheetOf = remembered(buildSheet);

/** The element with its final look, or the same one when no style and no colour name touches it. */
function dressed({ role, element }: LookElement, sheet: Sheet): JsonObject {
  const styled = sheet.selectors(role, element).reduce<JsonObject>((look, selector) => over(look, sheet.look(role, selector)), {});
  const { class: classes, ...own } = element;
  let changed = classes !== undefined;
  for (const key of PAINT_KEYS) {
    const value = own[key];
    if (typeof value !== 'string' || !takesLook(role, key, value)) continue;
    const paint = paintOf(key, value, sheet.colors);
    if (paint === value) continue;
    changed = true;
    if (paint === undefined) delete own[key];
    else own[key] = paint;
  }
  for (const key of Object.keys(styled)) {
    changed = true;
    if (own[key] === undefined) delete own[key];
  }
  return changed ? over(styled, own) : element;
}

type Branch = JsonObject | Json[];
const isBranch = (v: Json | undefined): v is Branch => Array.isArray(v) || isObject(v);
const childOf = (at: Branch, key: string | number): Json | undefined => (Array.isArray(at) ? at[Number(key)] : at[key]);
function putChild(at: Branch, key: string | number, value: Json): void {
  if (Array.isArray(at)) at[Number(key)] = value;
  else at[key] = value;
}

/** Puts an element in its place and copies only what leads to it; `copies` are the parts of `root` that are already new. */
function putElement(root: JsonObject, path: LookElement['path'], element: JsonObject, copies: Set<Branch>): void {
  let at: Branch = root;
  for (const key of path.slice(0, -1)) {
    const child = childOf(at, key);
    if (!isBranch(child)) return;
    const copy: Branch = copies.has(child) ? child : Array.isArray(child) ? [...child] : { ...child };
    copies.add(copy);
    putChild(at, key, copy);
    at = copy;
  }
  putChild(at, path.at(-1) ?? '', element);
  copies.add(element);
}

const resolved = remembered((diagram, shared): ResolvedDoc => {
  const sheet = sheetOf(diagram, shared);
  const { format: _format, colors: _colors, styles: _styles, ...rest } = diagram;
  for (const key of SCENE_KEYS) delete rest[key];
  const { definitions } = sheet;
  const hasData = definitions.format >= FORMAT_DATA;
  if (hasData) for (const key of DATA_KEYS) delete rest[key];
  const animate = finalAnimate(diagram.animate, hasData ? definitions : { colors: sheet.colors, styles: {} });
  const out: JsonObject = { ...rest, ...(animate === undefined ? {} : { animate }), ...sceneOf(sheet.scene, sheet.colors), ...(hasData ? finalData(diagram, definitions) : {}) };
  const copies = new Set<Branch>();
  for (const item of lookElements(diagram)) {
    const element = dressed(item, sheet);
    if (element !== item.element) putElement(out, item.path, element, copies);
  }
  if (hasData) for (const { path, element } of settledData(out, definitions)) putElement(out, path, element, copies);
  return out as ResolvedDoc;
});

/**
 * The diagram with the final look of each element. `shared` are the definitions of the file of a page (with those of the
 * page or without them: both give the same). Without `format` it is the same object. Remembered for each document.
 */
export const resolveLook = (diagram: JsonObject, shared?: Definitions): ResolvedDoc => (readsLook(diagram, shared) ? resolved(diagram, shared) : (diagram as ResolvedDoc));

/** A page of a file (the first one when it is missing), or the diagram of a file of one, with its final look; none for a page kept in its own file. */
export function resolvedView(file: JsonObject, page?: string): ResolvedDoc | undefined {
  const view = viewOf(file, page);
  return view === undefined || view.kind === 'file' ? undefined : resolveLook(view.doc, definitionsFor(file, page));
}

const CONTEXT_KEYS = ['type', 'lang', 'direction', 'format', 'colors', 'styles', ...SCENE_KEYS, ...DATA_KEYS] as const;

/** A document like `diagram` that has only this element, in the list `list`: the look of something new before it is added. */
export function lookAlone(diagram: JsonObject, list: string, element: JsonObject, shared?: Definitions): ResolvedDoc {
  const alone: JsonObject = { [list]: [element] };
  for (const key of CONTEXT_KEYS) {
    const value = diagram[key];
    if (value !== undefined) alone[key] = value;
  }
  return resolveLook(alone, shared);
}

/** Each property that an element has, with the value that is drawn and who gives it. */
export function lookOrigins(diagram: JsonObject, element: JsonObject, role: LookRole, shared?: Definitions): Record<string, Origin & { value: Json }> {
  const sheet = sheetOf(diagram, shared);
  const out: Record<string, Origin & { value: Json }> = {};
  for (const selector of sheet.selectors(role, element)) for (const [key, value] of Object.entries(sheet.look(role, selector))) out[key] = { from: 'style', selector, value };
  for (const key of lookKeys(role)) {
    const own = element[key];
    const value = own === undefined ? undefined : finalValue(key, own, sheet.colors);
    if (value !== undefined) out[key] = { from: 'own', value };
  }
  const drawn = dressed({ role, element, path: [] }, sheet);
  for (const key of Object.keys(out)) if (drawn[key] === undefined) delete out[key];
  return out;
}
