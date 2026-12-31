import type { ArrowSpeed, BackMotion, Figure, Pattern, Shadow, TitleCase, TitlePlace } from '../model/kinds.js';
import type { EdgeLine, EdgeWeight, Font, TextAlign, TextVAlign } from './style.js';

/** The look of a piece as the drawing gets it (`resolveLook`): its values are checked, and its colours are hex ones or, in its texts, names of the palette. */
export interface PieceLook {
  fill?: string;
  fillTo?: string;
  fillAngle?: number;
  stroke?: string;
  radius?: number;
  color?: string;
  line?: EdgeLine;
  dash?: number[];
  weight?: EdgeWeight;
  opacity?: number;
  textColor?: string;
  subColor?: string;
  font?: Font;
  fontSize?: number;
  align?: TextAlign;
  valign?: TextVAlign;
  shadow?: Shadow;
  shadowColor?: string;
  shadowX?: number;
  shadowY?: number;
  shadowBlur?: number;
  shadowOpacity?: number;
  glow?: number;
  glowColor?: string;
  figure?: Figure;
  iconColor?: string;
  iconFill?: string;
  titleFill?: string;
  titleCase?: TitleCase;
  titlePlace?: TitlePlace;
  rotate?: number;
  scale?: number;
  shiftX?: number;
  shiftY?: number;
  corner?: number;
  labelFill?: string;
  labelStroke?: string;
  labelColor?: string;
  labelFont?: Font;
  labelSize?: number;
}
/** By the place of each piece (`model/look/pieces.ts`). */
export type PieceLooks = Readonly<Record<string, PieceLook>>;

export interface PageLook {
  fill?: string;
  fillTo?: string;
  fillAngle?: number;
  pattern?: Pattern;
  patternColor?: string;
  patternSize?: number;
  patternMotion?: BackMotion;
  aura?: string;
  auraTo?: string;
  auraMotion?: BackMotion;
  speed?: ArrowSpeed;
  pad?: number;
  textColor?: string;
  subColor?: string;
  font?: Font;
  accent?: string;
  surface?: string;
  stroke?: string;
  series?: string[];
}
