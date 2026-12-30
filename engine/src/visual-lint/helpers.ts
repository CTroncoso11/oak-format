/** What is painted and is not a thing of the drawing: copies for a shadow, the wide line for the pointer, the room of an animation. */
const HELPERS = ['oak-cast', 'oak-hit', 'oak-march', 'oak-cargo', 'oak-packets', 'oak-caption', 'oak-cast-room', 'ann-hit', 'oak-ann-hit', 'oak-spotlight'];

/** `has`: whether the element has a class. */
export const isHelper = (has: (name: string) => boolean): boolean => HELPERS.some(has);

/** The elements that paint nothing where they are. */
export const HIDDEN: ReadonlySet<string> = new Set(['defs', 'marker', 'symbol', 'clipPath', 'mask', 'pattern', 'linearGradient', 'radialGradient', 'filter', 'style', 'script', 'title', 'desc', 'metadata', 'animate', 'animateTransform', 'animateMotion', 'set']);
