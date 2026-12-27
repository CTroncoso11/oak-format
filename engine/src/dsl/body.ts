import { dslTexts } from '../i18n/dsl.js';
import { bodyProblems } from '../model/data/body-rules.js';
import { BODY_FORMATS, type Body } from '../model/data/types.js';
import { isLookName } from '../model/look/rules.js';
import { writeAttrs, type Out, type Path } from './context.js';
import { isFree, report } from './definition.js';
import type { DocParser } from './document.js';
import { FENCE, isFence, quote, type SourceLine } from './lexer.js';
import { record, type FieldTable, type JsonObject } from './values.js';

/**
 * The text that travels in a message. Between the quotes everything is raw:
 *   body pedido json [type: "application/json"] """
 *   { "id": 1 }
 *   """
 */
const BODY: FieldTable = { type: 'str', title: 'str' };

export function readBody(doc: DocParser, line: SourceLine): void {
  const [word, name, format, written] = line.tokens;
  const tail = doc.tail(line, 1, false);
  const quoted = tail.end === 4 && written?.kind === 'str' ? written.value : undefined;
  const text = line.block ?? quoted;
  const isHead = name?.kind === 'word' && format?.kind === 'word' && tail.end === (line.block === undefined ? 4 : 3);
  if (!isHead || text === undefined) {
    if (line.lexErrors.length === 0) doc.error(line, dslTexts().data.badBody(BODY_FORMATS.join(', ')), word, tail.end > 1 ? line.tokens[Math.min(tail.end - 1, 3)] : word);
    return;
  }
  if (line.children[0]) doc.error(line.children[0], dslTexts().data.noChildren);
  if (!isFree(doc, line, 'bodies', name.value, name)) return;
  const path: Path = ['bodies', name.value];
  doc.mark(path, line, name);
  doc.mark([...path, 'format'], line, format);
  const body: JsonObject = { format: format.value };
  doc.applyAttrs(line, tail.attrs, BODY, body, path, dslTexts().data.body);
  body.text = text;
  if (isLookName(name.value)) record(doc.data, 'bodies')[name.value] = body;
  report(doc, line, path, bodyProblems(name.value, body));
}

/** Whether the text can go between the quotes as it is. */
const isPlainBlock = (text: string): boolean => !text.includes('\r') && !text.split('\n').some(isFence);

export function writeBody(out: Out, name: string, { format, text, ...look }: Body): void {
  const attrs = writeAttrs(look, BODY);
  if (!isPlainBlock(text)) {
    out.line(0, 'body', name, format, quote(text), attrs);
    return;
  }
  out.line(0, 'body', name, format, attrs, FENCE);
  out.raw(text);
  out.line(0, FENCE);
}
