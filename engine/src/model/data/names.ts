import { sceneTexts } from '../../i18n/scene.js';
import type { Definitions } from '../../specs/look.js';
import { suggest } from '../../suggest.js';
import { lookElements } from '../look/elements.js';
import { issueAt, type LookIssue } from '../look/issues.js';
import { isObject, type Json, type JsonObject } from '../model.js';
import type { PieceIndex } from '../scene/targets.js';
import { targetIssues } from '../scene/target-issues.js';
import { boxParts, portEndIn } from '../four/box-parts.js';
import { FORMAT_SIX } from '../look/rules.js';
import { missingRowOf } from './endpoint-names.js';
import { datasetIn } from './fit.js';
import { kindProblems, queryProblems } from './query.js';
import { queryRuleProblems } from './query-rules.js';
import type { Column, DataQuery, Dataset, TraceCall } from './types.js';
import { bodyUses, hasColumnSteps, tableUses, type NameUse } from './uses.js';

/* The names of the data of a diagram that do not exist: tables, columns, bodies, rows of a box and connections of a trace. */

type Path = LookIssue['path'];

export const tableIssues = (at: Path, name: Json | undefined, { datasets }: Pick<Definitions, 'datasets'>): LookIssue[] =>
  typeof name !== 'string' || datasetIn(datasets, name) ? [] : issueAt(at, sceneTexts().data.missingDataset(name, suggest(name, Object.keys(datasets ?? {}))));

export const bodyIssues = (at: Path, name: Json | undefined, { bodies }: Pick<Definitions, 'bodies'>): LookIssue[] =>
  typeof name !== 'string' || (bodies !== undefined && Object.hasOwn(bodies, name)) ? [] : issueAt(at, sceneTexts().data.missingBody(name, suggest(name, Object.keys(bodies ?? {}))));

const columnIn = ({ columns }: Dataset, name: string): Column | undefined => columns.find((column) => column.name === name);

export function columnIssues(at: Path, name: Json | undefined, set: Dataset, data: string, isNumber = false): LookIssue[] {
  if (typeof name !== 'string') return [];
  const column = columnIn(set, name);
  if (!column) return issueAt(at, sceneTexts().data.missingColumn(name, data, suggest(name, set.columns.map((other) => other.name))));
  return isNumber && column.type !== 'number' ? issueAt(at, sceneTexts().data.notNumber(name)) : [];
}

function queryIssues(at: Path, query: DataQuery, set: Dataset, use: Pick<NameUse, 'owner' | 'chart'>): LookIssue[] {
  const isInSteps = hasColumnSteps(use);
  const found = queryProblems(set, query);
  const more = kindProblems(set, query, use.chart).filter(({ key }) => !found.some((other) => other.key === key));
  return [...found, ...more].flatMap(({ key, column, code }) => {
    if (key === 'steps' && column !== undefined && !isInSteps) return [];
    const step = key === 'steps' && column !== undefined ? [query.steps?.indexOf(column) ?? 0] : [];
    const path = [...at, key, ...step];
    if (code === 'missing') return issueAt(path, sceneTexts().data.needsColumn(key));
    return columnIssues(path, column, set, query.from, code === 'notNumber');
  });
}

export const isQuery = (v: unknown): v is DataQuery => queryRuleProblems(v).length === 0;

function tableUseIssues(diagram: JsonObject, definitions: Definitions): LookIssue[] {
  return tableUses(diagram)
    .filter(({ path }) => path.length > 0)
    .flatMap(({ owner, key, path, chart }) => {
      const name = owner[key];
      const lost = tableIssues(path, name, definitions);
      const set = datasetIn(definitions.datasets, name);
      if (lost.length > 0 || !set || typeof name !== 'string') return lost;
      const at = path.slice(0, -1);
      const { show } = owner;
      if (key === 'table') return Array.isArray(show) ? show.flatMap((column, i) => columnIssues([...at, 'show', i], column, set, name)) : [];
      if (key === 'from') return isQuery(owner) ? queryIssues(at, owner, set, { owner, chart }) : [];
      return [...columnIssues([...at, 'metric'], owner.metric, set, name, true), ...columnIssues([...at, 'on'], owner.on, set, name), ...columnIssues([...at, 'time'], owner.time, set, name)];
    });
}

/** The connections that go to a row that their box does not have. */
function endIssues(diagram: JsonObject, definitions: Definitions, pieces: PieceIndex): LookIssue[] {
  if (diagram.type !== 'architecture') return [];
  const boxes = (definitions.format ?? 1) >= FORMAT_SIX ? boxParts(diagram, definitions) : undefined;
  /** An end that is a port, or that asks for one: a box without endpoints has no rows to go to. */
  const isPort = (end: Json | undefined): boolean => {
    const found = boxes && portEndIn(boxes, end);
    return found !== undefined && (found.port !== undefined || boxes?.get(found.box)?.hasRows !== true);
  };
  return lookElements(diagram).flatMap(({ role, element, path }) =>
        role !== 'edge'
          ? []
          : (['from', 'to'] as const).flatMap((key) => {
              const lost = isPort(element[key]) ? undefined : missingRowOf(element[key], pieces);
              return lost ? issueAt([...path, key], sceneTexts().data.missingEndpoint(lost.id, lost.box, suggest(lost.id, lost.known))) : [];
            }),
      );
}

const callsIn = (v: Json | undefined): (TraceCall & JsonObject)[] => (Array.isArray(v) ? v.filter((call): call is TraceCall & JsonObject => isObject(call) && typeof call.from === 'string' && typeof call.to === 'string') : []);

const callIssues = (calls: Json | undefined, at: Path, pieces: PieceIndex): LookIssue[] =>
  callsIn(calls).flatMap((call, i) => [...targetIssues([...at, i], { from: call.from, to: call.to }, pieces), ...callIssues(call.calls, [...at, i, 'calls'], pieces)]);

function traceIssues({ traces, type }: JsonObject, pieces: PieceIndex): LookIssue[] {
  if (!Array.isArray(traces) || traces.length === 0) return [];
  if (type !== 'architecture' && type !== 'flow') return issueAt(['traces', 0], sceneTexts().data.tracePlace);
  return traces.flatMap((trace, i) => (isObject(trace) ? callIssues(trace.calls, ['traces', i, 'calls'], pieces) : []));
}

/** All of it in one diagram, with the definitions that it sees. */
export const dataIssues = (diagram: JsonObject, definitions: Definitions, pieces: PieceIndex): LookIssue[] => [
  ...tableUseIssues(diagram, definitions),
  ...bodyUses(diagram).flatMap(({ owner, key, path }) => bodyIssues(path, owner[key], definitions)),
  ...endIssues(diagram, definitions, pieces),
  ...traceIssues(diagram, pieces),
  ...(diagram.heat !== undefined && diagram.type !== 'architecture' && diagram.type !== 'flow' ? issueAt(['heat'], sceneTexts().data.heatPlace) : []),
];
