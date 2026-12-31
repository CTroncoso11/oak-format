import { longHex } from '../../specs/color.js';
import type { Definitions } from '../../specs/look.js';
import { ownIconKey, OWN_PREFIX } from '../icons/own.js';
import { NO_DEFINITIONS, definitionsIn, formatOf, joinDefinitions } from '../look/definitions.js';
import { boxesIn, lookElements } from '../look/elements.js';
import { over } from '../look/over.js';
import { FORMAT_FOUR, FORMAT_SIX } from '../look/rules.js';
import { isPackageRef } from '../look/table.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { openActions, type ActionPlaces, type OpenEffect } from './actions.js';
import { overParts, portEnd } from './parts.js';
import { ringsIn } from '../look/chains.js';
import { changeDiagramRefs, changeRefs, diagramRefs, withValues, type ChangeRef } from './refs.js';
import { classRefs, freeName, shelvesOf, type OpenStyle, type Shelves } from './shelves.js';
import { FOUR_KEYS, STATE_TRANSITIONS, type FourPath, type PackagePalette, type Template } from './types.js';

export { fourNotices } from './notices.js';

/* The document with nothing of `format 4` left but the transitions: the same drawing said with `format 3`. */

/** A template with those that it is based on. */
interface OpenTemplate {
  fields: JsonObject;
  classes: string[];
  /** The template that gives each field. */
  from: Map<string, string>;
}

/** What `expandFour` knew when it made a document. */
export interface FourExpansion {
  /** The colours of the packages for the names of the palette, and those of `brand.teal` when another package hides it. */
  palette: PackagePalette;
  /** What the document does not have written: the data that its file shares, its format and the palette. */
  shared: Definitions;
  /** The definitions of the diagram itself, with the names of the document: a message about them goes to its place. */
  own: JsonObject;
  /** The packages that give a style, by the selector that it has in the document. */
  packageStyles: ReadonlyMap<string, { package: string; selector: string }>;
  /** A name of the document that stands for one of a package that does not exist. */
  lost: string;
  places: ActionPlaces;
  /** An element as it is in the document, and the template that gives each of its fields. */
  openElement: (element: JsonObject) => { element: JsonObject; from: ReadonlyMap<string, string> };
}

const expansions = new WeakMap<JsonObject, FourExpansion>();
export const expansionOf = (doc: JsonObject): FourExpansion | undefined => expansions.get(doc);

/** More than all the levels that a file and its packages can have. A file that passes it is refused, and here it only has to end. */
const BASES_MAX = 40;

/** The own fields of each style, over those of the ones that it is based on. The styles of a ring take nothing from each other, so their order does not count. */
function flattener(styles: Shelves['styles']): (style: OpenStyle) => JsonObject {
  const inRing = ringsIn(styles.all, (style) => styles.basesOf(style));
  const known = new Map<OpenStyle, JsonObject>();
  const open = new Set<OpenStyle>();
  const flat = (style: OpenStyle): JsonObject => {
    const found = known.get(style);
    if (found) return found;
    open.add(style);
    const { order: _order, class: _class, ...own } = style.rule;
    const bases = open.size > BASES_MAX ? [] : styles.basesOf(style).filter((base) => !inRing.has(style) || !inRing.has(base));
    const look = over(bases.reduce<JsonObject>((under, base) => over(under, flat(base)), {}), own);
    open.delete(style);
    known.set(style, look);
    return look;
  };
  return flat;
}

function templatesOf({ templates }: Shelves): (ref: string) => OpenTemplate | undefined {
  const known = new Map<string, OpenTemplate>();
  return (ref) => {
    const found = known.get(ref);
    if (found) return found;
    const layers: [name: string, fields: Template][] = [];
    for (let name: Json | undefined = ref; typeof name === 'string' && !layers.some(([seen]) => seen === name); ) {
      const layer: Template | undefined = templates.find(name)?.value;
      if (layer === undefined) break;
      layers.unshift([name, layer]);
      name = layer.as;
    }
    if (layers.length === 0) return undefined;
    const made: OpenTemplate = { fields: {}, classes: [], from: new Map() };
    for (const [name, { as: _as, class: classes, ...fields }] of layers) {
      const parts = overParts(made.fields.parts, fields.parts);
      made.fields = { ...over(made.fields, fields), ...(parts ? { parts } : {}) };
      made.classes.push(...classRefs(classes));
      for (const key of Object.keys(fields)) made.from.set(key, name);
    }
    known.set(ref, made);
    return made;
  };
}

/** Changes the names of a diagram for the ones that they have in the document. */
function changer({ palette, colors, styles, motions, packets, icons, transitions, values }: Shelves, lost: string): ChangeRef {
  const plain = (shelf: { nameOf: (ref: string) => string | undefined }, ref: string): string => (isPackageRef(ref) ? (shelf.nameOf(ref) ?? lost) : ref);
  const iconOf = (ref: string): string => {
    const name = ref.startsWith(OWN_PREFIX) ? ref.slice(OWN_PREFIX.length) : ref;
    if (!isPackageRef(name)) return ref;
    const found = icons.nameOf(name);
    // A name with a dot can also be one of the catalogue.
    return found === undefined ? (name === ref ? ref : `${OWN_PREFIX}${lost}`) : `${OWN_PREFIX}${found}`;
  };
  return ({ kind, value }) => {
    switch (kind) {
      case 'text':
        return withValues(value, (name) => values.find(name)?.value);
      case 'paint':
        return isPackageRef(value) ? (colors.nameOf(value) ?? palette.nameOf(value) ?? value) : value;
      case 'styles': {
        const found = isPackageRef(value) ? styles.find(value) : undefined;
        return found ? styles.selectorOf(found).slice(1) : value;
      }
      case 'motions':
        return plain(motions, value);
      case 'packets':
        return plain(packets, value);
      case 'transitions':
        return plain(transitions, value);
      case 'icons':
        return iconOf(value);
      case 'templates':
      case 'effects':
        return value;
    }
  };
}

const isUsed = (diagram: JsonObject, seen: Definitions): boolean =>
  FOUR_KEYS.some((key) => seen[key] !== undefined) ||
  Object.values(seen.styles).some((rule) => rule.class !== undefined) ||
  boxesIn(diagram).some(({ element }) => element.as !== undefined || element.parts !== undefined) ||
  diagramRefs(diagram).some(({ kind, value }) => kind === 'effects' || (kind !== 'text' && isPackageRef(value)));

const HEX = /#[\da-f]{3,8}\b/gi;
/** The one next to it, which no eye tells apart. */
const nextTo = (hex: string): string => `#${(Number.parseInt(hex.slice(1), 16) ^ 1).toString(16).padStart(hex.length - 1, '0')}`;

/**
 * The drawing finds a colour of the palette by its value, to give it the one of a dark page (render/palette.ts). One
 * that is also written by hand, or that the theme uses for its letters, would take the other one with it: it moves aside.
 */
function apartFrom(doc: JsonObject, palette: PackagePalette): PackagePalette {
  const entries = Object.entries(palette);
  if (entries.length === 0) return palette;
  const written = new Set(['#ffffff', '#000000', ...[...JSON.stringify(doc).matchAll(HEX)].map(([hex]) => longHex(hex.toLowerCase()))]);
  return Object.fromEntries(entries.map(([name, [light, dark]]): [string, [string, string]] => [name, [light !== dark && written.has(light) ? nextTo(light) : light, dark]]));
}

/** The connections that end at a port, as connections between boxes that say where they touch them. */
function toPorts(diagram: JsonObject): JsonObject {
  const elements = lookElements(diagram);
  const boxes = new Map(elements.flatMap(({ role, element }) => (role === 'node' && typeof element.id === 'string' ? [[element.id, element.drawnParts] as const] : [])));
  const ended = new Map<Json, JsonObject>();
  for (const { role, element } of elements) {
    if (role !== 'edge' && role !== 'relation') continue;
    const ends = { from: portEnd(element.from, (box) => boxes.get(box), (id) => boxes.has(id)), to: portEnd(element.to, (box) => boxes.get(box), (id) => boxes.has(id)) };
    const isRow = (box: string): boolean => elements.some(({ element: { id, endpoints } }) => id === box && endpoints !== undefined);
    const drawn = { ...element };
    for (const [end, side, along] of [['from', 'exit', 'exitAt'], ['to', 'enter', 'enterAt']] as const) {
      const found = ends[end];
      // A box with endpoints can mean one of its rows, which the drawing looks for.
      if (!found || (!found.port && isRow(found.box))) continue;
      drawn[end] = found.box;
      if (found.port) Object.assign(drawn, { [side]: found.port.side, [along]: found.port.along, [`${end}Port`]: found.name });
    }
    if (ends.from || ends.to) ended.set(element, drawn);
  }
  if (ended.size === 0) return diagram;
  return Object.fromEntries(Object.entries(diagram).map(([key, value]) => [key, Array.isArray(value) ? value.map((item) => ended.get(item) ?? item) : value]));
}

function expand(diagram: JsonObject, shared: Definitions): JsonObject {
  const written = definitionsIn(diagram);
  const seen = joinDefinitions(shared, written);
  if (!isUsed(diagram, seen)) return diagram;
  const shelves = shelvesOf(seen);
  const { palette, colors, styles, motions, packets, icons, transitions, effects } = shelves;
  const lost = freeName('lost', (name) => [motions, packets, icons, transitions].some((shelf) => shelf.has(name)));
  const change = changer(shelves, lost);
  const templateOf = templatesOf(shelves);

  const hasParts = formatOf(diagram, shared) >= FORMAT_SIX;
  /** The box with what is inside it, ready to draw: `parts` is what the person writes. */
  const withParts = (box: JsonObject, ofTemplate: Json | undefined): JsonObject => {
    const { parts, drawnParts: _drawn, ...rest } = box;
    const drawnParts = hasParts && (ofTemplate ?? parts) !== undefined ? overParts(ofTemplate, parts ?? {}) : undefined;
    const icon = drawnParts?.icon;
    // Not every type of box has an icon of its own: the part takes it from here.
    if (drawnParts && isObject(icon) && icon.kind === 'icon' && icon.icon === undefined && typeof rest.icon === 'string') drawnParts.icon = { ...icon, icon: rest.icon };
    return drawnParts ? { ...rest, drawnParts } : rest;
  };
  const withTemplate = (box: JsonObject): JsonObject => {
    if (box.as === undefined) return box.parts === undefined && box.drawnParts === undefined ? box : withParts(box, undefined);
    const { as, class: classes, ...own } = box;
    const template = typeof as === 'string' ? templateOf(as) : undefined;
    if (!template) return withParts(classes === undefined ? own : { ...own, class: classes }, undefined);
    const all = [...new Set([...classRefs(classes), ...template.classes])];
    const [first = '', ...more] = all;
    const { parts, ...fields } = template.fields;
    return withParts({ ...over(fields, own), ...(all.length === 0 ? {} : { class: more.length === 0 ? first : all }) }, parts);
  };
  const boxes = new Set(boxesIn(diagram).map(({ element }) => element));
  const renamed = changeDiagramRefs(diagram, change, (owner) => (boxes.has(owner) ? withTemplate(owner) : owner));

  const openEffects = new Map<string, OpenEffect | undefined>();
  const effectOf = (ref: string): OpenEffect | undefined => {
    if (!openEffects.has(ref)) {
      const found = effects.find(ref);
      const isOwn = found !== undefined && !found.pack && written.effects?.[ref] === found.value;
      openEffects.set(ref, found && { actions: changeRefs(found.value, change).actions, ...(isOwn ? { path: ['effects', ref, 'actions'] } : {}) });
    }
    return openEffects.get(ref);
  };
  // Only the times count here, and to change a name does not change them.
  const times = { motions: motions.opened((motion) => motion), transitions: transitions.opened((transition) => transition) };
  const places: ActionPlaces = new Map();
  const { values: _values, templates: _templates, effects: _effects, packages: _packages, ...drawn } = openActions(hasParts ? toPorts(renamed) : renamed, { effectOf, times }, places);

  // A style asks for animations, packets and colours, a packet for icons and colours: each kind goes before those that it asks for.
  const changed = <T extends JsonObject>(value: T): T => changeRefs(value, change);
  const flat = flattener(styles);
  const ownStyles = Object.fromEntries(Object.entries(written.styles).map(([selector, rule]) => [selector, changed(rule)]));
  const usedStyles = styles.used().map((style, i): [string, JsonObject] => [styles.selectorOf(style), { ...changed(flat(style)), order: i + 1 }]);
  const packageStyles = new Map(styles.used().flatMap((style) => (style.pack ? [[styles.selectorOf(style), { package: style.pack.key, selector: style.selector }] as const] : [])));
  const opened = { packets: packets.opened(changed), motions: motions.opened(changed), transitions: transitions.opened(changed) };
  const given: Record<string, JsonObject> = { colors: colors.opened((color) => color), styles: Object.fromEntries(usedStyles), ...opened, icons: icons.opened((icon) => icon) };
  const doc: JsonObject = { ...drawn };
  for (const [key, list] of Object.entries(given)) {
    const place = key === 'transitions' && Array.isArray(diagram.transitions) ? STATE_TRANSITIONS : key;
    if (Object.keys(list).length > 0) doc[place] = list;
    else delete doc[place];
  }

  const paints = apartFrom(doc, palette.opened(([light, dark]) => [longHex(light.toLowerCase()), longHex(dark.toLowerCase())]));
  const { datasets, bodies } = shared;
  const own: JsonObject = { ...(typeof diagram.type === 'string' ? { type: diagram.type } : {}), styles: ownStyles };
  for (const key of ['motions', 'packets', 'transitions'] as const) own[key] = Object.fromEntries(Object.keys(written[key] ?? {}).flatMap((name): [string, Json][] => (opened[key][name] === undefined ? [] : [[name, opened[key][name]]])));
  if (written.icons) own.icons = written.icons;
  expansions.set(doc, {
    palette: paints,
    shared: { colors: {}, styles: {}, format: formatOf(diagram, shared === NO_DEFINITIONS ? undefined : shared), ...(datasets ? { datasets } : {}), ...(bodies ? { bodies } : {}), ...(Object.keys(paints).length > 0 ? { palette: paints } : {}) },
    own,
    packageStyles,
    lost,
    places,
    openElement: (element) => {
      const template = typeof element.as === 'string' ? templateOf(element.as) : undefined;
      return { element: changeRefs(withTemplate(element), change), from: new Map([...(template?.from ?? [])].filter(([key]) => element[key] === undefined)) };
    },
  });
  return doc;
}

const NO_SHARED = {};
const memory = new WeakMap<JsonObject, WeakMap<object, JsonObject>>();

/** The document with nothing of `format 4` left but `transitions`, which the drawing reads as it reads `motions`: the same drawing said with `format 3`. The paths of its elements do not change. The same object when it uses none of it. */
export function expandFour(diagram: JsonObject, shared?: Definitions): JsonObject {
  if (expansions.has(diagram) || formatOf(diagram, shared) < FORMAT_FOUR) return diagram;
  const byShared = memory.get(diagram) ?? new WeakMap<object, JsonObject>();
  const known = byShared.get(shared ?? NO_SHARED);
  if (known) return known;
  const doc = expand(diagram, shared ?? NO_DEFINITIONS);
  memory.set(diagram, byShared.set(shared ?? NO_SHARED, doc));
  return doc;
}
