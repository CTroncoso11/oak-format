import { isPrivateName } from '../private.js';
import type { Body, BodyFormat } from '../types.js';
import { codeSecrets, isGraphqlOperation } from './code.js';
import { parseCsv } from './csv.js';
import { parseForm } from './form.js';
import { parseJson } from './json.js';
import { parseMultipart } from './multipart.js';
import { BodyError, leaf, lineIndex } from './node.js';
import { namesPrivate, tokenize } from './tokens.js';
import type { BodyNode, BodyProblem, BodyTable, BodyToken, BodyView, Parsed } from './types.js';
import { parseXml } from './xml.js';
import { parseYaml } from './yaml.js';

const asText = (text: string, hidden: Parsed['hidden'] = []): Parsed => ({ tree: leaf({ private: hidden.length > 0, line: 1 }, 'text', text), hidden });
const asCode = (text: string): Parsed => asText(text, codeSecrets(text));

const PARSERS: Record<BodyFormat, (text: string, type?: string) => Parsed> = {
  json: parseJson,
  xml: parseXml,
  yaml: parseYaml,
  csv: parseCsv,
  form: parseForm,
  multipart: parseMultipart,
  sql: asCode,
  graphql: asCode,
  text: (text) => asText(text),
};

/** A value as compact JSON, with what is private inside it covered. */
export function compact(node: BodyNode, coverSelf = false): string {
  if (coverSelf && node.private) return '"•••"';
  if (node.kind === 'list') return `[${(node.children ?? []).map((child) => compact(child, true)).join(',')}]`;
  if (node.kind === 'object') return `{${(node.children ?? []).map((child) => `${JSON.stringify(child.key)}:${compact(child, true)}`).join(',')}}`;
  if (node.kind === 'text') return JSON.stringify(node.value ?? '');
  return node.value ?? 'null';
}

function tableOf(tree: BodyNode): BodyTable | undefined {
  const rows = tree.kind === 'list' && !tree.private ? (tree.children ?? []) : [];
  if (!rows.length || rows.some((row) => row.kind !== 'object')) return undefined;
  const cells = rows.map((row) => new Map((row.children ?? []).map((cell) => [cell.key ?? '', cell])));
  const columns = [...new Set(cells.flatMap((row) => [...row.keys()]))];
  const show = (cell: BodyNode | undefined, column: string): string => {
    if (!cell) return '';
    if (cell.private && !isPrivateName(column)) return '•••';
    return cell.children ? compact(cell) : (cell.value ?? '');
  };
  return { columns, rows: cells.map((row) => columns.map((column) => show(row.get(column), column))) };
}

/** The GraphQL view of a JSON body that carries its operation in `query`. */
function graphqlOf(tree: BodyNode): BodyToken[][] | undefined {
  const query = tree.kind === 'object' ? tree.children?.find((child) => child.key === 'query') : undefined;
  if (query?.kind !== 'text' || !isGraphqlOperation(query.value ?? '')) return undefined;
  return tokenize(query.value ?? '', 'graphql', codeSecrets(query.value ?? ''));
}

export function readBody(body: Body): BodyView | BodyProblem {
  const { text, format } = body;
  try {
    const parsed = PARSERS[format](text, body.type);
    const table = parsed.table ?? tableOf(parsed.tree);
    const graphql = format === 'json' ? graphqlOf(parsed.tree) : undefined;
    return { tree: parsed.tree, ...(table ? { table } : {}), tokens: tokenize(text, format, parsed.hidden), ...(graphql ? { graphql } : {}) };
  } catch (error) {
    if (!(error instanceof BodyError)) throw error;
    const all: Parsed['hidden'] = namesPrivate(text) ? [[0, text.length]] : [];
    return { problem: error.code, ...(error.offset === undefined ? {} : { line: lineIndex(text)(error.offset) }), tokens: tokenize(text, format, all) };
  }
}
