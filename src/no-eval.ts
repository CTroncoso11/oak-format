import { config } from 'zod';

/** Without this the validator builds functions from text, which a strict content policy reports. It has to come before the first schema of the engine. */
config({ jitless: true });
