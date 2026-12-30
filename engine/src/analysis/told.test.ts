import { afterEach, describe, expect, it } from 'vitest';
import { langFrom } from '../i18n/lang.js';
import { applyFix } from '../test-utils/apply-fix.js';
import { analyze } from './analyze.js';

afterEach(() => langFrom(() => 'es'));

const errorsIn = (text: string): number[] => [...new Set(analyze(text).problems.flatMap(({ line, isNotice }) => (isNotice ? [] : [line])))];

/** What each problem of a line is on. */
const wordsAt = (text: string, line: number): string[] => analyze(text).problems.flatMap((problem) => (problem.line === line ? [(text.split('\n')[line - 1] ?? '').slice(problem.col - 1, problem.endCol - 1)] : []));

describe('a wrong line does not hide the others', () => {
  it.each([
    ['a type with one letter less', 'architectur right\napi "API" [tech: raect]\napi --> db', [1, 2, 3]],
    ['a first line that nobody understands', '=>\nzone z "Z"\n  api "API" [tech: raect]\n  db "DB"\napi -> dv', [1, 3, 5]],
    ['a format that is not a number', 'flow right format x\na "A"\nmotion beat 2x\n  at 0% [scale: 1]\na -> b', [1, 3, 5]],
    ['a page without its word', 'pages "P"\nsecond "Two"\n  chart bar\n  categoris A, B\n  series Done 1, 2\npage x "X"\n  flow right\n  a "A" [knd: start]', [2, 3, 4, 8]],
    ['the type of a page', 'pages "P"\npage x "X"\n  chrt bar\n  categories A, B\n  serie Done 1, 2', [3, 5]],
    ['a table with wrong columns', 'chart heatmap format 3\ndataset d "D"\n  id columns number, city text\n  row 1, Lima\n  row x, Quito\ndata d [x: id, y: city]', [2, 3, 5]],
    ['a step that is not a step', 'flow right format 2\npacket p "P"\na "A"\nb "B"\na -> b\nanimate scene\n  %% : "One"\n    send p a -> b [over: x]\n  step a hold y', [7, 8, 9]],
    ['a line too much to the right', 'wireframe\ndevice phone\n screen "Pay"\n  navbr My shop\n  button Pay [variant: primry]', [3, 4, 5]],
  ])('%s', (_what, text, lines) => {
    expect(errorsIn(text)).toEqual(lines);
  });

  it('tells what the schema looks at last', () => {
    expect(errorsIn('sankey format 3\nweb "Web" [color: gren]\nweb "Again"\nweb -> card : 4')).toEqual([2, 3]);
  });

  it('says nothing of the names that the wrong line was going to give', () => {
    expect(errorsIn('architecture right\nzone, cloud "Cloud"\n  api "API"\ndb "DB"\ncloud -> db\napi -> db')).toEqual([2]);
  });

  it('does not judge a file for a newer program', () => {
    expect(errorsIn('flow right format 99\na "A"\nnothing known here')).toEqual([1]);
  });

  it('puts the fixes on the text as it is', () => {
    const text = 'pages "P"\nsecond "Two"\n  chart bar\n  categoris A, B\n  series Done 1, 2';
    const [fix] = analyze(text).problems.find(({ line }) => line === 4)?.fixes ?? [];
    expect(fix && applyFix(text, fix)).toBe(text.replace('categoris', 'categories'));
  });
});

describe('what draws today is not an error', () => {
  it('only notes a bracket that is a letter of a text', () => {
    const { problems } = analyze('mindmap\nroot Shop\n  Sell [new one');
    expect(problems.map(({ isNotice }) => isNotice)).toEqual([true]);
  });
});

describe('two lanes with the same id', () => {
  it('are told on the second one', () => {
    const text = 'flow right\nlane a "A"\n  x "X"\nlane a "B"\n  y "Y"\nx -> y';
    expect(errorsIn(text)).toEqual([4]);
    expect(wordsAt(text, 4)).toEqual(['a']);
  });
});

describe('a fix is tried before it is shown', () => {
  it('is not offered when its line stays wrong', () => {
    const { problems } = analyze('architecture right\napi "API"\ndb "DB"\naip -> -> db');
    for (const fix of problems.flatMap(({ fixes }) => fixes)) {
      const left = analyze(applyFix('architecture right\napi "API"\ndb "DB"\naip -> -> db', fix)).problems;
      expect(left.length).toBeLessThanOrEqual(problems.length);
    }
  });

  it('does not take the place of another number', () => {
    const [problem] = analyze('flow right format 1\na "A" [fill: red]').problems;
    expect(problem?.fixes[0] && applyFix('flow right format 1\na "A" [fill: red]', problem.fixes[0])).toMatch(/^flow right format [2345]\n/);
  });
});

describe('blocks of a sequence without their end', () => {
  it.each([
    ['one', 'sequence\nservice a "A"\nloop "x"\na -> a : b'],
    ['one with another inside that is further in', 'sequence\nservice a "A"\n  loop "x"\n  a -> a : b\n  opt "y"\n    a -> a : c'],
    ['two', 'sequence\nservice a "A"\nloop "x"\nopt "y"\na -> a : c'],
  ])('%s', (_what, text) => {
    const [fix] = analyze(text).problems[0]?.fixes ?? [];
    expect(fix && errorsIn(applyFix(text, fix))).toEqual([]);
  });
});
