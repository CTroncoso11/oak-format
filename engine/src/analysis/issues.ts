import type { Json, JsonObject } from '../model/model.js';
import { isObject } from '../model/model.js';
import { isPagesDoc } from '../model/pages.js';
import { ALL_DEFINITION_KEYS } from '../model/look/definitions.js';
import { inlinePages } from '../model/look/elements.js';
import { inspect, type Issue, type LookIssue } from '../read-diagram.js';
import { referenceIssues } from './names.js';
import { stepNameIssues } from './steps.js';

export type Path = LookIssue['path'];

/** One thing that is wrong in the data. */
export interface DataIssue {
  path: Path;
  message: string;
  /** The drawing goes on without it. */
  isNotice?: true;
  /** A name that points to nothing, or that is there twice. */
  isName?: true;
  /** The only values that the field takes. */
  values?: readonly string[];
}

const stringsIn = (values: readonly unknown[]): string[] => values.filter((value) => typeof value === 'string');

export const ofSchema = (issue: Issue): DataIssue => ({
  path: issue.path.filter((key) => typeof key !== 'symbol'),
  message: issue.message,
  ...(issue.code === 'invalid_value' ? { values: stringsIn(issue.values) } : {}),
});

/** A diagram of a file, with the `format` that rules it and its place. */
export interface DiagramAt {
  diagram: JsonObject;
  path: Path;
  format: Json | undefined;
}

export function diagramsIn(data: unknown): DiagramAt[] {
  if (!isObject(data)) return [];
  const { format } = data;
  return isPagesDoc(data) ? inlinePages(data).map((page) => ({ ...page, format })) : [{ diagram: data, path: [], format }];
}

export interface DataIssues {
  issues: DataIssue[];
  /** False when a wrong definition did not let the reader look at the names. */
  hasNames: boolean;
}

const wrongNames = (data: unknown): DataIssue[] =>
  diagramsIn(data).flatMap(({ diagram, path, format }) => referenceIssues(diagram, format).map((issue): DataIssue => ({ path: [...path, ...issue.path], message: issue.message, isName: true })));

const lostSteps = (data: unknown): DataIssue[] =>
  diagramsIn(data).flatMap(({ diagram, path }) => stepNameIssues(diagram).map((issue): DataIssue => ({ path: [...path, ...issue.path], message: issue.message, isNotice: true })));

/** Only what does not let the data be drawn. */
export const stoppersIn = (data: unknown): DataIssue[] => [...wrongNames(data), ...inspect(data, false).issues.map(ofSchema)];

/** All that is wrong in the data. */
export function issuesIn(data: unknown): DataIssues {
  const { issues, notices } = inspect(data);
  const names = wrongNames(data);
  const found = issues.map(ofSchema);
  return {
    issues: [...names, ...notices.map(({ path, message }): DataIssue => ({ path, message, isNotice: true })), ...lostSteps(data), ...found],
    hasNames: notices.length > 0 || !found.some(({ path }) => definitionAt(path)),
  };
}

const isDefinitionKey = (key: Path[number] | undefined): boolean => ALL_DEFINITION_KEYS.some((known) => known === key);

/** The definition that a path is inside of, or all those of its kind when that is what is wrong. */
export function definitionAt(path: Path): Path | undefined {
  const start = path[0] === 'pages' && path[2] === 'diagram' ? 3 : 0;
  return isDefinitionKey(path[start]) ? path.slice(0, start + 2) : undefined;
}
