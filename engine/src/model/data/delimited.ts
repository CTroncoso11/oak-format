/* The one reader of delimited text (CSV, TSV, `;`), for the tables that are imported and the bodies that are shown. */

export interface DelimitedCell {
  /** Line breaks inside quotes stay as they are written. */
  value: string;
  /** Where the field starts and ends in the text, its quotes included. */
  start: number;
  end: number;
}

export interface DelimitedRow {
  cells: DelimitedCell[];
  line: number;
  /** The line with something written after a closing quote, which stays in the value. */
  loose?: number;
}

/** `unclosed`: the line and the place of a quote that is never closed. */
export type Delimited = { rows: DelimitedRow[] } | { unclosed: { line: number; offset: number } };

const DELIMITERS = [';', '\t', ','] as const;

/** Counted outside quotes on the first line that says something. */
function detectDelimiter(text: string): string {
  const counts = new Map<string, number>(DELIMITERS.map((mark) => [mark, 0]));
  let quoted = false;
  let written = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === '\n' || char === '\r')) {
      if (written) break;
    } else if (!quoted) {
      const count = counts.get(char);
      if (count !== undefined) counts.set(char, count + 1);
    }
    written ||= char.trim() !== '';
  }
  const best = DELIMITERS.reduce((most, mark) => ((counts.get(mark) ?? 0) > (counts.get(most) ?? 0) ? mark : most));
  return counts.get(best) ? best : ',';
}

export function readDelimited(text: string): Delimited {
  const delimiter = detectDelimiter(text);
  const rows: DelimitedRow[] = [];
  let line = 1;
  let rowLine = 1;
  let cells: DelimitedCell[] = [];
  let value = '';
  let start = 0;
  let quote: { line: number; offset: number } | undefined;
  let closed = false;
  let loose: number | undefined;
  const endCell = (end: number): void => {
    cells.push({ value, start, end });
    value = '';
    closed = false;
    start = end + 1;
  };
  const endRow = (end: number): void => {
    endCell(end);
    rows.push({ cells, line: rowLine, ...(loose === undefined ? {} : { loose }) });
    cells = [];
    loose = undefined;
  };
  for (let index = 0; index < text.length; index++) {
    const char = text[index] ?? '';
    const isBreak = char === '\r' || char === '\n';
    const isPair = char === '\r' && text[index + 1] === '\n';
    if (quote) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          value += '"';
          index++;
        } else {
          quote = undefined;
          closed = true;
        }
      } else if (isBreak) {
        if (isPair) index++;
        value += isPair ? '\r\n' : char;
        line++;
      } else value += char;
    } else if (char === delimiter) endCell(index);
    else if (isBreak) {
      endRow(index);
      if (isPair) index++;
      start = index + 1;
      rowLine = ++line;
    } else if (closed) {
      if (char === ' ' || char === '\t') continue;
      loose ??= line;
      value += char;
    } else if (char === '"' && value.trim() === '') {
      value = '';
      quote = { line, offset: index };
    } else value += char;
  }
  if (quote) return { unclosed: quote };
  if (closed || value !== '' || cells.length > 0) endRow(text.length);
  return { rows };
}
