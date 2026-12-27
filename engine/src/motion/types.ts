import { z } from 'zod';
import { sceneTexts } from '../i18n/scene.js';
import { MOTION_PRESETS, type ArrowSpeed, type MotionPreset } from '../model/kinds.js';
import { isCells } from '../model/data/cells.js';
import { seenProblems, type CaseData } from '../model/data/scenario-rules.js';
import type { Cells } from '../model/data/types.js';
import type { Action } from '../model/scene/data.js';
import { actionListProblems, stepsProblems } from '../model/scene/rules.js';
import type { OwnMotion } from './own.js';

export { MOTION_PRESETS, type MotionPreset };
export const MotionPresetSchema = z.enum(MOTION_PRESETS);

/** The actions of a step, each with the ones that wait for it in `then`. */
export const ActionsSchema = z.array(z.custom<Action>()).superRefine((actions, ctx) => {
  for (const { path, message } of actionListProblems(actions)) ctx.addIssue({ code: 'custom', path, message });
});

export const AnimateStepSchema = z
  .object({
    /** Missing in a step that only has actions or a text: its elements are worked out when it plays. */
    ids: z.array(z.string().min(1)).min(1).optional(),
    edges: z.array(z.object({ from: z.string().min(1), to: z.string().min(1) })).optional(),
    label: z.string().optional(),
    holdMs: z.number().int().positive().optional(),
    actions: ActionsSchema.optional(),
  })
  .refine(({ ids, actions, label }) => ids !== undefined || (actions ?? []).length > 0 || Boolean(label), { error: () => sceneTexts().emptyStep, path: ['ids'] });
export type AnimateStep = z.infer<typeof AnimateStepSchema>;

/** The optional `animate` block of any diagram: steps in order, or none for the automatic order. */
export const AnimateSchema = z.object({
  preset: MotionPresetSchema.optional(),
  durationMs: z.number().int().positive().optional(),
  loop: z.boolean().optional(),
  steps: z
    .array(AnimateStepSchema)
    .superRefine((steps, ctx) => {
      for (const { path, message } of stepsProblems(steps)) ctx.addIssue({ code: 'custom', path, message });
    })
    .optional(),
  /** Not of the files: what `asCase` leaves for a case that plays as the animation of its diagram. Written by a person they are nothing, as any other unknown key (`animateIn`). */
  data: z.custom<Cells>(isCells).optional().catch(undefined),
  seen: z.custom<NonNullable<CaseData['seen']>>((seen) => seenProblems(seen).length === 0).optional().catch(undefined),
});
export type AnimateSpec = z.infer<typeof AnimateSchema>;

export interface MotionBox { x: number; y: number; width: number; height: number }

/** A `g.oak-node`: key is its data-id, else its data-path. `path` is the data-path of a node that has both: steps may use either. */
/** `message`: the number of the message of a sequence that this part draws. */
export interface MotionNode { key: string; path?: string; box: MotionBox; message?: number }

/** A `g.oak-edge`: from/to come from data-from/data-to (absent on kinds that do not emit them). */
export interface MotionEdge {
  index: number;
  from?: string;
  to?: string;
  both: boolean;
  own?: OwnMotion;
  /** `motion: none`: nothing runs over it. */
  still?: true;
  /** Its `speed`, when it has no `motion`: the one of the dashes of always, or of its packets. */
  pace?: ArrowSpeed;
}

export interface MotionGraph {
  nodes: MotionNode[];
  edges: MotionEdge[];
  width: number;
  height: number;
  /** Movements that connections and free arrows ask for themselves, when any does. */
  moving?: OwnMotion[];
  /** Speeds of the connections that only change the speed of the preset. */
  paces?: ArrowSpeed[];
  /** A line that is not a connection has the dashes of always too, as those of a sequence and of a gantt. */
  dashes?: true;
}

export interface TimelineStep {
  /** Node keys revealed or spotlit in this step. */
  nodes: string[];
  /** Edge indexes drawn or spotlit in this step. */
  edges: number[];
  label?: string;
  startMs: number;
  holdMs: number;
}

export interface Timeline { preset: MotionPreset; steps: TimelineStep[]; totalMs: number; loop: boolean }

export type PlayedStep = Pick<TimelineStep, 'startMs' | 'holdMs' | 'label'>;
/** What a player needs to know of a round: its length and its steps. */
export interface PlayedTimeline extends Pick<Timeline, 'totalMs' | 'loop'> {
  steps: readonly PlayedStep[];
}
