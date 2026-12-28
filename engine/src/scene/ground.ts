import { gradientStart } from '../render/body-paint.js';
import { GRADIENT_ID, fillInk, gradientInk, type Ink } from '../render/gradient.js';
import { inTheme, type Tones } from '../render/palette.js';
import { INK_HEX, inkColor } from '../render/text-style.js';
import { attributeOf, classesOf, type MarkupElement } from '../motion/markup.js';
import { isHexColor, isSeeThrough } from '../specs/color.js';
import { isCaption, type BodyParts } from './parts.js';
import type { ScenePiece, SceneValue } from './types.js';
import { FIXED_TEXTS, GLASS_FILL, drawnText, usualText } from './usual-look.js';

/*
 * What is over the background of a box, for each background that it may have. The still drawing chooses it once, in the renderer of each
 * kind of box (`nodeLook` and `headerInk` of src/render), and here it is the same choice: a box ends as if the file said its last look.
 */

type Paint = SceneValue | undefined;

/** The tone that reads on a background, when one does in every theme. */
export function inkOver(fill: Paint, fillTo: Paint): Ink | undefined {
  if (isHexColor(fillTo)) return gradientInk(gradientStart(String(fill)), fillTo);
  return isHexColor(fill) ? fillInk(fill) : undefined;
}

export class Ground {
  private readonly withColor: boolean;
  private readonly withGradient: boolean;

  /** `type`: the one of the diagram. The figures of er and class only follow a gradient, and a text under its figure is not on it. */
  constructor(
    private readonly piece: ScenePiece,
    private readonly group: MarkupElement,
    { fill }: BodyParts,
    type: string | undefined,
    private readonly tones: Tones,
  ) {
    const follows = !piece.band && !piece.fixedInk;
    this.withColor = follows && type !== 'er' && type !== 'class' && !(type === 'sequence' && isCaption(group));
    this.withGradient = follows && fill.length > 0 && !isCaption(group);
  }

  /** The `data-ink` of the box. */
  ink(fill: Paint, fillTo: Paint): Ink | undefined {
    return (fillTo ? this.withGradient : this.withColor) ? inkOver(fill, fillTo) : undefined;
  }

  /** The same in a dark page, where a colour of a palette is another. */
  inkInDark = (fill: Paint, fillTo: Paint): Ink | undefined => this.ink(this.dark(fill), this.dark(fillTo));

  /** What goes over a background: when it is not the same in a light page and in a dark one, `join` makes one value of both. */
  inPages(fill: Paint, fillTo: Paint, say: (fill: Paint, fillTo: Paint) => string, join = inTheme): string {
    const light = say(fill, fillTo);
    const dark = this.tones.isEmpty ? light : say(this.dark(fill), this.dark(fillTo));
    return light === dark ? light : join(light, dark);
  }

  private dark = (color: Paint): Paint => (typeof color === 'string' ? this.tones.darkOf(color) : color);

  /** The colour of a text; `ink` is the `textColor` that is seen. */
  textOf = (el: MarkupElement, ink: Paint, fill: Paint, fillTo: Paint): string => this.inPages(fill, fillTo, (...seen) => this.textOver(el, ink, ...seen));

  private textOver(el: MarkupElement, ink: Paint, fill: Paint, fillTo: Paint): string {
    const { look, rest, band } = this.piece;
    const classes = classesOf(el).filter((name) => name !== 'oak-bf');
    const isFixed = FIXED_TEXTS.some((name) => classes.includes(name));
    if (!isFixed && ink !== undefined && (look.textColor !== undefined || ink !== rest.textColor)) return String(ink);
    if (band) {
      const isPainted = look.fill !== undefined || fill !== rest.fill || Boolean(fillTo);
      return isPainted ? inkColor(inkOver(fill, fillTo)) : usualText(classes).usual;
    }
    // The figures of C4 have their white written in the text itself.
    if (attributeOf(el, 'style')?.includes('fill:')) return fillTo || isSeeThrough(fill) ? inkColor(inkOver(fill, fillTo)) : INK_HEX.light;
    const seen = this.ink(fill, fillTo);
    if (classes.includes('oak-glyph') && seen !== 'light' && !fillTo && isHexColor(fill)) return fill;
    return drawnText(classes, { classes: classesOf(this.group), ink: seen, style: fillTo ? `#${GRADIENT_ID}` : isSeeThrough(fill) ? GLASS_FILL : undefined });
  }
}
