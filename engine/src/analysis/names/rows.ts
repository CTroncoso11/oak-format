import { missingRowOf } from '../../model/data/endpoint-names.js';
import type { LookIssue } from '../../model/look/issues.js';
import { FORMAT_DATA } from '../../model/look/rules.js';
import { isObject, type Json, type JsonObject } from '../../model/model.js';
import { pieceIndex } from '../../model/scene/targets.js';
import { archIssues } from './graphs.js';

const hasDot = (v: Json | undefined): boolean => typeof v === 'string' && v.includes('.');

/** The checks of the data already tell a connection to a row that its box does not have, and the drawing takes it to the box. */
export function archIssuesWithRows(diagram: JsonObject): LookIssue[] {
  const issues = archIssues(diagram);
  const { edges } = diagram;
  if (issues.length === 0 || !Array.isArray(edges) || !edges.some((edge) => isObject(edge) && (hasDot(edge.from) || hasDot(edge.to)))) return issues;
  const pieces = pieceIndex({ ...diagram, edges: [] }, FORMAT_DATA);
  const boxed = (end: Json | undefined): Json | undefined => missingRowOf(end, pieces)?.box ?? end;
  return archIssues({ ...diagram, edges: edges.map((edge) => (isObject(edge) ? { ...edge, from: boxed(edge.from) ?? null, to: boxed(edge.to) ?? null } : edge)) });
}
