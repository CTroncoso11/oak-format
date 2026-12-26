import { catalogEntryOfShape } from '../model/catalog.js';
import type { Size } from '../model/edit/placement.js';
import type { FreeShapeKind } from '../model/kinds.js';
import type { VisualKind } from '../model/model.js';

/* Sizes that do not depend on what an element says. */

/** Room a node of each diagram usually takes: for spacing, never for the size of a given node (that is `nodeSize`). */
export const TYPICAL_SIZE: Record<VisualKind, Size> = {
  architecture: { w: 208, h: 96 },
  flow: { w: 160, h: 56 },
  er: { w: 184, h: 96 },
  class: { w: 184, h: 104 },
  state: { w: 144, h: 48 },
};

/** A free icon. */
export const ICON_SIZE: Size = { w: 64, h: 64 };

const UNLISTED_SIZE: Partial<Record<FreeShapeKind, Size>> = {
  rect: { w: 160, h: 80 },
  ellipse: { w: 160, h: 80 },
  diamond: { w: 140, h: 100 },
  text: { w: 160, h: 24 },
  arrow: { w: 160, h: 0 },
  icon: ICON_SIZE,
};

/** Size of a shape made with a click (no drag); arrows go that far to the right. */
export function shapeDefaultSize(kind: FreeShapeKind): Size {
  const size = catalogEntryOfShape({ kind })?.size;
  return size && (size.w > 0 || size.h > 0) ? { w: size.w, h: size.h } : (UNLISTED_SIZE[kind] ?? { w: 120, h: 80 });
}