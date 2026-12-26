import { readDelimited, type DelimitedCell } from '../delimited.js';
import { BodyError, branch, lineIndex, scalar, under } from './node.js';
import type { BodyNode, Parsed, Span } from './types.js';

function cellsOf(text: string): DelimitedCell[][] {
  const read = readDelimited(text);
  if ('unclosed' in read) throw new BodyError('csv-quote', read.unclosed.offset);
  return read.rows.map(({ cells }) => cells).filter((cells) => cells.length > 1 || cells[0]?.value.trim() !== '');
}

export function parseCsv(text: string): Parsed {
  const lineAt = lineIndex(text);
  const [head = [], ...rest] = cellsOf(text);
  const columns = head.map((cell) => cell.value.trim());
  const hidden: Span[] = [];
  const rows = rest.map((cells): BodyNode => {
    const start = cells[0]?.start ?? 0;
    if (cells.length > columns.length) throw new BodyError('csv-cells', start);
    const place = { private: false, line: lineAt(start) };
    const children = columns.map((column, i) => {
      const cell = cells[i];
      const inner = under(place, column, place.line);
      if (inner.private && cell) hidden.push([cell.start, cell.end]);
      return scalar(inner, cell?.value ?? '');
    });
    return branch(place, 'object', children);
  });
  return {
    tree: branch({ private: false, line: 1 }, 'list', rows),
    hidden,
    table: { columns, rows: rest.map((cells) => columns.map((_, i) => cells[i]?.value ?? '')) },
  };
}
