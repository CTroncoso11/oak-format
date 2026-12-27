import { forgetAddresses } from './parts-embedded.ts';
import { stopEngines } from './service.ts';

export { OakError } from './errors.ts';
export { iconFiles, loadIconsWith, type IconFile, type IconLoader } from './icon-files.ts';
export { parse, stringify } from './language.ts';
export { mount } from './mount.ts';
export { paint, render } from './render.ts';
export { validate } from './validate.ts';
export type * from './types.ts';

/** Stops the workers and frees their memory, for a plugin that is switched off. The next drawing starts them again. */
export function close(): void {
  stopEngines();
  forgetAddresses();
}
