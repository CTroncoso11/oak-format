import { dslTexts } from '../i18n/dsl.js';
import { scenarioProblems, type Scenario } from '../model/data/scenario-rules.js';
import { isWritableStep, readStep, writeStep } from './animate.js';
import { cellsOf, formatCells } from './cells.js';
import { suggest, writeAttrs, type Out, type Path } from './context.js';
import { report } from './definition.js';
import type { DocParser } from './document.js';
import { idOf } from './families/shared.js';
import { quote, type SourceLine } from './lexer.js';
import { list, record, type FieldTable, type JsonObject } from './values.js';

/**
 * A case of the diagram, with its own steps:
 *   scenario caida "Base caída" [expect: 503]
 *     data tarjeta: buena, stock: 3
 *     step : "El cliente compra"
 */
const SCENARIO: FieldTable = { expect: 'numOrStr' };
const DATA = 'data';
const STEP = 'step';

function readValues(doc: DocParser, line: SourceLine, scenario: JsonObject, path: Path): void {
  if (line.children[0]) doc.error(line.children[0], dslTexts().data.noChildren);
  const items = doc.attrList(line, 1, line.tokens.length);
  if (items.length === 0) {
    doc.error(line, dslTexts().data.badValues, line.tokens[0]);
    return;
  }
  const at: Path = [...path, DATA];
  if (scenario.data === undefined) doc.mark(at, line);
  const data = record(scenario, DATA);
  const known = Object.keys(data);
  const isKnown = (key: string | undefined): boolean => key !== undefined && known.includes(key);
  for (const { key = '', first, last } of items.filter((item) => isKnown(item.key))) doc.error(line, dslTexts().data.repeatedName(key), first, last);
  scenario.data = Object.fromEntries([...Object.entries(data), ...Object.entries(cellsOf(doc, line, items.filter((item) => !isKnown(item.key)), at))]);
}

export function readScenario(doc: DocParser, line: SourceLine): void {
  const [word, name, title] = line.tokens;
  const id = idOf(name);
  const tail = doc.tail(line, 1, false);
  if (id === undefined || tail.end < 2) {
    doc.error(line, dslTexts().data.badScenario, word, line.tokens.at(-1));
    return;
  }
  const scenarios = list(doc.data, 'scenarios');
  const path: Path = ['scenarios', scenarios.length];
  doc.mark(path, line);
  doc.mark([...path, 'id'], line, name);
  const scenario: JsonObject = { id };
  const text = doc.text(line, 2, tail.end);
  if (text !== undefined) {
    scenario.title = text;
    doc.mark([...path, 'title'], line, title, line.tokens[tail.end - 1]);
  }
  doc.applyAttrs(line, tail.attrs, SCENARIO, scenario, path, dslTexts().data.scenario);
  const steps: JsonObject[] = [];
  const before = doc.errors.length;
  for (const child of line.children) {
    const first = child.tokens[0];
    const kind = first?.kind === 'word' ? first.value : '';
    if (kind !== STEP) doc.consume(child);
    if (kind === DATA) readValues(doc, child, scenario, path);
    else if (kind === STEP) readStep(doc, child, steps, [...path, 'steps', steps.length]);
    else doc.error(child, dslTexts().data.scenarioLine(first?.value ?? '', suggest(kind, [DATA, STEP])), first);
  }
  scenario.steps = steps;
  scenarios.push(scenario);
  if (doc.errors.length === before) report(doc, line, path, scenarioProblems(scenario));
}

export const areWritableScenarios = (v: unknown): v is Scenario[] =>
  Array.isArray(v) && v.length > 0 && v.every((scenario) => scenarioProblems(scenario).length === 0 && (scenario as Scenario).steps.every((step) => isWritableStep(step)));

export function writeScenario(out: Out, { id, title, expect, data, steps }: Scenario): void {
  out.line(0, 'scenario', id, title === undefined ? undefined : quote(title), writeAttrs({ expect }, SCENARIO));
  if (data) out.line(1, DATA, formatCells(data).join(', '));
  for (const step of steps) writeStep(out, step);
}
