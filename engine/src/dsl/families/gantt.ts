import { dslTexts } from '../../i18n/dsl.js';
import { formatWord, type SourceLine } from '../lexer.js';
import type { Path } from '../context.js';
import type { DocParser, DocWriter, Family } from '../document.js';
import { formatAny, isObject, list, put, record, type FieldTable, type JsonObject } from '../values.js';
import { GANTT_BAR_TEXTS, GANTT_SCALES, GANTT_STATUSES, SHAPE_COLORS } from '../vocab.js';
import { writeAttrs } from '../context.js';
import { asRecord, declLine, idOf, join, readDeclTail } from './shared.js';
import { listOf } from '../../model/read-json.js';

const COLOR = { enum: SHAPE_COLORS };
const SECTION: FieldTable = { title: 'str', color: COLOR, collapsed: 'bool', tasks: 'any' };
const MARKER: FieldTable = { label: 'str', date: 'str', color: COLOR };
const BASELINE: FieldTable = { start: 'str', end: 'str' };
const TASK: FieldTable = {
  name: 'str',
  start: 'str',
  after: 'idOrIds',
  lag: 'str',
  duration: 'str',
  end: 'str',
  milestone: 'bool',
  status: { enum: GANTT_STATUSES },
  progress: 'num',
  owner: 'str',
  color: COLOR,
  label: 'str',
};

function readTask(doc: DocParser, line: SourceLine, section: JsonObject, sectionPath: Path): void {
  doc.consume(line);
  const tasks = list(section, 'tasks');
  const path: Path = [...sectionPath, 'tasks', tasks.length];
  const id = idOf(line.tokens[0]);
  if (id === undefined) {
    doc.error(line, dslTexts().gantt.expectedTask, line.tokens[0]);
    return;
  }
  const task: JsonObject = { id };
  doc.mark(path, line);
  doc.mark([...path, 'id'], line, line.tokens[0]);
  readDeclTail(doc, line, 1, task, path, 'name', doc.dress(TASK, 'piece'), dslTexts().what.task);
  tasks.push(task);
  for (const child of line.children) readTask(doc, child, section, sectionPath);
}

/** `baseline id [start: 2026-12-14, end: 2026-12-18]`: the agreed dates of a task. */
function readBaseline(doc: DocParser, line: SourceLine): void {
  doc.consume(line);
  const tok = line.tokens[1];
  const id = tok?.kind === 'punct' ? undefined : idOf(tok);
  if (id === undefined) {
    doc.error(line, dslTexts().gantt.expectedBaseline, line.tokens[0]);
    return;
  }
  const baseline = record(doc.data, 'baseline');
  if (Object.hasOwn(baseline, id)) doc.error(line, dslTexts().gantt.repeatedBaseline(id), tok);
  const path: Path = ['baseline', id];
  const obj: JsonObject = {};
  doc.mark(path, line, tok);
  readDeclTail(doc, line, 2, obj, path, undefined, BASELINE, dslTexts().what.baseline);
  put(baseline, id, obj);
  if (line.children.length > 0) doc.error(line.children[0] ?? line, dslTexts().gantt.baselineWithChildren);
}

function writeBaseline(w: DocWriter): void {
  const base = w.data.baseline;
  if (base === undefined) return;
  const entries = isObject(base) ? Object.entries(base) : [];
  if (entries.length === 0 || !entries.every(([, v]) => isObject(v))) {
    w.line(0, `set baseline: ${formatAny(base)}`);
    return;
  }
  for (const [id, v] of entries) w.line(0, join('baseline', formatWord(id), writeAttrs(asRecord(v), BASELINE)));
}

export const gantt: Family = {
  directives: {
    today: 'str',
    scale: { enum: GANTT_SCALES },
    workdays: 'bool',
    holidays: 'strs',
    summaries: 'bool',
    critical: 'bool',
    barText: { enum: GANTT_BAR_TEXTS },
    workload: 'bool',
  },
  bodyKeys: ['sections', 'markers', 'baseline'],
  optionalLists: ['markers'],
  keywords: ['section', 'marker', 'baseline'],
  parse(lines, doc) {
    const sections = list(doc.data, 'sections');
    let current: { obj: JsonObject; path: Path } | undefined;
    for (const line of lines) {
      const first = line.tokens[0];
      if (first?.kind === 'word' && first.value === 'marker') {
        doc.consume(line);
        const markers = list(doc.data, 'markers');
        const path: Path = ['markers', markers.length];
        const obj: JsonObject = {};
        doc.mark(path, line);
        readDeclTail(doc, line, 1, obj, path, 'label', doc.dress(MARKER, 'piece'), dslTexts().what.marker);
        markers.push(obj);
        if (line.children.length > 0) doc.error(line.children[0] ?? line, dslTexts().gantt.markerWithChildren);
      } else if (first?.kind === 'word' && first.value === 'baseline') readBaseline(doc, line);
      else if (first?.kind === 'word' && first.value === 'section') {
        doc.consume(line);
        const path: Path = ['sections', sections.length];
        const obj: JsonObject = { title: '', tasks: [] };
        doc.mark(path, line);
        readDeclTail(doc, line, 1, obj, path, 'title', doc.dress(SECTION, 'zone'), dslTexts().what.section);
        sections.push(obj);
        current = { obj, path };
        for (const child of line.children) readTask(doc, child, obj, path);
      } else if (current) readTask(doc, line, current.obj, current.path);
      else {
        doc.consume(line);
        doc.error(line, dslTexts().gantt.taskOutsideSection, first);
      }
    }
  },
  write(w) {
    for (const raw of listOf(w.data.markers)) {
      const m = asRecord(raw);
      w.line(0, declLine(['marker'], m.label, m, w.dress(MARKER, 'piece'), { labelKey: 'label' }));
    }
    for (const raw of listOf(w.data.sections)) {
      const s = asRecord(raw);
      w.line(0, declLine(['section'], s.title, s, w.dress(SECTION, 'zone'), { labelKey: 'title', structural: ['tasks'] }));
      for (const t of listOf(s.tasks)) {
        const task = asRecord(t);
        w.line(1, declLine([formatWord(String(task.id))], task.name, task, w.dress(TASK, 'piece'), { labelKey: 'name', skip: ['id'] }));
      }
    }
    writeBaseline(w);
  },
};
