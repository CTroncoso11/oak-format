import type { GeometryParams, ShapeGeometry } from '../../model/kinds.js';
import type { Size } from '../../model/edit/placement.js';
import type { Box } from '../geometry.js';

/** `light` parts are white on top of the body: a window's buttons, a component's mark. */
export type ShapeRole = 'body' | 'detail' | 'solid' | 'shade' | 'light';
export type PartDash = 'dashed' | 'dotted';

export type ShapePart =
  | { tag: 'path'; d: string; role: ShapeRole; dash?: PartDash }
  | { tag: 'rect'; x: number; y: number; w: number; h: number; rx: number; role: ShapeRole; dash?: PartDash }
  | { tag: 'ellipse'; cx: number; cy: number; rx: number; ry: number; role: ShapeRole; dash?: PartDash }
  | { tag: 'glyph'; x: number; y: number; size: number; text: string; bold?: boolean; role: 'detail' | 'solid' };

/** left, top, right, bottom — pure geometry, no text padding. */
export type Insets = readonly [number, number, number, number];

export interface GeometryInput {
  box: Box;
  params: GeometryParams;
  /** Measured text block (wrapped lines), for recipes whose band follows the text. */
  text?: Size;
}

export interface GeometryBuild {
  parts: readonly ShapePart[];
  /** Index of the part that is the selection body; undefined = a hidden outline path is added. */
  body: number | undefined;
  outline: string;
  inset: Insets;
}

export type TextFit =
  | { mode: 'box' }
  | { mode: 'aspect' }
  | { mode: 'caption' }
  | { mode: 'band' }
  | { mode: 'none' };

export interface GeometryRecipe {
  build(input: GeometryInput): GeometryBuild;
  fit: TextFit;
  minSize: Size;
  /** Its outline is a rectangle, whose corners `params.radius` rounds. */
  corners?: true;
}

export type GeometryFamily<G extends ShapeGeometry> = { readonly [K in G]: GeometryRecipe };
