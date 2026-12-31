import { LOOK_NAME, isPaletteName } from '../../specs/color.js';
import { iconHolders } from '../icons/holders.js';
import { OWN_PREFIX, isOwnIcon } from '../icons/own.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { DEFINITION_KEYS } from './definitions.js';
import { firstDataUse } from './newer.js';
import { FORMAT_DATA, FORMAT_FIVE, FORMAT_FOUR, FORMAT_SIX, FORMAT_STYLES, isNewSelector, meantFormat } from './rules.js';
import { firstDressed, firstNewInElements } from './pieces.js';
import { boxesIn, inlinePages, lookElements, type LookElement } from './elements.js';
import { SHADOW_DETAILS, isNewLookKey, isOwnMotion, isPackageRef, type LookRole } from './table.js';
import { definitionRefs, diagramRefs, type Ref } from '../four/refs.js';
import { FOUR_KEYS } from '../four/types.js';
import { stepsWithActions } from '../scene/groups.js';
import { actionKeys, walkJsonActions } from '../scene/walk.js';
import { entriesOf } from '../read-json.js';

/** The fields that came with the format, in every element and in each kind of them. */
const NEW_FIELDS = ['class', 'opacity', 'travel', 'dash', 'fillTo', 'fillAngle', ...SHADOW_DETAILS, 'headSize', 'carry', 'every'] as const;
const NEW_IN_ROLE: Record<LookRole, readonly string[]> = { node: ['line', 'weight', 'radius'], edge: [], relation: ['color', 'weight'], shape: [], arrow: [] };

const isLookName = (v: Json | undefined): boolean => typeof v === 'string' && LOOK_NAME.test(v);
const isOwnColor = (v: Json | undefined): boolean => isLookName(v) && !isPaletteName(v);

function newField({ role, element }: LookElement): string | undefined {
  const names = role === 'node' ? (['fill', 'stroke'] as const) : [];
  return (
    [...NEW_FIELDS, ...NEW_IN_ROLE[role]].find((key) => element[key] !== undefined) ??
    (typeof element.weight === 'number' ? 'weight' : undefined) ??
    ((element.motion === 'none' && (role === 'node' || role === 'shape')) || isOwnMotion(element.motion) ? 'motion' : undefined) ??
    (['color', 'textColor'] as const).find((key) => isOwnColor(element[key])) ??
    names.find((key) => isLookName(element[key]))
  );
}

/** The first thing of the `animate` block that came with the format: the preset of the actions, a step that has them or one without elements. */
function newInAnimate({ animate }: JsonObject): LookElement['path'] | undefined {
  if (!isObject(animate)) return undefined;
  if (animate.preset === 'scene') return ['animate', 'preset'];
  const steps = Array.isArray(animate.steps) ? animate.steps : [];
  const at = steps.findIndex((step) => isObject(step) && (step.actions !== undefined || step.ids === undefined));
  if (at < 0) return undefined;
  const step = steps[at];
  return ['animate', 'steps', at, ...(isObject(step) && step.actions !== undefined ? ['actions'] : [])];
}

/** A place of a file and the format that it needs. */
export interface FormatUse {
  path: LookElement['path'];
  format: number;
  /** A word that a file of before could have for nothing: it is told, and the file is not wrong. */
  isHint?: true;
}

/** The first box that was meant as a definition of a format after `known`. The file may be right, so it is told and never changed. */
export function firstMeant(file: JsonObject, known = 1): FormatUse | undefined {
  for (const { role, element, path } of lookElements(file)) {
    const label = element.label ?? element.title;
    const format = role === 'node' && typeof element.id === 'string' && typeof label === 'string' ? meantFormat(element.id, label) : undefined;
    if (format !== undefined && format > known) return { path, format };
  }
  for (const page of inlinePages(file)) {
    const meant = firstMeant(page.diagram, known);
    if (meant) return { ...meant, path: [...page.path, ...meant.path] };
  }
  return undefined;
}

/** The path of the first thing of a diagram or a pages file that came with `format 2`; undefined when it has none. */
function firstLookUse(file: JsonObject): LookElement['path'] | undefined {
  const definitions = DEFINITION_KEYS.find((key) => file[key] !== undefined);
  if (definitions) return [definitions];
  for (const item of lookElements(file)) {
    const key = newField(item);
    if (key) return [...item.path, key];
  }
  const animated = newInAnimate(file);
  if (animated) return animated;
  const own = iconHolders(file).find(({ holder }) => isOwnIcon(holder.icon));
  if (own) return [...own.path, 'icon'];
  for (const page of inlinePages(file)) {
    const use = firstLookUse(page.diagram);
    if (use) return [...page.path, ...use];
  }
  return undefined;
}

function firstData(file: JsonObject): LookElement['path'] | undefined {
  const own = firstDataUse(file);
  if (own) return own;
  for (const page of inlinePages(file)) {
    const use = firstDataUse(page.diagram);
    if (use) return [...page.path, ...use];
  }
  return undefined;
}

/** The new part of an animation, or of a point of it. */
export const NEW_IN_MOTION = ['burstColor', 'burstFigure', 'ripple', 'shine'] as const;
export const NEW_IN_LOOK = ['blur', 'glow'] as const;

const keyIn = (owner: Json | undefined, keys: readonly string[]): string[] => {
  const key = isObject(owner) ? keys.find((name) => owner[name] !== undefined) : undefined;
  return key === undefined ? [] : [key];
};

/** The first new thing of the definitions of `format 2` and `format 3`. */
function newInDefinitions(owner: JsonObject): LookElement['path'][] {
  const inStyles = entriesOf(owner.styles).flatMap(([selector, rule]) => keyIn(rule, ['class']).map((key) => ['styles', selector, key]));
  const inMotions = entriesOf(owner.motions).flatMap(([name, motion]) => {
    const frames = isObject(motion) && Array.isArray(motion.frames) ? motion.frames : [];
    return [...keyIn(motion, NEW_IN_MOTION).map((key) => ['motions', name, key]), ...frames.flatMap((frame, i) => keyIn(frame, NEW_IN_LOOK).map((key) => ['motions', name, 'frames', i, key]))];
  });
  const named = definitionRefs(owner).filter(isPackageName);
  return [...inStyles, ...inMotions, ...named.map(({ path }) => path)];
}

/** `brand.critical`. An icon can have a dot in its name in the catalogue, so only an own one tells it. */
const isPackageName = ({ kind, value }: Ref): boolean => (kind === 'icons' ? value.startsWith(OWN_PREFIX) && isPackageRef(value.slice(OWN_PREFIX.length)) : kind !== 'text' && isPackageRef(value));

const newInActions = (diagram: JsonObject): LookElement['path'][] =>
  stepsWithActions(diagram).flatMap(({ step, path }) =>
    walkJsonActions(step).flatMap(({ action, path: at }) => [
      ...(action.do === 'run' ? [[...path, ...actionKeys(at), 'do']] : []),
      ...keyIn(action.look, NEW_IN_LOOK).map((key) => [...path, ...actionKeys(at), 'look', key]),
    ]),
  );

/** The first thing of a diagram or a pages file that came with `format 4`; undefined when it has none. A `{{name}}` is a text of always without the `value` that it says. */
function firstFour(file: JsonObject): LookElement['path'] | undefined {
  const definition = FOUR_KEYS.find((key) => file[key] !== undefined && !(key === 'transitions' && Array.isArray(file.transitions)));
  if (definition) return [definition];
  const [inside] = newInDefinitions(file);
  if (inside) return inside;
  if (file.pageTransition !== undefined) return ['pageTransition'];
  const box = boxesIn(file).find(({ element }) => element.as !== undefined);
  if (box) return [...box.path, 'as'];
  const [action] = newInActions(file);
  if (action) return action;
  const named = diagramRefs(file).find((ref) => ref.kind === 'transitions' || isPackageName(ref));
  if (named) return named.path;
  for (const page of inlinePages(file)) {
    const use = firstFour(page.diagram);
    if (use) return [...page.path, ...use];
  }
  return undefined;
}

/** The first new selector or property of the styles of a file, of its packages and of its templates. */
function newInStyles(owner: JsonObject): LookElement['path'] | undefined {
  for (const [selector, rule] of entriesOf(owner.styles)) {
    if (isNewSelector(selector)) return ['styles', selector];
    const key = isObject(rule) ? Object.keys(rule).find(isNewLookKey) : undefined;
    if (key !== undefined) return ['styles', selector, key];
  }
  for (const [name, template] of entriesOf(owner.templates)) {
    const key = isObject(template) ? Object.keys(template).find((field) => field !== 'rotate' && isNewLookKey(field)) : undefined;
    if (key !== undefined) return ['templates', name, key];
  }
  for (const [name, copy] of entriesOf(owner.packages)) {
    const use = isObject(copy) ? newInStyles(copy) : undefined;
    if (use) return ['packages', name, ...use];
  }
  return undefined;
}

function firstFive(file: JsonObject): FormatUse | undefined {
  const sure = newInStyles(file);
  if (sure) return { path: sure, format: FORMAT_FIVE };
  const own = firstNewInElements(file) ?? firstDressed(file);
  if (own) return { path: own, format: FORMAT_FIVE, isHint: true };
  for (const page of inlinePages(file)) {
    const use = firstFive(page.diagram);
    if (use) return { ...use, path: [...page.path, ...use.path] };
  }
  return undefined;
}

/** The first template with parts, or the first box that fills them. */
function firstSix(file: JsonObject): FormatUse | undefined {
  const inTemplates = (owner: JsonObject): LookElement['path'] | undefined => entriesOf(owner.templates).flatMap(([name, template]) => (isObject(template) && template.parts !== undefined ? [['templates', name, 'parts']] : []))[0];
  const own = inTemplates(file);
  if (own) return { path: own, format: FORMAT_SIX };
  for (const [name, copy] of entriesOf(file.packages)) {
    const use = isObject(copy) ? inTemplates(copy) : undefined;
    if (use) return { path: ['packages', name, ...use], format: FORMAT_SIX };
  }
  const box = boxesIn(file).find(({ element }) => element.parts !== undefined);
  if (box) return { path: [...box.path, 'parts'], format: FORMAT_SIX, isHint: true };
  for (const page of inlinePages(file)) {
    const use = firstSix(page.diagram);
    if (use) return { ...use, path: [...page.path, ...use.path] };
  }
  return undefined;
}

/** The first thing that needs the highest format of all that a diagram or a pages file uses after `known`; undefined when it has none. */
export function firstUse(file: JsonObject, known = 1): FormatUse | undefined {
  const six = known < FORMAT_SIX ? firstSix(file) : undefined;
  if (six) return six;
  const five = known < FORMAT_FIVE ? firstFive(file) : undefined;
  if (five) return five;
  const four = known < FORMAT_FOUR ? firstFour(file) : undefined;
  if (four) return { path: four, format: FORMAT_FOUR };
  const data = known < FORMAT_DATA ? firstData(file) : undefined;
  if (data) return { path: data, format: FORMAT_DATA };
  const look = known < FORMAT_STYLES ? firstLookUse(file) : undefined;
  return look && { path: look, format: FORMAT_STYLES };
}

/** The smallest format that can read a diagram or a pages file; undefined when it has nothing that needs one. */
export const neededFormat = (diagram: JsonObject): number | undefined => firstUse(diagram)?.format;

/** The file with this format on its root, next to its type. */
export function withFormat(file: JsonObject, format: number): JsonObject {
  if (file.format !== undefined || file.type === undefined) return { ...file, format };
  const { type, ...rest } = file;
  return { type, format, ...rest };
}

/** The file with the format it needs on its root; the same object when it already has it, and never a smaller one. */
export function raiseFormat(file: JsonObject): JsonObject {
  const format = neededFormat(file);
  return format === undefined || (typeof file.format === 'number' && file.format >= format) ? file : withFormat(file, format);
}
