import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The folder of the package of the engine (holds assets/), as a path on disk. */
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
