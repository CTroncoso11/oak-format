import { LOOK_NAME, isPaletteName } from '../../specs/color.js';
import { iconHolders } from '../icons/holders.js';
import { isOwnIcon } from '../icons/own.js';
import { FORMAT_STYLES } from '../../specs/look.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import { DEFINITION_KEYS } from './definitions.js';
import { looksDefined } from './rules.js';
import { inlinePages, lookElements, type LookElement } from './elements.js';
import { SHADOW_DETAILS, isOwnMotion, type LookRole } from './table.js';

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

/** The path of the first box that was meant as a definition. The file may be right, so it is told and never changed. */
export function firstMeant(file: JsonObject): LookElement['path'] | undefined {
  const box = lookElements(file).find(({ role, element }) => {
    const label = element.label ?? element.title;
    return role === 'node' && typeof element.id === 'string' && typeof label === 'string' && looksDefined(element.id, label);
  });
  if (box) return box.path;
  for (const page of inlinePages(file)) {
    const meant = firstMeant(page.diagram);
    if (meant) return [...page.path, ...meant];
  }
  return undefined;
}

/** The path of the first thing of a diagram or a pages file that came with the format; undefined when it has none. */
export function firstUse(file: JsonObject): LookElement['path'] | undefined {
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
    const use = firstUse(page.diagram);
    if (use) return [...page.path, ...use];
  }
  return undefined;
}

/** The smallest format that can read a diagram or a pages file; undefined when it has nothing that needs one. */
export const neededFormat = (diagram: JsonObject): number | undefined => (firstUse(diagram) ? FORMAT_STYLES : undefined);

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
