import { dslTexts } from '../i18n/dsl.js';
import { traceProblems } from '../model/data/trace-rules.js';
import type { Trace, TraceCall } from '../model/data/types.js';
import { writeAttrs, type Out, type Path } from './context.js';
import { report } from './definition.js';
import type { DocParser } from './document.js';
import { idOf } from './families/shared.js';
import { formatWord, quote, type SourceLine } from './lexer.js';
import { list, type FieldTable, type JsonObject } from './values.js';

/**
 * Who calls whom to answer: what is on the same level goes at the same time.
 *   trace "GET /inicio" [limit: 250ms]
 *     cliente -> api
 *       api -> catalogo
 */
const TRACE: FieldTable = { limit: 'ms' };
const TO = '->';

/** The calls of these lines. Those under one that is badly written are read too, only for their errors. */
function readCalls(doc: DocParser, lines: readonly SourceLine[], path: Path): JsonObject[] {
  const calls: JsonObject[] = [];
  for (const line of lines) {
    doc.consume(line);
    const at: Path = [...path, calls.length];
    const [first, arrow, second] = line.tokens;
    const from = idOf(first);
    const to = idOf(second);
    const isCall = from !== undefined && to !== undefined && arrow?.kind === 'word' && arrow.value === TO && line.tokens.length === 3;
    if (isCall) {
      doc.mark(at, line);
      doc.mark([...at, 'from'], line, first);
      doc.mark([...at, 'to'], line, second);
    } else doc.error(line, dslTexts().data.badCall, first, line.tokens.at(-1));
    const under = readCalls(doc, line.children, [...at, 'calls']);
    if (isCall) calls.push({ from, to, ...(under.length > 0 ? { calls: under } : {}) });
  }
  return calls;
}

export function readTrace(doc: DocParser, line: SourceLine): void {
  const tail = doc.tail(line, 1, false);
  const title = doc.text(line, 1, tail.end);
  if (title === undefined) {
    doc.error(line, dslTexts().data.badTrace, line.tokens[0], line.tokens.at(-1));
    return;
  }
  const traces = list(doc.data, 'traces');
  const path: Path = ['traces', traces.length];
  doc.mark(path, line);
  doc.mark([...path, 'title'], line, line.tokens[1], line.tokens[tail.end - 1]);
  const { limit, ...rest } = readFields(doc, line, tail.attrs, path);
  doc.markAs([...path, 'limitMs'], [...path, 'limit']);
  const before = doc.errors.length;
  const calls = readCalls(doc, line.children, [...path, 'calls']);
  const trace: JsonObject = { title, ...(limit === undefined ? {} : { limitMs: limit }), ...rest, calls };
  traces.push(trace);
  if (doc.errors.length === before) report(doc, line, path, traceProblems(trace));
}

function readFields(doc: DocParser, line: SourceLine, attrs: Parameters<DocParser['applyAttrs']>[1], path: Path): JsonObject {
  const fields: JsonObject = {};
  doc.applyAttrs(line, attrs, TRACE, fields, path, dslTexts().data.trace);
  return fields;
}

const hasEmptyCalls = ({ calls }: TraceCall): boolean => calls !== undefined && (calls.length === 0 || calls.some(hasEmptyCalls));

export const areWritableTraces = (v: unknown): v is Trace[] => Array.isArray(v) && v.length > 0 && v.every((trace) => traceProblems(trace).length === 0 && !(trace as Trace).calls.some(hasEmptyCalls));

function writeCalls(out: Out, calls: readonly TraceCall[], depth: number): void {
  for (const { from, to, calls: under = [] } of calls) {
    out.line(depth, formatWord(from), TO, formatWord(to));
    writeCalls(out, under, depth + 1);
  }
}

export function writeTrace(out: Out, { title, limitMs, calls }: Trace): void {
  out.line(0, 'trace', quote(title), writeAttrs({ limit: limitMs }, TRACE));
  writeCalls(out, calls, 1);
}
