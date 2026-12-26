import { describe, expect, it } from 'vitest';
import { readDelimited, type Delimited } from './delimited.js';

const values = (read: Delimited): string[][] => ('rows' in read ? read.rows.map((row) => row.cells.map((cell) => cell.value)) : []);

describe('delimited text', () => {
  it('finds the separator outside quotes', () => {
    expect(values(readDelimited('"a,b,c";d\n1;2'))).toEqual([['a,b,c', 'd'], ['1', '2']]);
    expect(values(readDelimited('a\tb\n1\t2\n'))).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('marks what is written after a closing quote, and says where a quote is not closed', () => {
    const read = readDelimited('a,"b"c ,d');
    expect(values(read)).toEqual([['a', 'bc', 'd']]);
    expect('rows' in read && read.rows[0]?.loose).toBe(1);
    expect(readDelimited('a\n"x')).toEqual({ unclosed: { line: 2, offset: 2 } });
  });
});
