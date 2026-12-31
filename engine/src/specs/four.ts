import { z } from 'zod';
import type { PageLook, PieceLooks } from './dress.js';
import { lookTexts } from '../i18n/look.js';
import { PACKAGES_BYTES_MAX, PACKAGES_MAX } from '../model/four/limits.js';
import { effectProblems, jsonBytes, packageProblems, templateProblems, transitionProblems, valueProblems } from '../model/four/rules.js';
import { STATE_TRANSITIONS, type EffectDefinition, type PackageCopy, type PackagePalette, type Template, type TransitionDefinition } from '../model/four/types.js';
import { isParts, type Parts } from '../model/four/parts.js';
import { isNameRef } from '../model/look/table.js';
import { named } from './look.js';

/* The definitions of format 4: values, templates, transitions, effects and packages, as the person wrote them. */

export const ValuesSchema = named<string>(valueProblems, (max) => lookTexts().tooManyValues(max));
export const TemplatesSchema = named<Template>(templateProblems, (max) => lookTexts().tooManyTemplates(max));
export const TransitionsSchema = named<TransitionDefinition>(transitionProblems, (max) => lookTexts().tooManyTransitions(max));
export const EffectsSchema = named<EffectDefinition>(effectProblems, (max) => lookTexts().tooManyEffects(max));

const isUnderWeight = (packages: Record<string, PackageCopy>): boolean => Object.values(packages).reduce((sum, copy) => sum + jsonBytes(copy), 0) <= PACKAGES_BYTES_MAX;
export const PackagesSchema = named<PackageCopy>(packageProblems, (max) => lookTexts().tooManyPackages(max), PACKAGES_MAX).refine(isUnderWeight, { error: () => lookTexts().packagesTooBig(PACKAGES_BYTES_MAX / 1024) });

/* In a diagram they are what the drawing takes: a file of before can say these words for something else, and `readDiagram` is who refuses a bad one. */

export const TransitionsShape = { transitions: TransitionsSchema.optional().catch(undefined) };
export const StateTransitionsShape = { [STATE_TRANSITIONS]: TransitionsSchema.optional().catch(undefined) };
export const FourBaseShape = {
  values: ValuesSchema.optional().catch(undefined),
  templates: TemplatesSchema.optional().catch(undefined),
  effects: EffectsSchema.optional().catch(undefined),
  packages: PackagesSchema.optional().catch(undefined),
  /** What `resolveLook` leaves: the colours of the packages for the names of the palette. */
  palette: z.custom<PackagePalette>().optional().catch(undefined),
  /** And what `format 5` draws over each piece and behind all of them. */
  pieceLooks: z.custom<PieceLooks>().optional().catch(undefined),
  pageLook: z.custom<PageLook>().optional().catch(undefined),
};
export const FourDefinitionsShape = { ...FourBaseShape, ...TransitionsShape };

/** The name of a template, or of one of a package: `brand.service`. */
export const AsShape = {
  as: z.string().refine(isNameRef).optional().catch(undefined),
  /** What `expandFour` leaves of the parts of its template and its own ones. */
  drawnParts: z.custom<Parts>(isParts).optional().catch(undefined),
};
