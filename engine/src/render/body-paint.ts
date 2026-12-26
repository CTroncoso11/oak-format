import type { ShapeGeometry } from '../model/kinds.js';
import { BODY_LOOKS, usualLook } from '../scene/usual-look.js';
import type { NodePaint } from '../specs/common.js';
import { nodeLook, type NodeLook } from './paint.js';
import { recipeOf, type ShapeDrawing } from './shape-geometry.js';

/** The colour of a body as an end of a gradient. */
export function gradientStart(fill: string): string {
  if (fill === 'none') return 'var(--paper)';
  // The body of a composite lets the page show through: its gradient does not.
  return /^color-mix\(.*?(var\(--[\w-]+\))/.exec(fill)?.[1] ?? fill.toLowerCase();
}

/** Where the gradient of a box without `fill` starts: the colour that the theme gives to a body of these classes. */
export const usualFill = (classes: string): string => gradientStart(usualLook(BODY_LOOKS, classes.split(' '))?.fill ?? 'var(--surface)');

const textUnder = (geom: ShapeGeometry | undefined): boolean => geom !== undefined && recipeOf(geom).fit.mode === 'caption';

/** The paint of a box whose body the theme draws with these classes. The text under a figure (`geom`) is not on its gradient, nor the one of a state with others inside, which is on its band. */
export function bodyPaint(n: NodePaint, classes: string, geom?: ShapeGeometry): NodeLook {
  if (n.fillTo === undefined) return nodeLook(n);
  return nodeLook(n, { ink: !textUnder(geom) && !classes.split(' ').includes('sm-comp'), ...(n.fill === undefined ? { usual: usualFill(classes) } : {}) });
}

/** The class of the solid parts of a figure. The ones on a body with a gradient keep the colour of the theme: with the same gradient they would not be seen. */
export const solidClass = (paint: NodeLook, { parts }: ShapeDrawing): string => paint.body('oak-solid', paint.defs !== '' && parts.some((part) => part.role === 'body') ? 'stroke' : undefined);

/** The paint that a drawing uses: one without a body, as an annotation, leaves out the gradient and the text that reads on it. */
export const usedPaint = (paint: NodeLook, drawing: string): Pick<NodeLook, 'attrs' | 'defs'> =>
  paint.defs === '' || drawing.includes('oak-bf') ? paint : { attrs: paint.attrs.replace(/ data-ink="\w+"/, ''), defs: '' };
