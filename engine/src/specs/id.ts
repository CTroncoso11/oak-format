import { z } from 'zod';
import { dslTexts } from '../i18n/dsl.js';
import { ID_PATTERN } from '../model/ids.js';

export const Id = z.string().min(1).regex(ID_PATTERN, { error: () => dslTexts().spec.badId });
