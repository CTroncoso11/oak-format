import { dslTexts } from '../i18n/dsl.js';
import { scenarioProblems, type CaseData, type DataPlace, type Scenario } from '../model/data/scenario-rules.js';
import type { Cell } from '../model/data/types.js';
import { isWritableStep, readStep, writeStep } from './animate.js';
import { cellsOf, formatCells } from './cells.js';
import { suggest, writeAttrs, type AttrItem, type Out, type Path } from './context.js';
import { report } from './definition.js';
import type { DocParser } from './document.js';
import { idOf } from './families/shared.js';
import { removes } from './hints.js';
import { formatWord, quote, type SourceLine } from './lexer.js';
import { list, record, type FieldTable, type JsonObject } from './values.js';

/**
 * A case of the diagram, with its own steps:
 *   scenario caida "Base caída" [expect: 503]
 *     data tarjeta: buena
 *     data stock: 3 [on: base]
 *     data total: 46 [travels: true]
 *     step : "El cliente compra"
 */
const SCENARIO: FieldTable = { expect: 'numOrStr' };
const PLACE: FieldTable = { on: 'str', travels: 'bool' };
const DATA = 'data';
const SEEN = 'seen';
const STEP = 'step';

function readValues(doc: DocParser, line: SourceLine, scenario: JsonObject, path: Path): void {
  if (line.children[0]) doc.error(line.children[0], dslTexts().data.noChildren);
  const tail = doc.tail(line, 1, false);
  const items = doc.attrList(line, 1, tail.end);
  if (items.length === 0) {
    doc.error(line, dslTexts().data.badValues, line.tokens[0]);
    return;
  }
  const at: Path = [...path, DATA];
  if (scenario.data === undefined) doc.mark(at, line);
  const data = record(scenario, DATA);
  const known = Object.keys(data);
  const isKnown = (key: string | undefined): boolean => key !== undefined && known.includes(key);
  for (const { key = '', first, last } of items.filter((item) => isKnown(item.key))) doc.error(line, dslTexts().data.repeatedName(key), first, undefined, [], [items.length > 1 ? removes(line, first, last) : undefined]);
  const cells = cellsOf(doc, line, items.filter((item) => !isKnown(item.key)), at);
  scenario.data = Object.fromEntries([...Object.entries(data), ...Object.entries(cells)]);
  if (tail.attrs.length > 0) readPlace(doc, line, tail.attrs, Object.keys(cells), scenario, [...path, SEEN]);
}

/** Where the data of a line are seen: the same place for all of them. */
function readPlace(doc: DocParser, line: SourceLine, attrs: AttrItem[], names: readonly string[], scenario: JsonObject, at: Path): void {
  const [first] = names;
  if (first === undefined) return;
  const place: JsonObject = {};
  for (const path of [...(scenario.seen === undefined ? [at] : []), ...names.map((name) => [...at, name])]) doc.mark(path, line, attrs[0]?.first, attrs.at(-1)?.last);
  doc.applyAttrs(line, attrs, PLACE, place, [...at, first], dslTexts().data.caseData);
  scenario.seen = Object.fromEntries([...Object.entries(record(scenario, SEEN)), ...names.map((name) => [name, { ...place }] as const)]);
}

export function readScenario(doc: DocParser, line: SourceLine): void {
  const [word, name, title] = line.tokens;
  const id = idOf(name);
  const tail = doc.tail(line, 1, false);
  if (id === undefined || tail.end < 2) {
    doc.error(line, dslTexts().data.badScenario, word);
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

export const areWritableScenarios = (v: unknown, format: number): v is Scenario[] =>
  Array.isArray(v) && v.length > 0 && v.every((scenario) => scenarioProblems(scenario).length === 0 && (scenario as Scenario).steps.every((step) => isWritableStep(step, format)) && hasOnlyItsData(scenario as Scenario));

/** The place of a datum that the scenario does not have has no line to go in. */
const hasOnlyItsData = ({ data = {}, seen = {} }: Scenario): boolean => Object.keys(seen).every((name) => Object.hasOwn(data, name));

const placeText = (place: DataPlace | undefined): string => writeAttrs({}, {}, { first: place === undefined ? [] : [place.on === undefined ? 'travels: true' : `on: ${formatWord(place.on)}`] });

/** One line for the data that go one after another and are seen in the same place, so that their order stays. */
function dataLines({ data = {}, seen = {} }: CaseData): string[] {
  const lines: { place: string; cells: [string, Cell][] }[] = [];
  for (const entry of Object.entries(data)) {
    const place = placeText(Object.hasOwn(seen, entry[0]) ? seen[entry[0]] : undefined);
    const last = lines.at(-1);
    if (last?.place === place) last.cells.push(entry);
    else lines.push({ place, cells: [entry] });
  }
  return lines.map(({ place, cells }) => [formatCells(Object.fromEntries(cells)).join(', '), ...(place ? [place] : [])].join(' '));
}

export function writeScenario(out: Out, { id, title, expect, data, seen, steps }: Scenario): void {
  out.line(0, 'scenario', id, title === undefined ? undefined : quote(title), writeAttrs({ expect }, SCENARIO));
  for (const line of dataLines({ ...(data ? { data } : {}), ...(seen ? { seen } : {}) })) out.line(1, DATA, line);
  for (const step of steps) writeStep(out, step);
}
