import type { Family, Profile, RuleId, Severity } from './types.js';

/** What each profile asks for. The names say the unit: `Px` is the screen, `U` the drawing. */
export interface Limits {
  canvasPx: number;
  labelRoutePx: number;
  routeNodePx: number;
  headGapPx: number;
  microU: number;
  interiorU: number;
  bends: number;
  detour: number;
  fontMainPx: number;
  fontSmallPx: number;
  fontFloorPx: number;
  legendPx: number;
  density: number;
  packetPx: number;
  packetSeen: number;
}

export const LIMITS: Record<Profile, Limits> = {
  draft: { canvasPx: 4, labelRoutePx: 1, routeNodePx: 1, headGapPx: 0, microU: 4, interiorU: 8, bends: 4, detour: 1.8, fontMainPx: 8, fontSmallPx: 6, fontFloorPx: 6, legendPx: 1, density: 0.9, packetPx: 2, packetSeen: 0.5 },
  standard: { canvasPx: 8, labelRoutePx: 2, routeNodePx: 3, headGapPx: 2, microU: 8, interiorU: 16, bends: 2, detour: 1.35, fontMainPx: 12, fontSmallPx: 9, fontFloorPx: 6, legendPx: 2, density: 0.8, packetPx: 4, packetSeen: 0.7 },
  presentation: { canvasPx: 16, labelRoutePx: 4, routeNodePx: 5, headGapPx: 3, microU: 8, interiorU: 16, bends: 2, detour: 1.3, fontMainPx: 16, fontSmallPx: 12, fontFloorPx: 9, legendPx: 4, density: 0.7, packetPx: 6, packetSeen: 0.8 },
  strict: { canvasPx: 12, labelRoutePx: 4, routeNodePx: 4, headGapPx: 3, microU: 8, interiorU: 16, bends: 2, detour: 1.35, fontMainPx: 12, fontSmallPx: 10, fontFloorPx: 8, legendPx: 4, density: 0.75, packetPx: 4, packetSeen: 0.8 },
};

export interface RuleInfo {
  id: RuleId;
  name: string;
  /** It gives an opinion about the design: it never blocks. */
  isAdvice?: true;
}

const rule = (id: RuleId, name: string, isAdvice?: true): RuleInfo => ({ id, name, ...(isAdvice ? { isAdvice } : {}) });

export const RULES: readonly RuleInfo[] = [
  rule('G01', 'geometry-integrity'),
  rule('G02', 'node-overlap'),
  rule('G03', 'edge-through-node'),
  rule('G04', 'label-overlap'),
  rule('G05', 'container-overflow'),
  rule('G06', 'canvas-clearance'),
  rule('R01', 'route-orientation'),
  rule('R02', 'edge-crossing'),
  rule('R03', 'ambiguous-corridor'),
  rule('R04', 'arrowhead-collision'),
  rule('R05', 'route-rhythm'),
  rule('R06', 'unnecessary-bends'),
  rule('R07', 'container-border-run'),
  rule('R08', 'label-route-clearance'),
  rule('R09', 'label-ownership'),
  rule('R10', 'label-drift'),
  rule('R11', 'port-crowding'),
  rule('R12', 'legend-clearance'),
  rule('T01', 'effective-font-size'),
  rule('T02', 'text-overflow'),
  rule('T03', 'text-truncation'),
  rule('T04', 'typographic-hierarchy', true),
  rule('C01', 'text-contrast'),
  rule('C02', 'non-text-contrast'),
  rule('C03', 'semantic-color-conflict'),
  rule('C04', 'dark-mode-compatibility'),
  rule('C05', 'palette-consistency', true),
  rule('P01', 'alignment', true),
  rule('P02', 'inconsistent-spacing', true),
  rule('P03', 'visual-density', true),
  rule('P04', 'excessive-whitespace', true),
  rule('P05', 'visual-balance', true),
  rule('M01', 'animation-collision'),
  rule('M02', 'motion-readability'),
  rule('M03', 'packet-visibility'),
  rule('M04', 'event-synchronization'),
  rule('M05', 'motion-controls'),
  rule('M06', 'flash-risk'),
];

export const RULE_IDS: readonly RuleId[] = RULES.map(({ id }) => id);
const BY_ID = new Map(RULES.map((info) => [info.id, info]));
export const ruleInfo = (id: RuleId): RuleInfo => BY_ID.get(id) ?? { id, name: id };
export const familyOfRule = (id: RuleId): Family => id[0] as Family;

/** A rule by its id or by its name, in any case. */
export const findRule = (written: string): RuleId | undefined => RULES.find(({ id, name }) => id === written.toUpperCase() || name === written.toLowerCase())?.id;

export const RANK: Record<Severity, number> = { critical: 3, high: 2, medium: 1, info: 0 };

/** Whether a fact stops the drawing in a profile. A broken geometry always does. */
export function blocks(id: RuleId, severity: Severity, profile: Profile): boolean {
  if (id === 'G01') return severity === 'critical';
  if (ruleInfo(id).isAdvice || severity === 'info') return false;
  if (profile === 'draft') return false;
  if (severity === 'critical') return true;
  if (severity === 'high') return profile !== 'standard';
  return false;
}

const WEIGHT: Record<Severity, number> = { critical: 20, high: 8, medium: 3, info: 0 };

/** From 0 to 100. `affected` is how many different elements each cause touches. */
export function scoreOf(causes: readonly { severity: Severity; affected: number }[]): number {
  const lost = causes.reduce((sum, { severity, affected }) => sum + WEIGHT[severity] * (1 + Math.min(1, Math.log2(Math.max(1, affected)) / 4)), 0);
  return Math.round(Math.max(0, 100 - lost) * 10) / 10;
}
