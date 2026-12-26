import { z } from 'zod';
import { dslTexts } from '../i18n/dsl.js';

export const Id = z.string().min(1).regex(/^[A-Za-z0-9_.-]+$/, { error: () => dslTexts().spec.badId });
