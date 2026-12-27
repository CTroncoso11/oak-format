import { describe, expect, it } from 'vitest';
import { analyze } from './analyze.js';

const told = (text: string): string[] => analyze(text).problems.map(({ line, col, endCol, message, isNotice }) => `${line}:${col}-${endCol} ${isNotice ? 'notice' : 'error'} ${message}`);

const flow = (...steps: string[]): string => ['flow right', 'web "Web"', 'api "API"', 'db "DB"', 'web -> api', 'animate build', ...steps.map((step) => `  step ${step}`)].join('\n');

describe('the names of the steps', () => {
  it('tells a piece that does not exist, in its place, and the drawing goes on', () => {
    expect(told(flow('web', 'zzz : "Hola"'))).toEqual(['8:8-11 notice no existe el elemento "zzz".']);
    expect(analyze(flow('zzz')).drawable).toMatchObject({ animate: { steps: [{ ids: ['zzz'] }] } });
  });

  it('offers the name that is meant, and to make the piece', () => {
    const [problem] = analyze(flow('ap')).problems;
    expect(problem?.message).toContain('api');
    expect(problem?.fixes.map(({ kind }) => kind)).toEqual(['use', 'create']);
  });

  it('tells one end that is lost, and not its connection too', () => {
    expect(told(flow('web -> zzz'))).toHaveLength(1);
  });

  it('tells a connection that nobody wrote, and takes it in the other direction', () => {
    expect(told(flow('web -> db')).join()).toContain('no hay una conexión entre "web" y "db"');
    expect(told(flow('api -> web'))).toEqual([]);
  });

  it('takes the place of a message, and tells one that is not there', () => {
    const sequence = (step: string): string => `sequence\nparticipant a "A"\nparticipant b "B"\na -> b : hola\nanimate build\n  step ${step}`;
    expect(told(sequence('steps.0'))).toEqual([]);
    expect(told(sequence('a -> b'))).toEqual([]);
    const [problem] = analyze(sequence('steps.7')).problems;
    expect(problem).toMatchObject({ isNotice: true, fixes: [] });
  });

  it('knows the groups, the tasks and the ends of a sankey', () => {
    expect(told('architecture right\nzone core "Core"\n  api "API"\nanimate build\n  step core\n  step api')).toEqual([]);
    expect(told('gantt\nsection "Uno"\n  design "Diseño" [start: 2026-01-01, duration: 2w]\nanimate build\n  step design\n  step zzz')).toEqual(['6:8-11 notice no existe el elemento "zzz".']);
    expect(told('sankey format 3\na -> b : 5\nanimate build\n  step a\n  step zzz')).toEqual(['5:8-11 notice no existe el elemento "zzz".']);
  });

  it('says nothing of the types whose pieces have no names', () => {
    expect(told('mindmap\nroot "Uno"\n  "Dos"\nanimate build\n  step zzz').filter((line) => line.includes('notice'))).toEqual([]);
  });
});
