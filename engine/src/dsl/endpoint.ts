import { dslTexts } from '../i18n/dsl.js';
import { endpointListProblems } from '../model/data/endpoint-rules.js';
import type { Endpoint } from '../model/data/types.js';
import { writeAttrs, type Out, type Path } from './context.js';
import type { DocParser } from './document.js';
import { idOf } from './families/shared.js';
import { quote, type SourceLine } from './lexer.js';
import { list, type FieldTable, type JsonObject } from './values.js';

/** A row of a box: `endpoint crear POST /pedidos [status: 201, body: pedido]` */
export const ENDPOINT_WORD = 'endpoint';
const ENDPOINT: FieldTable = { status: 'num', body: 'str', note: 'str' };

export const isEndpointLine = ({ tokens: [word, next] }: SourceLine): boolean => word?.kind === 'word' && word.value === ENDPOINT_WORD && next?.value !== '->' && next?.value !== '<->' && next?.value !== '-->';

/** `node` is the box of the line, in `path`; without one, the line is out of its place. */
export function readEndpoint(doc: DocParser, line: SourceLine, node: JsonObject | undefined, path: Path): void {
  doc.consume(line);
  const [word, name, method, first] = line.tokens;
  if (!node) {
    doc.error(line, dslTexts().data.endpointPlace, word);
    return;
  }
  if (line.children[0]) doc.error(line.children[0], dslTexts().data.noChildren);
  const tail = doc.tail(line, 1, false);
  const id = idOf(name);
  const address = doc.text(line, 3, tail.end);
  if (id === undefined || method?.kind !== 'word' || address === undefined) {
    doc.error(line, dslTexts().data.badEndpoint, line.tokens[tail.end - 1] ?? word);
    return;
  }
  const endpoints = list(node, 'endpoints');
  const at: Path = [...path, 'endpoints', endpoints.length];
  if (endpoints.length === 0) doc.mark(at.slice(0, -1), line);
  doc.mark(at, line);
  doc.mark([...at, 'id'], line, name);
  doc.mark([...at, 'method'], line, method);
  doc.mark([...at, 'path'], line, first, line.tokens[tail.end - 1]);
  const endpoint: JsonObject = { id, method: method.value, path: address };
  doc.applyAttrs(line, tail.attrs, ENDPOINT, endpoint, at, dslTexts().data.endpoint);
  endpoints.push(endpoint);
}

export const areWritableEndpoints = (v: unknown): v is Endpoint[] => Array.isArray(v) && v.length > 0 && endpointListProblems(v).length === 0;

const addressText = (path: string): string => (/["[\]#\n\r\t]/.test(path) || path !== path.trim() ? quote(path) : path);

export function writeEndpoints(out: Out, endpoints: readonly Endpoint[], depth: number): void {
  for (const { id, method, path, ...rest } of endpoints) out.line(depth, ENDPOINT_WORD, id, method, addressText(path), writeAttrs(rest, ENDPOINT));
}
