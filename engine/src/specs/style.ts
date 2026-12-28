import { dslTexts } from '../i18n/dsl.js';
import { lookTexts } from '../i18n/look.js';
import { z } from 'zod';
import {
  ARROW_MOTIONS,
  ARROW_SPEEDS,
  CLASS_RELATION_KINDS,
  EDGE_LINES,
  EDGE_MARKERS,
  EDGE_ROUTES,
  EDGE_WEIGHTS,
  FONTS,
  FREE_DIRECTIONS,
  SHADOWS,
  TEXT_ALIGNS,
  TEXT_VALIGNS,
  TRAVELS,
  WEIGHT_MAX,
  WEIGHT_MIN,
  type ArrowSpeed,
  type ClassRelationKind,
  type EdgeLine,
  type EdgeMarker,
  type EdgeWeightName,
  type FreeDirection,
  type Shadow,
  type Travel,
} from '../model/kinds.js';
import { GRADIENT_ANGLE_MAX, HEAD_SIZE_MAX, HEAD_SIZE_MIN, RADIUS_MAX, SHADOW_BLUR_MAX, SHADOW_SHIFT_MAX } from '../model/limits.js';
import { boxMotionProblem, carryProblem, dashProblem, everyProblem, isBoxMotion, isDash, isEvery, motionProblem } from '../model/look/table.js';
import { HEX_COLOR, LOOK_NAME, PALETTE, SOLID_HEX, isSeeThrough, isWrittenColor, type PaletteName } from './color.js';
import { FONT_SIZE_MAX, FONT_SIZE_MIN } from './font-size.js';

/* Style field schemas of the spec. Free of Node-only imports (no icons, no tech catalogue) so the command core and the web can validate with them. */

export const StatusSchema = z.enum(['exist', 'prop', 'risk', 'open']);
export type Status = z.infer<typeof StatusSchema>;

export const ShapeColorSchema = z.enum(Object.keys(PALETTE) as [PaletteName, ...PaletteName[]]);
export type ShapeColor = z.infer<typeof ShapeColorSchema>;

/** The colour of a background or of a border, which can have transparency. */
export const HexColorSchema = z.string().regex(HEX_COLOR, { error: () => dslTexts().spec.freeColor, abort: true });
export type HexColor = z.infer<typeof HexColorSchema>;

const solidOr = (other: () => string) => ({ input }: { input?: unknown }): string => (isSeeThrough(input) ? lookTexts().solidPaint : other());
/** `abort` makes a non-hex value fail the whole check, so a union with it (PaintSchema) gives its own message. */
export const SolidColorSchema = z.string().regex(SOLID_HEX, { error: solidOr(() => dslTexts().spec.solidColor), abort: true });

/** A palette name (`teal`, `red`…) or a free colour `#rrggbb`. */
export const PaintSchema = z.union([ShapeColorSchema, SolidColorSchema], { error: solidOr(() => dslTexts().spec.paint) });
export type Paint = z.infer<typeof PaintSchema>;

export const NamedPaintSchema = z.string({ error: () => lookTexts().paint }).refine(isWrittenColor, { error: () => lookTexts().paint });
/** Whether a free shape is filled; its colour is `color`. */
export const ShapeFillSchema = z.boolean();

export const EdgeRouteSchema = z.enum(EDGE_ROUTES);
export type EdgeRoute = z.infer<typeof EdgeRouteSchema>;
export const EdgeLineSchema = z.enum(EDGE_LINES);
export type { EdgeLine };
export const EdgeMarkerSchema = z.enum(EDGE_MARKERS);
export type { EdgeMarker };
export const FreeDirectionSchema = z.enum(FREE_DIRECTIONS);
export type { FreeDirection };
export const ClassRelationKindSchema = z.enum(CLASS_RELATION_KINDS);
export type { ClassRelationKind };

export const EdgeWeightNameSchema = z.enum(EDGE_WEIGHTS);
export type { EdgeWeightName };
export { WEIGHT_MAX, WEIGHT_MIN };
const weightError = (): string => lookTexts().weight(WEIGHT_MIN, WEIGHT_MAX);
/** Width of a line: a name or a number of pixels. */
export const EdgeWeightSchema = z.union([EdgeWeightNameSchema, z.number().min(WEIGHT_MIN, { error: weightError }).max(WEIGHT_MAX, { error: weightError })], { error: weightError });
export type EdgeWeight = z.infer<typeof EdgeWeightSchema>;

const opacityError = (): string => lookTexts().opacity;
export const OpacitySchema = z.number({ error: opacityError }).min(0, { error: opacityError }).max(1, { error: opacityError });

export const EdgeSideSchema = z.enum(['top', 'right', 'bottom', 'left']);
export type EdgeSide = z.infer<typeof EdgeSideSchema>;

export const ShadowSchema = z.enum(SHADOWS);
export type { Shadow };
export const ArrowMotionSchema = z.enum(ARROW_MOTIONS);
export type { ArrowMotion } from '../model/kinds.js';
export const ArrowSpeedSchema = z.enum(ARROW_SPEEDS);
export type { ArrowSpeed };
export const TravelSchema = z.enum(TRAVELS);
export type { Travel };

/** What moves along a line, or an animation of the file by its name. */
export const LineMotionSchema = z.string({ error: () => motionProblem(undefined) }).refine((v) => LOOK_NAME.test(v), { error: ({ input }) => motionProblem(input) });
/** `none` or an animation of the file. */
export const BoxMotionSchema = z.string({ error: () => boxMotionProblem(undefined) }).refine(isBoxMotion, { error: ({ input }) => boxMotionProblem(input) });

const inRange = (key: string, min: number, max: number): z.ZodNumber => {
  const error = (): string => lookTexts().between(key, min, max);
  return z.number({ error }).min(min, { error }).max(max, { error });
};
export const ShadowShiftSchema = (key: 'shadowX' | 'shadowY'): z.ZodNumber => inRange(key, -SHADOW_SHIFT_MAX, SHADOW_SHIFT_MAX);
export const ShadowBlurSchema = inRange('shadowBlur', 0, SHADOW_BLUR_MAX);
export const ShadowOpacitySchema = inRange('shadowOpacity', 0, 1);
export const RadiusSchema = inRange('radius', 0, RADIUS_MAX);
export const GradientAngleSchema = inRange('fillAngle', 0, GRADIENT_ANGLE_MAX);
export const HeadSizeSchema = inRange('headSize', HEAD_SIZE_MIN, HEAD_SIZE_MAX);
/** Lengths of the lines and the gaps, in turns. */
export const DashSchema = z.array(z.number(), { error: () => dashProblem(undefined) }).refine(isDash, { error: ({ input }) => dashProblem(input) });
export const EverySchema = z.number({ error: () => everyProblem(undefined) }).refine(isEvery, { error: ({ input }) => everyProblem(input) });
export const CarrySchema = z.string({ error: () => carryProblem(undefined) }).refine((v) => LOOK_NAME.test(v), { error: ({ input }) => carryProblem(input) });

export const ROTATE_LIMIT = 360;
/** Degrees clockwise around the centre of the box. */
export const RotateSchema = z
  .number()
  .min(-ROTATE_LIMIT, { error: () => dslTexts().spec.rotateRange(ROTATE_LIMIT) })
  .max(ROTATE_LIMIT, { error: () => dslTexts().spec.rotateRange(ROTATE_LIMIT) });

/** Shadow and turn of a box; the saved position and size stay those of the unrotated box. */
export const EffectsShape = {
  shadow: ShadowSchema.optional(),
  shadowColor: SolidColorSchema.optional(),
  shadowX: ShadowShiftSchema('shadowX').optional(),
  shadowY: ShadowShiftSchema('shadowY').optional(),
  shadowBlur: ShadowBlurSchema.optional(),
  shadowOpacity: ShadowOpacitySchema.optional(),
  rotate: RotateSchema.optional(),
};
export interface Effects {
  shadow?: Shadow;
  /** These five change the shadow; without `shadow` they start from `soft`, and with `none` they do nothing. */
  shadowColor?: HexColor;
  shadowX?: number;
  shadowY?: number;
  shadowBlur?: number;
  shadowOpacity?: number;
  rotate?: number;
}

/** Movement of a connection; unset follows the motion preset. */
export const EdgeMotionShape = {
  motion: LineMotionSchema.optional(),
  speed: ArrowSpeedSchema.optional(),
  travel: TravelSchema.optional(),
};
export interface EdgeMotion {
  /** One of Oak (`isArrowMotion`) or the name of an animation of the file, which never goes to the SVG. */
  motion?: string;
  speed?: ArrowSpeed;
  travel?: Travel;
}

/** A packet that always passes through a connection; it goes with its `speed` and its `travel`. */
export const CargoShape = {
  carry: CarrySchema.optional(),
  every: EverySchema.optional(),
};
export interface Cargo {
  /** Name of a packet of the file. */
  carry?: string;
  /** Milliseconds between two of them; `CARRY_EVERY_MS` when it is not set. */
  every?: number;
}

export const Z_LIMIT = 1_000_000;
export const ZSchema = z.number().int({ error: () => dslTexts().spec.zInteger }).min(-Z_LIMIT, { error: () => dslTexts().spec.zRange }).max(Z_LIMIT, { error: () => dslTexts().spec.zRange });

export const FontSchema = z.enum(FONTS);
export type Font = z.infer<typeof FontSchema>;
export const TextAlignSchema = z.enum(TEXT_ALIGNS);
export type TextAlign = z.infer<typeof TextAlignSchema>;
export const TextVAlignSchema = z.enum(TEXT_VALIGNS);
export type TextVAlign = z.infer<typeof TextVAlignSchema>;

export const FontSizeSchema = z
  .number()
  .min(FONT_SIZE_MIN, { error: () => dslTexts().spec.fontSizeRange(FONT_SIZE_MIN, FONT_SIZE_MAX) })
  .max(FONT_SIZE_MAX, { error: () => dslTexts().spec.fontSizeRange(FONT_SIZE_MIN, FONT_SIZE_MAX) });

/** Text look of a box; unset fields keep the theme's look. */
export const TextStyleShape = {
  textColor: PaintSchema.optional(),
  font: FontSchema.optional(),
  fontSize: FontSizeSchema.optional(),
  align: TextAlignSchema.optional(),
  valign: TextVAlignSchema.optional(),
};
export interface TextStyle {
  textColor?: Paint;
  font?: Font;
  fontSize?: number;
  align?: TextAlign;
  valign?: TextVAlign;
}
