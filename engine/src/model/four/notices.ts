import { lookTexts } from '../../i18n/look.js';
import { sceneTexts } from '../../i18n/scene.js';
import type { Definitions } from '../../specs/look.js';
import { PALETTE } from '../../specs/color.js';
import { suggest } from '../../suggest.js';
import { readOwnIcon } from '../icons/own-svg.js';
import { OWN_PREFIX } from '../icons/own.js';
import { ARROW_MOTIONS, SHOW_WITHS } from '../kinds.js';
import { NO_DEFINITIONS, definitionsIn, definitionsOf, formatOf, joinDefinitions } from '../look/definitions.js';
import { inlinePages, lookElements } from '../look/elements.js';
import { wrongChains } from '../look/chains.js';
import { FORMAT_FOUR, FORMAT_SIX, chainProblem } from '../look/rules.js';
import { isNameRef, isPackageRef } from '../look/table.js';
import { isObject, type JsonObject } from '../model.js';
import { partsTexts } from '../../i18n/parts.js';
import { boxParts, portEndIn } from './box-parts.js';
import { fillable, portsOf } from './parts.js';
import { STYLE_LEVELS_MAX } from './limits.js';
import { isChangedByHand } from './pack-hash.js';
import { definitionRefs, diagramRefs, placeholdersIn, type Ref } from './refs.js';
import { lowContrast } from './rules.js';
import { packagesInOrder, shelvesOf, type OpenStyle, type Shelves } from './shelves.js';
import { PACKAGE_CONTENT_KEYS, type FourNotice, type PackageCopy, type Template } from './types.js';

/* What does not stop the drawing of a file of format 4: names that do not exist, and what a copy of a package has that a person should know. */

const OWN_COLORS: readonly string[] = Object.keys(PALETTE);
const isIn = (names: readonly string[], name: string): boolean => names.includes(name);

/** What is said of a name that nobody has; empty for the ones that Oak knows by itself. */
function missing({ kind, value }: Ref, shelves: Shelves): string[] {
  const { palette, colors, styles, motions, packets, icons, values, templates, transitions, effects } = shelves;
  switch (kind) {
    case 'text':
      return placeholdersIn(value).flatMap((name) => (values.find(name) ? [] : [lookTexts().unknownValue(name)]));
    case 'templates':
      return !isNameRef(value) || templates.find(value) ? [] : [lookTexts().unknownTemplate(value)];
    case 'styles':
      return styles.find(value) ? [] : [lookTexts().missingClass(value, suggest(value, styles.names()))];
    case 'transitions':
      return !isNameRef(value) || transitions.find(value) ? [] : [sceneTexts().missingTransition(value, suggest(value, [...SHOW_WITHS, ...transitions.names()]))];
    case 'effects':
      return !isNameRef(value) || effects.find(value) ? [] : [sceneTexts().missingEffect(value, suggest(value, effects.names()))];
    case 'paint':
      return !isNameRef(value) || isIn(OWN_COLORS, value) || colors.find(value) || palette.find(value) ? [] : [lookTexts().missingColor(value, suggest(value, [...colors.names(), ...OWN_COLORS]))];
    case 'motions':
      return !isNameRef(value) || value === 'none' || isIn(ARROW_MOTIONS, value) || motions.find(value) ? [] : [sceneTexts().missingMotion(value, suggest(value, motions.names()))];
    case 'packets':
      return !isNameRef(value) || packets.find(value) ? [] : [sceneTexts().missingPacket(value, suggest(value, packets.names()))];
    case 'icons': {
      const name = value.slice(OWN_PREFIX.length);
      // Without `own:` it can be one of the catalogue, which is not known here.
      return !value.startsWith(OWN_PREFIX) || !isNameRef(name) || icons.find(name) ? [] : [sceneTexts().missingIcon(name, suggest(name, icons.names()))];
    }
  }
}

const noticesOf = (refs: readonly Ref[], shelves: Shelves): FourNotice[] => refs.flatMap((ref) => [...new Set(missing(ref, shelves))].map((message) => ({ path: ref.path, message })));

/** The names that `lookIssues` does not look for in the document already opened. */
const isOfFour = ({ kind, value }: Ref): boolean => kind === 'text' || kind === 'styles' || kind === 'templates' || kind === 'transitions' || kind === 'effects' || isPackageRef(value.replace(OWN_PREFIX, ''));

const refName = ({ selector, pack }: OpenStyle): string => (pack ? `${pack.short}${selector}` : selector);

/** Chains of styles that go from the file to its packages, or from a page to its file. Those of a single list are refused by its rules. */
function chainNotices(own: Definitions, { styles }: Shelves): FourNotice[] {
  const chains = wrongChains(styles.all, (style) => styles.basesOf(style), refName, STYLE_LEVELS_MAX);
  return [...chains].flatMap(([style, { kind, items }]) => {
    const isWritten = (style.pack === undefined ? own.styles[style.selector] : own.packages?.[style.pack.key]?.styles?.[style.selector]) !== undefined;
    const path = [...(style.pack ? ['packages', style.pack.key] : []), 'styles', style.selector, 'class'];
    return isWritten ? [{ path, message: chainProblem(kind, items.map(refName)) }] : [];
  });
}

/** Templates that ask for themselves through others. */
function templateRings({ templates: own = {} }: Definitions, { templates }: Shelves): FourNotice[] {
  const nameOf = new Map(Object.entries(own).map(([name, template]) => [template, name]));
  const baseOf = ({ as }: Template): Template[] => {
    const base = typeof as === 'string' ? templates.find(as)?.value : undefined;
    return base && nameOf.has(base) ? [base] : [];
  };
  const rings = wrongChains([...nameOf.keys()], baseOf, (template) => nameOf.get(template) ?? '', nameOf.size);
  return [...rings].map(([template, { items }]) => ({ path: ['templates', nameOf.get(template) ?? '', 'as'], message: lookTexts().templateCycle(items.map((item) => nameOf.get(item)).join(' -> ')) }));
}

/** The names of a diagram, of a page with those of its file in `shared`, or of the root of a pages file that do not exist. The paths start at it. */
export function nameNotices(diagram: JsonObject, shared: Definitions = NO_DEFINITIONS): FourNotice[] {
  if (formatOf(diagram, shared) < FORMAT_FOUR) return [];
  const own = definitionsIn(diagram);
  const shelves = shelvesOf(joinDefinitions(shared, own));
  const written = [...diagramRefs(diagram), ...definitionRefs(own, [], ['styles', 'motions', 'packets', 'transitions'])].filter(isOfFour);
  const inPackages = packagesInOrder(own.packages).flatMap(({ key, copy }) => definitionRefs(copy, ['packages', key]));
  return [...noticesOf([...written, ...definitionRefs(own, [], ['templates', 'effects']), ...inPackages], shelves), ...chainNotices(own, shelves), ...templateRings(own, shelves)];
}

/** The drawings of a package that cannot be drawn. */
export const iconNotices = ({ icons = {} }: PackageCopy): FourNotice[] =>
  Object.entries(icons).flatMap(([name, svg]) => {
    const reading = readOwnIcon(svg);
    return reading.ok ? [] : [{ path: ['icons', name], message: reading.reason }];
  });

function copyNotices(name: string, copy: PackageCopy): FourNotice[] {
  const path = ['packages', name];
  const isBlank = PACKAGE_CONTENT_KEYS.every((key) => Object.keys(copy[key] ?? {}).length === 0);
  const told = [...(isBlank ? [lookTexts().emptyPackage(name)] : []), ...(isChangedByHand(copy) ? [lookTexts().changedPackage(name)] : [])];
  const contrast = Object.entries(copy.palette ?? {}).flatMap(([color, [light, dark]]) =>
    [[light, lookTexts().contrastLight] as const, [dark, lookTexts().contrastDark] as const].flatMap(([hex, mode]) => {
      const ratio = lowContrast(hex);
      return ratio === undefined ? [] : [{ path: [...path, 'palette', color], message: lookTexts().lowContrast(color, mode, ratio.toFixed(2)) }];
    }),
  );
  const hints = [...told.map((message) => ({ path, message })), ...contrast].map((notice): FourNotice => ({ ...notice, isHint: true }));
  return [...hints, ...iconNotices(copy).map((notice) => ({ ...notice, path: [...path, ...notice.path] }))];
}

/** What the copies of packages written on this object have that a person should know. */
const packageNotices = (owner: JsonObject): FourNotice[] => packagesInOrder(definitionsIn(owner).packages).flatMap(({ key, copy }) => copyNotices(key, copy));

/** What a box fills and its template does not have, and the connections that ask for a port that is not there. */
function partNotices(diagram: JsonObject, shared: Definitions = NO_DEFINITIONS): FourNotice[] {
  if (formatOf(diagram, shared) < FORMAT_SIX) return [];
  const boxes = boxParts(diagram, shared);
  const elements = lookElements(diagram);
  const inBoxes = elements.flatMap(({ role, element: { id, parts }, path }): FourNotice[] => {
    const given = role === 'node' && typeof id === 'string' ? (boxes.get(id)?.given ?? {}) : undefined;
    if (!given || !isObject(parts)) return [];
    return Object.entries(parts).flatMap(([name, value]) => (Object.hasOwn(given, name) || (isObject(value) && value.kind !== undefined) ? [] : [{ path: [...path, 'parts', name], message: partsTexts().unknownPart(name, fillable(given)) }]));
  });
  const inEnds = elements.flatMap(({ role, element, path }): FourNotice[] =>
    role !== 'edge' && role !== 'relation'
      ? []
      : (['from', 'to'] as const).flatMap((end) => {
          const found = portEndIn(boxes, element[end]);
          const box = found && boxes.get(found.box);
          if (!found || found.port || box?.hasRows) return [];
          return [{ path: [...path, end], message: partsTexts().unknownPort(found.box, found.name, [...portsOf(box?.parts).keys()]) }];
        }),
  );
  return [...inBoxes, ...inEnds];
}

/** What does not stop the drawing of a diagram or of a pages file, for the panel of problems. `shared` are the definitions of the file of a page. */
export const fourNotices = (file: JsonObject, shared?: Definitions): FourNotice[] => noticesIn(file, shared, true);

/** The same without `nameNotices`, for who already has those of `lookIssues`. */
export const otherNotices = (file: JsonObject, shared?: Definitions): FourNotice[] => noticesIn(file, shared, false);

function noticesIn(file: JsonObject, shared: Definitions | undefined, hasNames: boolean): FourNotice[] {
  if (formatOf(file, shared) < FORMAT_FOUR) return [];
  const pages = inlinePages(file);
  const common = pages.length > 0 ? definitionsOf(file) : undefined;
  const ofPages = pages.flatMap(({ diagram, path }) => noticesIn(diagram, common, hasNames).map((notice) => ({ ...notice, path: [...path, ...notice.path] })));
  return [...packageNotices(file), ...(hasNames ? nameNotices(file, shared) : []), ...partNotices(file, shared), ...ofPages];
}
