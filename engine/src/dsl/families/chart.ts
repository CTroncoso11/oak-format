import { dslTexts } from '../../i18n/dsl.js';
import { nearHint } from '../hints.js';
import { formatWord, isNumberText, type SourceLine } from '../lexer.js';
import { isPunct, writeAttrs, type Path } from '../context.js';
import type { DocParser, DocWriter, Family } from '../document.js';
import { DATA_WORD, readQuery, writeQuery } from '../query.js';
import { splitAtCommas } from '../cells.js';
import { formatAny, isObject, list, type FieldTable, type JsonObject, type JsonValue } from '../values.js';
import { CHART_KINDS, NEW_CHART_KINDS, STATUSES } from '../vocab.js';
import { FORMAT_FIVE } from '../../model/look/rules.js';
import { withLook } from './dress.js';
import { asRecord, idOf, join } from './shared.js';
import { listOf } from '../../model/read-json.js';

const DIRECTIVES: FieldTable = { kind: { enum: CHART_KINDS }, unit: 'str', yMin: 'num', yMax: 'num', showValues: 'bool', categories: 'strs' };
const SERIES: FieldTable = { name: 'str', values: 'any', status: { enum: STATUSES } };
const POINT: FieldTable = { size: 'num', label: 'str' };
const POINTS_WORD = 'points';

function readSeries(doc: DocParser, line: SourceLine, series: JsonValue[]): void {
  const t = line.tokens;
  const path: Path = ['series', series.length];
  const name = idOf(t[1]);
  if (name === undefined) {
    doc.error(line, dslTexts().simple.missingSeriesName, t[0]);
    return;
  }
  const tail = doc.tail(line, 2, false);
  const values: JsonValue[] = [];
  for (let k = 2; k < tail.end; k++) {
    const tok = t[k];
    if (!tok || isPunct(tok, ',')) continue;
    doc.mark([...path, 'values', values.length], line, tok);
    if (tok.kind === 'word' && isNumberText(tok.value)) values.push(Number(tok.value));
    else {
      doc.error(line, dslTexts().simple.notANumber(tok.value), tok, undefined, [...path, 'values', values.length]);
      values.push(tok.value);
    }
  }
  const obj: JsonObject = { name, values };
  doc.mark(path, line);
  doc.mark([...path, 'name'], line, t[1]);
  doc.applyAttrs(line, tail.attrs, doc.dress(SERIES, 'piece'), obj, path, dslTexts().what.series);
  series.push(obj);
}

/** `points 9, 45990, pagado [size: 3]`: one dot of a scatter chart. */
function readPoint(doc: DocParser, line: SourceLine): void {
  const points = list(doc.data, POINTS_WORD);
  const path: Path = [POINTS_WORD, points.length];
  if (points.length === 0) doc.mark([POINTS_WORD], line);
  const tail = doc.tail(line, 1, false);
  const [x, y, group, ...more] = splitAtCommas(line.tokens, 1, tail.end);
  const numberOf = (toks: typeof x): number | undefined => (toks?.length === 1 && toks[0]?.kind === 'word' && isNumberText(toks[0].value) ? Number(toks[0].value) : undefined);
  const [px, py] = [numberOf(x), numberOf(y)];
  const [first, last] = [group?.[0], group?.at(-1)];
  if (px === undefined || py === undefined || more.length > 0 || (group && !first)) {
    doc.error(line, dslTexts().data.badPoints, px === undefined ? (x?.[0] ?? line.tokens[0]) : py === undefined ? (y?.[0] ?? x?.[0]) : line.tokens[tail.end - 1]);
    return;
  }
  const point: JsonObject = { x: px, y: py };
  doc.mark(path, line);
  if (first && last) {
    point.group = first === last ? first.value : line.raw.slice(first.start, last.end);
    doc.mark([...path, 'group'], line, first, last);
  }
  doc.applyAttrs(line, tail.attrs, doc.dress(POINT, 'piece'), point, path, dslTexts().data.points);
  points.push(point);
}

const POINT_KEYS = ['x', 'y', 'group', ...Object.keys(withLook(POINT, 'piece', FORMAT_FIVE))];
const isPoint = (v: unknown): v is Record<string, unknown> =>
  isObject(v) && Number.isFinite(v.x) && Number.isFinite(v.y) && (v.group === undefined || typeof v.group === 'string') && Object.keys(v).every((key) => POINT_KEYS.includes(key));
const arePoints = (v: unknown): v is Record<string, unknown>[] => Array.isArray(v) && v.length > 0 && v.every(isPoint);

function readLine(doc: DocParser, line: SourceLine, series: JsonValue[]): void {
  const word = line.tokens[0]?.kind === 'word' ? line.tokens[0].value : undefined;
  if (doc.hasData && word === DATA_WORD) {
    if (doc.data.data !== undefined) {
      doc.consume(line);
      doc.error(line, dslTexts().data.repeatedLine(DATA_WORD), line.tokens[0]);
      return;
    }
    const query = readQuery(doc, line);
    if (query) doc.data.data = query;
    return;
  }
  doc.consume(line);
  if (doc.hasData && word === POINTS_WORD) readPoint(doc, line);
  else if (word === 'series') readSeries(doc, line, series);
  else doc.error(line, dslTexts().simple.expectedSeries(line.tokens[0]?.value ?? ''), line.tokens[0], undefined, [], [nearHint(line.tokens[0], ['series', ...Object.keys(DIRECTIVES), ...(doc.hasData ? [DATA_WORD, POINTS_WORD] : [])])]);
}

function writeSeries(w: DocWriter): void {
  for (const raw of listOf(w.data.series)) {
    const s = asRecord(raw);
    const values = Array.isArray(s.values) && s.values.every((v) => typeof v === 'number') ? s.values.map(formatAny).join(', ') : undefined;
    const name = typeof s.name === 'string' ? formatWord(s.name) : '""';
    w.line(0, join('series', name, values, writeAttrs(s, w.dress(SERIES, 'piece'), { skip: [...(typeof s.name === 'string' ? ['name'] : []), ...(values !== undefined ? ['values'] : [])] })));
  }
}

export const chart: Family = {
  directives: DIRECTIVES,
  bodyKeys: ['series'],
  dataKeys: ({ points }) => [DATA_WORD, ...(arePoints(points) ? [POINTS_WORD] : [])],
  keywords: ['series'],
  headWord: { key: 'kind', values: CHART_KINDS, newer: NEW_CHART_KINDS },
  parse(lines, doc) {
    const series = list(doc.data, 'series');
    for (const line of lines) readLine(doc, line, series);
    if (series.length === 0 && (doc.data.data !== undefined || doc.data.points !== undefined)) delete doc.data.series;
  },
  write(w) {
    writeSeries(w);
    if (!w.hasData) return;
    writeQuery(w, w.data.data);
    const { points } = w.data;
    for (const { x, y, group, ...rest } of arePoints(points) ? points : []) {
      w.line(0, POINTS_WORD, [x, y, ...(typeof group === 'string' ? [formatWord(group)] : [])].join(', '), writeAttrs(rest, w.dress(POINT, 'piece')));
    }
  },
};
