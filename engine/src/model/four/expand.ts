import type { Definitions } from '../../specs/look.js';
import type { JsonObject } from '../model.js';
import type { FourNotice } from './types.js';

/** The document with nothing of `format 4` left but `transitions`, which the drawing reads as it reads `motions`: the same drawing said with `format 3`. The paths of its elements do not change. The same object when it uses none of it. */
export const expandFour = (diagram: JsonObject, _shared?: Definitions): JsonObject => diagram;

/** What does not stop the drawing, for the panel of problems. */
export const fourNotices = (_file: JsonObject): FourNotice[] => [];
