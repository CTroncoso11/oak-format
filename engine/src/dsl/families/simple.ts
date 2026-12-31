import { dslTexts } from '../../i18n/dsl.js';
import { nearHint } from '../hints.js';
import { formatText, formatWord } from '../lexer.js';
import { writeAttrs, type Path } from '../context.js';
import type { Family } from '../document.js';
import { list, type FieldTable, type JsonObject } from '../values.js';
import { COMMIT_KINDS } from '../vocab.js';
import { asRecord, idOf, join, readDeclTail } from './shared.js';
import { listOf } from '../../model/read-json.js';

const ACTIONS: Record<string, { head: 'name' | 'id' | 'message'; table: FieldTable }> = {
  commit: { head: 'message', table: { message: 'str', id: 'str', tag: 'str', kind: { enum: COMMIT_KINDS } } },
  branch: { head: 'name', table: { name: 'str' } },
  checkout: { head: 'name', table: { name: 'str' } },
  merge: { head: 'name', table: { name: 'str', id: 'str', tag: 'str' } },
  'cherry-pick': { head: 'id', table: { id: 'str', tag: 'str' } },
};

const DO: FieldTable = { do: 'str' };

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
        readDeclTail(doc, line, 2, action, path, undefined, doc.dress(DO, 'piece'), dslTexts().what.action(t[1].value));
        actions.push(action);
      } else if (!spec) {
        doc.error(line, dslTexts().simple.expectedAction(t[0]?.value ?? ''), t[0], undefined, [], [nearHint(t[0], Object.keys(ACTIONS))]);
      } else {
        const action: JsonObject = { do: verb };
        doc.mark(path, line);
        if (spec.head === 'message') readDeclTail(doc, line, 1, action, path, 'message', doc.dress(spec.table, 'piece'), dslTexts().what.commit);
        else {
          const value = idOf(t[1]);
          if (value === undefined) doc.error(line, spec.head === 'name' ? dslTexts().simple.missingBranch(verb) : dslTexts().simple.missingCommitId(verb), t[0]);
          else {
            action[spec.head] = value;
            doc.mark([...path, spec.head], line, t[1]);
          }
          readDeclTail(doc, line, value === undefined ? 1 : 2, action, path, undefined, doc.dress(spec.table, 'piece'), dslTexts().what.verb(verb));
        }
        actions.push(action);
      }
      for (const child of line.children) visit(child);
    };
    for (const line of lines) visit(line);
  },
  write(w) {
    for (const raw of listOf(w.data.actions)) {
      const a = asRecord(raw);
      const spec = typeof a.do === 'string' && Object.hasOwn(ACTIONS, a.do) ? ACTIONS[a.do] : undefined;
      if (!spec) {
        w.line(0, join('do', formatWord(String(a.do)), writeAttrs(a, w.dress(DO, 'piece'), { skip: ['do'] })));
        continue;
      }
      const head = a[spec.head];
      const headText = typeof head === 'string' ? (spec.head === 'message' ? formatText(head) : formatWord(head)) : undefined;
      w.line(0, join(String(a.do), headText, writeAttrs(a, w.dress(spec.table, 'piece'), { skip: ['do', ...(headText ? [spec.head] : [])] })));
    }
  },
};
