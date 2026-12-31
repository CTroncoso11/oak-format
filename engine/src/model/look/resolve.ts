import { LOOK_NAME, PALETTE, isPaletteName, longHex, opaqueHex } from '../../specs/color.js';
import type { Definitions, SceneDefinitions } from '../../specs/look.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { DATA_KEYS, NO_DEFINITIONS, SCENE_KEYS, definitionsFor, definitionsIn, formatOf, inOrder, joinDefinitions, readsLook } from './definitions.js';
import { viewOf } from '../pages.js';
import { lookElements, type LookElement } from './elements.js';
import { fitRowAction } from '../data/fit.js';
import { settledData } from '../data/settled.js';
import { over, settled } from './over.js';
import { FORMAT_DATA, FORMAT_FIVE } from './rules.js';
import { dressPieces, newKeysOf, placeOfElement } from './pieces.js';
import { PAINT_KEYS, isNewLookKey, isPackageRef, lookKeys, takesAlpha, takesLook, type DressRole, type LookRole } from './table.js';
import { PART_PAINTS } from '../four/parts.js';
import { expandFour, expansionOf } from '../four/expand.js';
import { FOUR_KEYS, STATE_TRANSITIONS, type FourOrigin, type PackagePalette } from '../four/types.js';

declare const RESOLVED: unique symbol;
/** A diagram whose elements hold their final look: no styles, classes or colour names are left. It is what draws and measures; edits go to the raw one. */
export type ResolvedDoc = JsonObject & { readonly [RESOLVED]: true };

export type Origin = { from: 'own' } | { from: 'style'; selector: string } | FourOrigin;

export { PAINT_KEYS };
const isPaintKey = (key: string): boolean => PAINT_KEYS.some((k) => k === key);
/** Those of the pieces, and that of the sparks of an animation. */
const MOVING_PAINTS: ReadonlySet<string> = new Set([...PAINT_KEYS, 'burstColor']);
/** The renderer knows the names of the palette only in the texts and the lines; in the others the name is changed for its colour. */
const KEEPS_NAME: readonly string[] = ['color', 'textColor'];

/** The colour that the packages of the file give to a name of the palette, for a light page. The drawing changes it for the one of a dark page (render/palette.ts). */
const givenPaint = (name: string, palette: PackagePalette | undefined): string | undefined => (palette && Object.hasOwn(palette, name) ? palette[name]?.[0] : undefined);

/** The colour to draw, or undefined for a name that does not exist. A name loses its transparency where none is taken. What is not a colour stays, for the schema to refuse it. */
export function paintOf(key: string, value: string, colors: Definitions['colors'], palette?: PackagePalette): string | undefined {
  const given = givenPaint(value, palette);
  if (given !== undefined) return given;
  if (isPaletteName(value)) return KEEPS_NAME.includes(key) ? value : PALETTE[value];
  if (isPackageRef(value)) return undefined;
  if (!LOOK_NAME.test(value)) return longHex(value);
  const own = Object.hasOwn(colors, value) ? colors[value] : undefined;
  return own && (takesAlpha(key) ? longHex(own) : opaqueHex(own));
}

/** What a piece takes of a property, with its colour final. The theme draws the free shapes by the name of their colour. */
function finalValue(role: DressRole, key: string, value: Json, { colors, palette }: Pick<Definitions, 'colors' | 'palette'>): Json | undefined {
  if (key === 'series' && Array.isArray(value)) return value.flatMap((color) => (typeof color === 'string' ? (paintOf('accent', color, colors, palette) ?? []) : []));
  if (typeof value !== 'string' || !isPaintKey(key)) return value;
  return key === 'color' && isPaletteName(value) && (role === 'shape' || role === 'arrow') ? value : paintOf(key, value, colors, palette);
}

export const classNames = (element: JsonObject): Json[] => (element.class === undefined ? [] : Array.isArray(element.class) ? element.class : [element.class]);

/** The style that all the pieces of a role have. */
export const BASE_STYLE: Record<DressRole, 'node' | 'edge' | 'shape' | 'zone' | 'page'> = { node: 'node', edge: 'edge', relation: 'edge', shape: 'shape', arrow: 'shape', piece: 'node', link: 'edge', zone: 'zone', page: 'page' };

/** The same object with all its colours as hex ones, without the ones that do not exist: what moves goes from one number to another. */
function inHex(look: JsonObject, { colors, palette }: Pick<Definitions, 'colors' | 'palette'>): JsonObject {
  const entries = Object.entries(look).flatMap(([key, value]): [string, Json][] => {
    if (typeof value !== 'string' || !MOVING_PAINTS.has(key)) return [[key, value]];
    const final = paintOf(key, value, colors, palette);
    return final === undefined ? [] : [[key, isPaletteName(final) ? PALETTE[final] : final]];
  });
  return Object.fromEntries(entries);
}

const mapObject = (v: Json | undefined, make: (value: JsonObject) => JsonObject): JsonObject => (isObject(v) ? Object.fromEntries(Object.entries(v).map(([key, value]) => [key, isObject(value) ? make(value) : value])) : {});
const mapList = (v: Json | undefined, make: (value: JsonObject) => JsonObject): Json[] => (Array.isArray(v) ? v.map((value) => (isObject(value) ? make(value) : value)) : []);

/** An animation or a transition with its final colours. */
const finalMoves = (moves: JsonObject, colors: Pick<Definitions, 'colors' | 'palette'>): JsonObject => ({ ...inHex(moves, colors), frames: mapList(moves.frames, (frame) => inHex(frame, colors)) });

/** The animations, the packets and the icons with their final colours; their names stay, as in the pieces that use them. */
const sceneOf = ({ motions, packets, icons, ...colors }: Pick<Definitions, 'colors' | 'palette' | keyof SceneDefinitions>): JsonObject => ({
  ...(motions ? { motions: mapObject(motions, (motion) => finalMoves(motion, colors)) } : {}),
  ...(packets ? { packets: mapObject(packets, (packet) => inHex(packet, colors)) } : {}),
  ...(icons ? { icons } : {}),
});

const finalAction = (action: JsonObject, definitions: Definitions): JsonObject => ({
  ...fitRowAction(action, definitions.datasets),
  ...(isObject(action.look) ? { look: inHex(action.look, definitions) } : {}),
  ...(Array.isArray(action.then) ? { then: mapList(action.then, (next) => finalAction(next, definitions)) } : {}),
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

/** The definitions of a diagram, ready to look up. */
interface Sheet {
  /** The number of the format, with all that the diagram sees. */
  definitions: Definitions & { format: number };
  /** The styles of an element, from the weakest to the strongest. */
  selectors: (role: DressRole, element: JsonObject) => string[];
  /** What a style gives to a kind of element, with its colours final. */
  look: (role: DressRole, selector: string) => JsonObject;
}

function buildSheet(diagram: JsonObject, shared: Definitions | undefined): Sheet {
  const joined = readsLook(diagram, shared) ? joinDefinitions(shared ?? NO_DEFINITIONS, definitionsIn(diagram)) : NO_DEFINITIONS;
  const { styles } = joined;
  const format = formatOf(diagram, shared);
  const place = new Map(inOrder(styles).map(([selector], i) => [selector, i]));
  const looks = new Map<string, JsonObject>();
  return {
    definitions: { ...joined, format },
    selectors: (role, element) => {
      const classes = [...new Set(classNames(element).flatMap((name) => (typeof name === 'string' ? [`.${name}`] : [])))].filter((selector) => place.has(selector));
      return [...(place.has(BASE_STYLE[role]) ? [BASE_STYLE[role]] : []), ...classes.sort((a, b) => (place.get(a) ?? 0) - (place.get(b) ?? 0))];
    },
    look: (role, selector) => {
      const id = `${role} ${selector}`;
      const known = looks.get(id);
      if (known) return known;
      const taken = Object.entries(styles[selector] ?? {}).flatMap(([key, value]): [string, Json][] => {
        const final = takesLook(role, key, value) && (format >= FORMAT_FIVE || !isNewLookKey(key)) ? finalValue(role, key, value, joined) : undefined;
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
function dressed({ role, element }: { role: DressRole; element: JsonObject }, sheet: Sheet): JsonObject {
  const styled = sheet.selectors(role, element).reduce<JsonObject>((look, selector) => over(look, sheet.look(role, selector)), {});
  const { class: classes, ...own } = element;
  let changed = classes !== undefined;
  for (const key of PAINT_KEYS) {
    const value = own[key];
    if (typeof value !== 'string' || !takesLook(role, key, value)) continue;
    const paint = finalValue(role, key, value, sheet.definitions);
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

/** The parts of a box with their final colours, without the ones that do not exist. */
function withPartPaints(box: JsonObject, { colors, palette }: Definitions): JsonObject {
  const { drawnParts } = box;
  if (!isObject(drawnParts)) return box;
  const painted = mapObject(drawnParts, (part) => {
    const out = { ...part };
    for (const key of PART_PAINTS) {
      const value = part[key];
      const paint = typeof value === 'string' ? paintOf(key, value, colors, palette) : undefined;
      if (paint === undefined) delete out[key];
      else out[key] = paint;
    }
    return out;
  });
  return { ...box, drawnParts: painted };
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

const picked = (element: JsonObject, keys: readonly string[]): JsonObject => Object.fromEntries(keys.flatMap((key): [string, Json][] => (element[key] === undefined ? [] : [[key, element[key]]])));

/** What the page says of the whole drawing. */
export const pageLookOf = (sheet: Sheet): JsonObject => picked(dressed({ role: 'page', element: {} }, sheet), lookKeys('page'));

/**
 * What `format 5` draws over the pieces, by the place of each one (`pieces.ts`): the whole look of those that had none before, and
 * the new properties of the others. It goes apart from the elements, so the schema of each type stays as it was.
 */
function looksOf(diagram: JsonObject, sheet: Sheet): JsonObject {
  const looks: JsonObject = {};
  const add = (at: string | undefined, look: JsonObject): void => {
    const known = at === undefined ? undefined : looks[at];
    if (at !== undefined && Object.keys(look).length > 0) looks[at] = { ...(isObject(known) ? known : {}), ...look };
  };
  const pieces = dressPieces(diagram);
  const around = new Set(pieces.map(({ element }) => element));
  for (const item of lookElements(diagram)) {
    // A state with others inside is dressed as a zone: of a box it has only what is written on it.
    const keys = newKeysOf(item.role).filter((key) => !around.has(item.element) || item.element[key] !== undefined);
    add(placeOfElement(item), picked(dressed(item, sheet), keys));
  }
  for (const { role, element, at } of pieces) add(at, picked(dressed({ role, element }, sheet), lookKeys(role)));
  return looks;
}

/** What only `resolveLook` writes, for the drawing. */
export const DRAWN_KEYS = ['pieceLooks', 'pageLook'] as const;

function finalLooks(diagram: JsonObject, sheet: Sheet): JsonObject {
  if (sheet.definitions.format < FORMAT_FIVE) return {};
  const [pieceLooks, pageLook] = [looksOf(diagram, sheet), pageLookOf(sheet)];
  return { ...(Object.keys(pieceLooks).length > 0 ? { pieceLooks } : {}), ...(Object.keys(pageLook).length > 0 ? { pageLook } : {}) };
}

/** What only `expandFour` writes: in a file of a person these words do nothing. */
const OF_OPENED = ['palette', STATE_TRANSITIONS] as const;

const resolved = remembered((diagram, shared): ResolvedDoc => {
  const sheet = sheetOf(diagram, shared);
  const { format: _format, colors: _colors, styles: _styles, ...rest } = diagram;
  const { definitions } = sheet;
  const { colors, palette } = definitions;
  const hasData = definitions.format >= FORMAT_DATA;
  for (const key of [...SCENE_KEYS, ...(hasData ? DATA_KEYS : [])]) delete rest[key];
  for (const key of DRAWN_KEYS) delete rest[key];
  if (!expansionOf(diagram)) for (const key of OF_OPENED) delete rest[key];
  for (const key of ['transitions', STATE_TRANSITIONS] as const) {
    const transitions = rest[key];
    if (isObject(transitions)) rest[key] = mapObject(transitions, (transition) => finalMoves(transition, definitions));
  }
  const animate = finalAnimate(diagram.animate, hasData ? definitions : { colors, styles: {} });
  const out: JsonObject = {
    ...rest,
    ...(animate === undefined ? {} : { animate }),
    ...sceneOf(definitions),
    ...(hasData ? finalData(diagram, definitions) : {}),
    ...(palette ? { palette } : {}),
    ...finalLooks(diagram, sheet),
  };
  const { font } = pageLookOf(sheet);
  const copies = new Set<Branch>();
  for (const item of lookElements(diagram)) {
    const own = dressed(item, sheet);
    // A box is measured with the letter of the page, so its text fits.
    const element = font !== undefined && item.role === 'node' && own.font === undefined ? { ...own, font } : own;
    const inside = item.role === 'node' ? withPartPaints(element, definitions) : element;
    if (inside !== item.element) putElement(out, item.path, inside, copies);
  }
  if (hasData) for (const { path, element } of settledData(out, definitions)) putElement(out, path, element, copies);
  return out as ResolvedDoc;
});

/**
 * The diagram with the final look of each element. `shared` are the definitions of the file of a page (with those of the
 * page or without them: both give the same). Without `format` it is the same object. Remembered for each document.
 */
export const resolveLook = (diagram: JsonObject, shared?: Definitions): ResolvedDoc => {
  if (!readsLook(diagram, shared)) return diagram as ResolvedDoc;
  const doc = expandFour(diagram, shared);
  return resolved(doc, expansionOf(doc)?.shared ?? shared);
};

/** A page of a file (the first one when it is missing), or the diagram of a file of one, with its final look; none for a page kept in its own file. */
export function resolvedView(file: JsonObject, page?: string): ResolvedDoc | undefined {
  const view = viewOf(file, page);
  return view === undefined || view.kind === 'file' ? undefined : resolveLook(view.doc, definitionsFor(file, page));
}

const CONTEXT_KEYS = ['type', 'lang', 'direction', 'format', 'colors', 'styles', ...SCENE_KEYS, ...DATA_KEYS, ...FOUR_KEYS] as const;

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
export function lookOrigins(diagram: JsonObject, element: JsonObject, role: DressRole, shared?: Definitions): Record<string, Origin & { value: Json }> {
  const doc = readsLook(diagram, shared) ? expandFour(diagram, shared) : diagram;
  const expansion = expansionOf(doc);
  const sheet = sheetOf(doc, expansion?.shared ?? shared);
  const { element: opened, from } = expansion?.openElement(element) ?? { element, from: new Map<string, string>() };
  const out: Record<string, Origin & { value: Json }> = {};
  for (const selector of sheet.selectors(role, opened)) {
    const given = expansion?.packageStyles.get(selector);
    const origin: Origin = given ? { from: 'package', ...given } : { from: 'style', selector };
    for (const [key, value] of Object.entries(sheet.look(role, selector))) out[key] = { ...origin, value };
  }
  for (const key of lookKeys(role)) {
    const own = opened[key];
    const value = own === undefined ? undefined : finalValue(role, key, own, sheet.definitions);
    const template = from.get(key);
    if (value !== undefined) out[key] = { ...(template === undefined ? { from: 'own' } : { from: 'template', name: template }), value };
  }
  const drawn = dressed({ role, element: opened }, sheet);
  for (const key of Object.keys(out)) if (drawn[key] === undefined) delete out[key];
  return out;
}
