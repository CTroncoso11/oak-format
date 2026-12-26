import { dslTexts } from '../../i18n/dsl.js';
import { formatText, formatWord, isNumberText } from '../lexer.js';
import { isPunct, writeAttrs, type Path } from '../context.js';
import type { Family } from '../document.js';
import { formatAny, list, type FieldTable, type JsonObject, type JsonValue } from '../values.js';
import { CHART_KINDS, COMMIT_KINDS, STATUSES } from '../vocab.js';
import { asArray, asRecord, idOf, join, readDeclTail } from './shared.js';

/* ---------- gitgraph ---------- */

const ACTIONS: Record<string, { head: 'name' | 'id' | 'message'; table: FieldTable }> = {
  commit: { head: 'message', table: { message: 'str', id: 'str', tag: 'str', kind: { enum: COMMIT_KINDS } } },
  branch: { head: 'name', table: { name: 'str' } },
  checkout: { head: 'name', table: { name: 'str' } },
  merge: { head: 'name', table: { name: 'str', id: 'str', tag: 'str' } },
  'cherry-pick': { head: 'id', table: { id: 'str', tag: 'str' } },
};

export const gitgraph: Family = {
  directives: { mainBranch: 'str' },
  bodyKeys: ['actions'],
  keywords: [...Object.keys(ACTIONS), 'switch', 'do'],
  parse(lines, doc) {
    const actions = list(doc.data, 'actions');
    const visit = (line: (typeof lines)[number]): void => {
      doc.consume(line);
      const t = line.tokens;
      const word = t[0]?.kind === 'word' ? t[0].value : '';
      const verb = word === 'switch' ? 'checkout' : word;
      const spec = Object.hasOwn(ACTIONS, verb) ? ACTIONS[verb] : undefined;
      const path: Path = ['actions', actions.length];
      if (verb === 'do' && t[1] && t[1].kind !== 'punct') {
        const action: JsonObject = { do: t[1].value };
        doc.mark(path, line);
        readDeclTail(doc, line, 2, action, path, undefined, { do: 'str' }, dslTexts().what.action(t[1].value));
        actions.push(action);
      } else if (!spec) {
        doc.error(line, dslTexts().simple.expectedAction(t[0]?.value ?? ''), t[0]);
      } else {
        const action: JsonObject = { do: verb };
        doc.mark(path, line);
        if (spec.head === 'message') readDeclTail(doc, line, 1, action, path, 'message', spec.table, dslTexts().what.commit);
        else {
          const value = idOf(t[1]);
          if (value === undefined) doc.error(line, spec.head === 'name' ? dslTexts().simple.missingBranch(verb) : dslTexts().simple.missingCommitId(verb), t[0]);
          else {
            action[spec.head] = value;
            doc.mark([...path, spec.head], line, t[1]);
          }
          readDeclTail(doc, line, value === undefined ? 1 : 2, action, path, undefined, spec.table, dslTexts().what.verb(verb));
        }
        actions.push(action);
      }
      for (const child of line.children) visit(child);
    };
    for (const line of lines) visit(line);
  },
  write(w) {
    for (const raw of asArray(w.data.actions)) {
      const a = asRecord(raw);
      const spec = typeof a.do === 'string' && Object.hasOwn(ACTIONS, a.do) ? ACTIONS[a.do] : undefined;
      if (!spec) {
        w.line(0, join('do', formatWord(String(a.do)), writeAttrs(a, { do: 'str' }, { skip: ['do'] })));
        continue;
      }
      const head = a[spec.head];
      const headText = typeof head === 'string' ? (spec.head === 'message' ? formatText(head) : formatWord(head)) : undefined;
      w.line(0, join(String(a.do), headText, writeAttrs(a, spec.table, { skip: ['do', ...(headText ? [spec.head] : [])] })));
    }
  },
};

/* ---------- chart ---------- */

const SERIES: FieldTable = { name: 'str', values: 'any', status: { enum: STATUSES } };

export const chart: Family = {
  directives: { kind: { enum: CHART_KINDS }, unit: 'str', yMin: 'num', yMax: 'num', showValues: 'bool', categories: 'strs' },
  bodyKeys: ['series'],
  keywords: ['series'],
  headWord: { key: 'kind', values: CHART_KINDS },
  parse(lines, doc) {
    const series = list(doc.data, 'series');
    for (const line of lines) {
      doc.consume(line);
      const t = line.tokens;
      if (!(t[0]?.kind === 'word' && t[0].value === 'series')) {
        doc.error(line, dslTexts().simple.expectedSeries(t[0]?.value ?? ''), t[0]);
        continue;
      }
      const path: Path = ['series', series.length];
      const name = idOf(t[1]);
      if (name === undefined) {
        doc.error(line, dslTexts().simple.missingSeriesName, t[0]);
        continue;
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
      doc.applyAttrs(line, tail.attrs, SERIES, obj, path, dslTexts().what.series);
      series.push(obj);
    }
  },
  write(w) {
    for (const raw of asArray(w.data.series)) {
      const s = asRecord(raw);
      const values = Array.isArray(s.values) && s.values.every((v) => typeof v === 'number') ? s.values.map(formatAny).join(', ') : undefined;
      const name = typeof s.name === 'string' ? formatWord(s.name) : '""';
      w.line(0, join('series', name, values, writeAttrs(s, SERIES, { skip: [...(typeof s.name === 'string' ? ['name'] : []), ...(values !== undefined ? ['values'] : [])] })));
    }
  },
};
