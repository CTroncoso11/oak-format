import { isPrivateName } from '../private.js';
import type { BodyFormat } from '../types.js';
import type { BodyToken, BodyTokenKind, Span } from './types.js';

type Rule = [BodyTokenKind, RegExp];

const QUOTED = /"(?:[^"\\\n]|\\.)*"/;
const NUMBER = /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/;
const WORD = /\b(?:true|false|null)\b/;

const SQL_WORDS =
  /\b(?:select|from|where|insert|into|values|update|set|delete|and|or|not|null|join|left|right|inner|outer|on|group|order|by|having|limit|offset|as|create|table|alter|drop|primary|key|begin|commit|rollback|returning|distinct|union|in|is|like|between|case|when|then|else|end|asc|desc|true|false)\b/;

const RULES: Record<BodyFormat, Rule[]> = {
  json: [['key', /"(?:[^"\\\n]|\\.)*"(?=\s*:)/], ['string', QUOTED], ['number', NUMBER], ['word', WORD], ['punct', /[{}[\],:]/]],
  xml: [
    ['comment', /<!--[\s\S]*?-->|<\?[\s\S]*?\?>/],
    ['key', /<\/?[^\s<>/!]+|(?<![\p{L}\p{N}_.:-])[\p{L}_][\p{L}\p{N}_.:-]*(?=\s*=\s*["'])/u],
    ['punct', /\/?>|=/],
    ['string', /"[^"<\n]*"|'[^'<\n]*'/],
  ],
  yaml: [
    ['comment', /(?<=^|\s)#.*/],
    ['key', /(?<=^[ \t]*(?:- )*)(?:"[^"\n]*"|'[^'\n]*'|[^\s:"'#-][^:#\n]*)(?=:(?:\s|$))/],
    ['string', /"(?:[^"\\\n]|\\.)*"|'(?:[^'\n]|'')*'/],
    ['word', WORD],
    ['number', /(?<=[:-][ \t]+)-?\d+(?:\.\d+)?(?=\r?$)/],
    ['punct', /(?<=^[ \t]*)-(?=\s)|:(?=\s|$)/],
  ],
  csv: [['string', /"(?:[^"]|"")*"/], ['number', /(?<=^|[,;\t])-?\d+(?:\.\d+)?(?=[,;\t]|\r?$)/], ['punct', /[,;\t]/]],
  form: [['key', /(?<=^|&)[^=&\n]+(?==)/], ['word', /%[0-9A-Fa-f]{2}|\+/], ['punct', /[&=]/]],
  multipart: [['comment', /^--.*/], ['key', /^[\w-]+(?=:)/], ['string', /"[^"\n]*"/], ['number', NUMBER]],
  sql: [['comment', /--.*|\/\*[\s\S]*?\*\//], ['string', /'(?:[^']|'')*'/], ['word', new RegExp(SQL_WORDS.source, 'i')], ['number', NUMBER], ['punct', /[(),;=<>*.]/]],
  graphql: [
    ['comment', /#.*/],
    ['string', /"""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"/],
    ['word', /\b(?:query|mutation|subscription|fragment|on|true|false|null)\b/],
    ['key', /\b[A-Za-z_]\w*(?=\s*:)/],
    ['number', NUMBER],
    ['punct', /[{}()[\]:!=,@$|&.]/],
  ],
  text: [],
};

type Piece = { start: number; end: number; kind: BodyTokenKind };

function lex(text: string, rules: Rule[]): Piece[] {
  if (!rules.length) return [{ start: 0, end: text.length, kind: 'plain' }];
  const flags = new Set(rules.flatMap(([, rule]) => [...rule.flags]).concat('g', 'm', 'u'));
  const all = new RegExp(rules.map(([, rule]) => `(${rule.source})`).join('|'), [...flags].join(''));
  const pieces: Piece[] = [];
  let at = 0;
  for (const found of text.matchAll(all)) {
    const kind = rules[found.slice(1).findIndex((group) => group !== undefined)]?.[0] ?? 'plain';
    if (found.index > at) pieces.push({ start: at, end: found.index, kind: 'plain' });
    at = found.index + found[0].length;
    pieces.push({ start: found.index, end: at, kind });
  }
  if (at < text.length) pieces.push({ start: at, end: text.length, kind: 'plain' });
  return pieces;
}

function merged(spans: Span[]): Span[] {
  const all: Span[] = [];
  for (const [start, end] of spans.filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0])) {
    const last = all.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else all.push([start, end]);
  }
  return all;
}

/** One piece of hidden text per run, so a value is covered once on each line. The indentation stays in sight. */
function push(line: BodyToken[], text: string, kind: BodyTokenKind, secret: boolean): void {
  if (!text) return;
  const last = line.at(-1);
  if (!secret) line.push({ text, kind });
  else if (last?.private) last.text += text;
  else {
    const blank = text.length - text.trimStart().length;
    if (blank) line.push({ text: text.slice(0, blank), kind: 'plain' });
    if (blank < text.length) line.push({ text: text.slice(blank), kind, private: true });
  }
}

/** The tokens of each line, without its break; together they are the line as written. */
export function tokenize(text: string, format: BodyFormat, hidden: Span[] = []): BodyToken[][] {
  const lines: BodyToken[][] = [[]];
  const spans = merged(hidden);
  let next = 0;
  for (const piece of lex(text, RULES[format])) {
    let at = piece.start;
    while (at < piece.end) {
      while (next < spans.length && (spans[next] as Span)[1] <= at) next++;
      const span = spans[next];
      const secret = span !== undefined && span[0] <= at;
      const stop = Math.min(piece.end, span ? (secret ? span[1] : span[0]) : piece.end);
      text.slice(at, stop).split('\n').forEach((part, i) => {
        if (i > 0) lines.push([]);
        push(lines.at(-1) as BodyToken[], part.replace(/\r$/, ''), piece.kind, secret);
      });
      at = stop;
    }
  }
  return lines;
}

export const namesPrivate = (text: string): boolean => (text.match(/[\p{L}\p{N}_-]+/gu) ?? []).some(isPrivateName);
