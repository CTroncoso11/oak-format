import type { Box } from '../model/model.js';
import { unionBox } from '../model/edit/placement.js';

/** Margin the diagram frame leaves around its content. */
export const PAGE_MARGIN = 10;
const MIN_WIDTH = 600;
const SIDE_PADDING = 76;

const surrounded = (b: Box, margin: number): Box => ({ x: b.x - margin, y: b.y - margin, w: b.w + 2 * margin, h: b.h + 2 * margin });

/** The page frame that holds `page` and `extra`, keeping the usual page margin around the extra box; it only grows. */
export function pageBounds(page: Box, extra: Box, margin = PAGE_MARGIN): Box {
  return unionBox([page, surrounded(extra, margin)]) ?? page;
}

/** Width of the white sheet for a diagram of `width` units. */
export const sheetWidth = (width: number): number => Math.max(width, MIN_WIDTH) + SIDE_PADDING;
