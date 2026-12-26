import type { Body, BodyFormat } from '../types.js';
import { readBody } from './read.js';

const CONTENT_TYPES: Record<BodyFormat, string> = {
  json: 'application/json',
  xml: 'application/xml',
  yaml: 'application/yaml',
  csv: 'text/csv',
  form: 'application/x-www-form-urlencoded',
  multipart: 'multipart/form-data',
  sql: 'application/sql',
  graphql: 'application/graphql',
  text: 'text/plain',
};

export function contentTypeOf(body: Body): string {
  return body.type ?? CONTENT_TYPES[body.format];
}

/** Problem details, RFC 9457. */
export type Problem = { type?: string; title?: string; status?: number; detail?: string; instance?: string };

export function problemOf(body: Body): Problem | undefined {
  if (body.format !== 'json' || contentTypeOf(body).split(';')[0]?.trim().toLowerCase() !== 'application/problem+json') return undefined;
  const view = readBody(body);
  if ('problem' in view || view.tree.kind !== 'object') return undefined;
  const members = new Map((view.tree.children ?? []).map((child) => [child.key, child]));
  const text = (name: 'type' | 'title' | 'detail' | 'instance'): Problem => {
    const node = members.get(name);
    return node?.kind === 'text' ? { [name]: node.value } : {};
  };
  const status = members.get('status');
  return { ...text('type'), ...text('title'), ...(status?.kind === 'number' ? { status: Number(status.value) } : {}), ...text('detail'), ...text('instance') };
}
