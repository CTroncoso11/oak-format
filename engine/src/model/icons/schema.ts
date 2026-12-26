import { z } from 'zod';
import { ICON_LIB_IDS } from './types.js';

export const IconLicenceSchema = z.object({
  holder: z.string(),
  terms: z.string(),
  url: z.string(),
  source: z.string(),
  sourceLicence: z.string(),
  trademark: z.string(),
});

export const IconLibMetaSchema = z.object({
  id: z.enum(ICON_LIB_IDS),
  label: z.string(),
  status: z.enum(['ready', 'blocked']),
  reason: z.string().optional(),
  substitutes: z.array(z.string()).optional(),
  count: z.number().int().nonnegative(),
  shards: z.number().int().nonnegative(),
  categories: z.array(z.string()),
  version: z.string(),
  skipped: z.number().int().nonnegative(),
  licence: IconLicenceSchema,
});

export const IconManifestSchema = z.object({
  libs: z.array(IconLibMetaSchema),
});

export const IconIndexRowSchema = z.tuple([
  z.string(),
  z.string(),
  z.number().int().nonnegative(),
  z.number().int().nonnegative(),
  z.string(),
]);

export const IconIndexFileSchema = z.object({
  lib: z.enum(ICON_LIB_IDS),
  version: z.string(),
  rows: z.array(IconIndexRowSchema),
});

export const IconBodySchema = z.object({
  vb: z.string(),
  body: z.string(),
});

export const IconBodiesFileSchema = z.object({
  lib: z.enum(ICON_LIB_IDS),
  shard: z.number().int().nonnegative(),
  icons: z.record(z.string(), IconBodySchema),
});
