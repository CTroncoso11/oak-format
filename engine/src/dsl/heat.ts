import { dslTexts } from '../i18n/dsl.js';
import { heatProblems } from '../model/data/heat-rules.js';
import type { Heat } from '../model/data/types.js';
import { writeAttrs, type Out, type Path } from './context.js';
import { report } from './definition.js';
import type { DocParser } from './document.js';
import { idOf } from './families/shared.js';
import { formatWord, type SourceLine } from './lexer.js';
import type { FieldTable, JsonObject } from './values.js';

/** Paints the boxes by a column: `heat latency [data: dia, on: servicio, time: hora, max: 900]` */
const HEAT: FieldTable = { data: 'str', on: 'str', time: 'str', max: 'num' };

export function readHeat(doc: DocParser, line: SourceLine): void {
  const [word, name] = line.tokens;
  const metric = idOf(name);
  const tail = doc.tail(line, 1, false);
  if (line.children[0]) doc.error(line.children[0], dslTexts().data.noChildren);
  if (metric === undefined || tail.end !== 2) {
    doc.error(line, dslTexts().data.badHeat, metric === undefined ? word : line.tokens[2]);
    return;
  }
  if (doc.data.heat !== undefined) {
    doc.error(line, dslTexts().data.repeatedLine('heat'), word);
    return;
  }
  const path: Path = ['heat'];
  doc.mark(path, line);
  doc.mark([...path, 'metric'], line, name);
  const heat: JsonObject = { metric };
  doc.applyAttrs(line, tail.attrs, HEAT, heat, path, dslTexts().data.heat);
  doc.data.heat = heat;
  report(doc, line, path, heatProblems(heat));
}

export const isWritableHeat = (v: unknown): v is Heat => heatProblems(v).length === 0;

export const writeHeat = (out: Out, { metric, ...fields }: Heat): void => out.line(0, 'heat', formatWord(metric), writeAttrs(fields, HEAT));
