import { z } from 'zod';
import { sceneTexts } from '../i18n/scene.js';
import { bodyName, bodyProblems } from '../model/data/body-rules.js';
import { datasetProblems } from '../model/data/dataset-rules.js';
import { endpointListProblems } from '../model/data/endpoint-rules.js';
import { heatProblems } from '../model/data/heat-rules.js';
import { queryRuleProblems } from '../model/data/query-rules.js';
import { scenarioListProblems, scenarioProblems, tapListProblems, tapProblems, type Scenario } from '../model/data/scenario-rules.js';
import { latencyProblem, traceProblems } from '../model/data/trace-rules.js';
import { DATA_LIMITS, type Body, type DataQuery, type Dataset, type Endpoint, type Heat, type MeterKind, type Trace } from '../model/data/types.js';
import { METER_CHECKS, TABLE_CHECKS } from '../model/data/view-rules.js';
import type { LookProblem } from '../model/look/rules.js';
import { isFields, within, type Check } from '../model/scene/checks.js';
import type { Tap } from '../model/scene/data.js';
import { actionListProblems, stepsProblems } from '../model/scene/rules.js';
import { AnimateStepSchema } from '../motion/types.js';
import { named, namedFreely } from './look.js';

/* What a file with `format 3` says about its data. The rules are in `src/model/data`: here they only become schemas. */

export type { Scenario };

const ruled = <T>(problemsOf: (value: unknown) => readonly LookProblem[]): z.ZodType<T, T> =>
  z.custom<T>().superRefine((value, ctx) => {
    for (const { path, message } of problemsOf(value)) ctx.addIssue({ code: 'custom', path, message });
  });
const checked = <T>(check: Check): z.ZodType<T, T> =>
  ruled<T>((value) => {
    const message = check(value);
    return message === undefined ? [] : [{ path: [], message }];
  });

export const DatasetsSchema = namedFreely<Dataset>(datasetProblems, (max) => sceneTexts().data.tooManyDatasets(max), DATA_LIMITS.datasets);
export const BodiesSchema = named<Body>(bodyProblems, (max) => sceneTexts().data.tooManyBodies(max), DATA_LIMITS.bodies);

const listProblems = (each: (item: unknown) => readonly LookProblem[], whole: (list: readonly unknown[]) => readonly LookProblem[], message: () => string) => (list: unknown): LookProblem[] =>
  Array.isArray(list) ? [...list.flatMap((item, i) => within([i], each(item))), ...whole(list)] : [{ path: [], message: message() }];

const stepProblems = (steps: readonly unknown[]): LookProblem[] => [
  ...(z
    .array(AnimateStepSchema)
    .safeParse(steps)
    .error?.issues.map(({ path, message }) => ({ path: path.map((key) => (typeof key === 'number' ? key : String(key))), message })) ?? []),
  ...stepsProblems(steps.filter(isFields)),
];

export const ScenariosSchema = ruled<Scenario[]>(
  listProblems(
    (scenario) => [...scenarioProblems(scenario), ...(isFields(scenario) && Array.isArray(scenario.steps) ? within(['steps'], stepProblems(scenario.steps)) : [])],
    scenarioListProblems,
    () => sceneTexts().notObject('scenarios'),
  ),
);
export const TapsSchema = ruled<Tap[]>(
  listProblems(
    (tap) => [...tapProblems(tap), ...(isFields(tap) && Array.isArray(tap.actions) ? within(['actions'], [...actionListProblems(tap.actions), ...stepsProblems([tap]).map(({ path, message }) => ({ path: path.slice(2), message }))]) : [])],
    tapListProblems,
    () => sceneTexts().notObject('taps'),
  ),
);
export const TracesSchema = ruled<Trace[]>(listProblems(traceProblems, () => [], () => sceneTexts().notObject('traces')));
export const HeatSchema = ruled<Heat>(heatProblems);
export const QuerySchema = ruled<DataQuery>(queryRuleProblems);

const BodyName = checked<string>(bodyName);

/** What a connection says of a call that goes through it. */
export const LineDataShape = { latencyMs: checked<number>(latencyProblem).optional(), body: BodyName.optional() };
export const MessageDataShape = { body: BodyName.optional() };
/** A live table: the newest rows of a dataset. */
export const TableShape = { table: checked<string>(TABLE_CHECKS.table).optional(), show: checked<string[]>(TABLE_CHECKS.show).optional() };
export const TableRowsSchema = checked<number>(TABLE_CHECKS.rows);
export const BoxDataShape = {
  endpoints: ruled<Endpoint[]>(endpointListProblems).optional(),
  ...TableShape,
  rows: TableRowsSchema.optional(),
  meter: checked<string>(METER_CHECKS.meter).optional(),
  meterAs: checked<MeterKind>(METER_CHECKS.meterAs).optional(),
  value: checked<number>(METER_CHECKS.value).optional(),
  warn: checked<number>(METER_CHECKS.warn).optional(),
  crit: checked<number>(METER_CHECKS.crit).optional(),
  max: checked<number>(METER_CHECKS.max).optional(),
  unit: checked<string>(METER_CHECKS.unit).optional(),
};
export const RootDataShape = {
  /** What `resolveLook` leaves for the drawing; a bad one is an issue of `readDiagram`, not of this copy. */
  datasets: DatasetsSchema.optional().catch(undefined),
  bodies: BodiesSchema.optional().catch(undefined),
  scenarios: ScenariosSchema.optional(),
  taps: TapsSchema.optional(),
  traces: TracesSchema.optional(),
  heat: HeatSchema.optional(),
};
