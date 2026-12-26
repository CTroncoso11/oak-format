import { z } from 'zod';
import { topicTexts } from '../i18n/topic.js';
import { topicProblems, type TopicProblem } from '../model/data/topic/index.js';
import { DATA_LIMITS } from '../model/data/types.js';
import { Id } from './id.js';

/* What is only of a topic, without what every diagram has: the commands check it in the browser. */

export const TopicEventSchema = z.object({
  key: z.string().optional(),
  label: z.string(),
  partition: z.number().optional(),
  offset: z.number().optional(),
});

/** The rules of the times and of `committed` are in `topicProblems`. */
export const TopicGroupSchema = z.object({
  id: Id,
  title: z.string().optional(),
  paceMs: z.number().optional(),
  stopMs: z.number().optional(),
  backMs: z.number().optional(),
  committed: z.array(z.number()).optional(),
});

function messageOf({ code, path }: TopicProblem, { partitions, groups }: { partitions: number; groups: readonly { id: string }[] }): string {
  const { problems } = topicTexts();
  switch (code) {
    case 'tooManyPartitions':
      return problems.tooManyPartitions(DATA_LIMITS.partitions);
    case 'tooManyEvents':
      return problems.tooManyEvents(DATA_LIMITS.events);
    case 'tooManyGroups':
      return problems.tooManyGroups(DATA_LIMITS.groups);
    case 'badPartition':
      return problems.badPartition(partitions - 1);
    case 'duplicateGroup':
      return problems.duplicateGroup(groups[Number(path[1])]?.id ?? '');
    default:
      return problems[code];
  }
}

export const TopicShape = {
  id: Id,
  partitions: z.number().default(1),
  /** What the key of the events is: `cliente`. */
  keyName: z.string().optional(),
  events: z.array(TopicEventSchema).default([]),
  groups: z.array(TopicGroupSchema).default([]),
};
type TopicFields = z.output<z.ZodObject<typeof TopicShape>>;

export function checkTopic(spec: TopicFields, ctx: z.RefinementCtx): void {
  for (const problem of topicProblems({ events: spec.events, partitions: spec.partitions, groups: spec.groups })) {
    ctx.addIssue({ code: 'custom', path: problem.path, message: messageOf(problem, spec), params: { code: problem.code } });
  }
}
