import { describe, expect, it } from 'vitest';
import { parseOak } from '../../dsl/index.js';
import { DIAGRAM_TYPES } from '../../dsl/vocab.js';
import { directivesOf, familyOf } from './families.js';

const messagesOf = (type: string, line: string): string[] => parseOak(`${type}\n${line}\n`).errors.map(({ message }) => message);
/** Whether the reader takes the line as one about the whole diagram, and puts it at the root. */
const isAtRoot = (type: string, word: string, line: string): boolean => {
  const { data } = parseOak(`${type}\n${line}\n`);
  return typeof data === 'object' && data !== null && Object.hasOwn(data, word);
};

describe('the lines about the whole diagram', () => {
  it('are the ones that the reader knows in each type', () => {
    for (const type of DIAGRAM_TYPES) {
      const own = Object.keys(familyOf(type)?.directives ?? {});
      for (const [word, kind] of Object.entries(directivesOf(type))) {
        if (own.includes(word)) continue;
        const value = typeof kind === 'object' ? kind.enum[0] : kind === 'num' ? '2' : kind === 'bool' ? '' : '"x"';
        expect(isAtRoot(type === 'topic' ? 'topic t "T" format 3' : type, word, `${word} ${value}`), `${type}: ${word}`).toBe(true);
        expect(messagesOf(type, `${word} ${value}`).filter((message) => message.includes(`«${word}»`))).toEqual([]);
      }
    }
  });
});
