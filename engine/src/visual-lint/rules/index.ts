import type { Check } from '../check.js';
import type { RuleId } from '../types.js';
import { canvasClearance, containerOverflow, edgeThroughNode, geometryIntegrity, labelOverlap, nodeOverlap } from './geometry-rules.js';
import { COLOR_RULES } from './color-rules.js';
import { LAYOUT_RULES } from './layout-rules.js';
import { ambiguousCorridor, arrowheadCollision, containerBorderRun, edgeCrossing, labelDrift, labelOwnership, labelRouteClearance, legendClearance, portCrowding, routeOrientation, routeRhythm, unnecessaryBends } from './route-rules.js';
import { TEXT_RULES } from './text-rules.js';

export interface Rule {
  id: RuleId;
  run: (check: Check) => void;
  /** Its answer changes with the theme; the others look at shapes, which are the same in all of them. */
  isByTheme?: true;
}

export const STILL_RULES: readonly Rule[] = [
  { id: 'G01', run: geometryIntegrity },
  { id: 'G02', run: nodeOverlap },
  { id: 'G03', run: edgeThroughNode },
  { id: 'G04', run: labelOverlap },
  { id: 'G05', run: containerOverflow },
  { id: 'G06', run: canvasClearance },
  { id: 'R01', run: routeOrientation },
  { id: 'R02', run: edgeCrossing },
  { id: 'R03', run: ambiguousCorridor },
  { id: 'R04', run: arrowheadCollision },
  { id: 'R05', run: routeRhythm },
  { id: 'R06', run: unnecessaryBends },
  { id: 'R07', run: containerBorderRun },
  { id: 'R08', run: labelRouteClearance },
  { id: 'R09', run: labelOwnership },
  { id: 'R10', run: labelDrift },
  { id: 'R11', run: portCrowding },
  { id: 'R12', run: legendClearance },
  ...TEXT_RULES,
  ...COLOR_RULES,
  ...LAYOUT_RULES,
];
