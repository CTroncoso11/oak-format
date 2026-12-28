import { isPunct } from '../../dsl/context.js';
import { tokenize, type Token } from '../../dsl/lexer.js';
import { wordEnd, type Spot } from './spot.js';
import { openAt } from './tail.js';

/** Where the caret is between the brackets of a line. */
export interface InBrackets {
  /** The place of the first bracket among the words of the line. */
  open: number;
  /** The attribute whose value is being written; without it, what is written is a name. */
  key?: string;
  /** The caret is in a list of values. */
  isList: boolean;
  /** The values that the list has already. */
  taken: readonly string[];
  /** The other attributes of the line, with the first word of their values. */
  used: ReadonlyMap<string, string>;
  prefix: string;
  from: number;
  to: number;
  /** The brackets that nobody has closed. */
  closers: string;
  /** Nothing goes after the caret but what closes the brackets. */
  isLast: boolean;
  /** The name has its colon already. */
  hasValue: boolean;
}

const depthStep = (tok: Token): number => (isPunct(tok, '[') || isPunct(tok, '{') ? 1 : isPunct(tok, ']') || isPunct(tok, '}') ? -1 : 0);

/** The words between the brackets, cut at the commas that are not inside others. */
export function itemsOf(tokens: readonly Token[]): Token[][] {
  const items: Token[][] = [[]];
  let depth = 0;
  for (const tok of tokens) {
    depth += depthStep(tok);
    if (depth < 0) break;
    if (depth === 0 && isPunct(tok, ',')) items.push([]);
    else items.at(-1)?.push(tok);
  }
  return items;
}

/** The name and the first word of the value of `key: value`, `key:value` and `flag`. */
function pairOf([first, colon, ...value]: readonly Token[]): [string, string] | undefined {
  if (!first || first.kind === 'punct') return undefined;
  if (isPunct(colon, ':')) return [first.value, value.find(({ kind }) => kind !== 'punct')?.value ?? ''];
  const at = first.kind === 'word' ? first.value.indexOf(':') : -1;
  return at > 0 ? [first.value.slice(0, at), first.value.slice(at + 1)] : [first.value, ''];
}

type Value = Pick<InBrackets, 'prefix' | 'from' | 'to'>;

/** What is written of a value: its words touch each other and the caret, as in `own:` with a name to come. */
function valueAt({ raw, col, isQuoted }: Spot, tokens: readonly Token[]): Value | undefined {
  const [first] = tokens;
  if (!first) return { prefix: '', from: col, to: wordEnd(raw, col, false) };
  if (tokens.some((tok, i) => tok.end !== (tokens[i + 1]?.start ?? col))) return undefined;
  if (isQuoted) {
    if (tokens.length > 1) return undefined;
    const close = raw.indexOf('"', col);
    return { prefix: raw.slice(first.start + 1, col), from: first.start, to: close < 0 ? wordEnd(raw, col, false) : close + 1 };
  }
  return tokens.some(({ kind }) => kind === 'str') ? undefined : { prefix: raw.slice(first.start, col), from: first.start, to: wordEnd(raw, col, false) };
}

/** Undefined where a name or a value cannot go. */
export function inBrackets(spot: Spot): InBrackets | undefined {
  const { before, raw, col, tokens } = spot;
  const opens = openAt(before);
  const [open] = opens;
  if (open === undefined) return undefined;
  const items = itemsOf(before.slice(open + 1));
  const item = items.at(-1) ?? [];
  const used = new Map(itemsOf(tokens.slice(open + 1)).flatMap((words, i) => (i === items.length - 1 ? [] : [pairOf(words)].filter((pair) => pair !== undefined))));
  const after = raw.slice(wordEnd(raw, col, false));
  const common = { open, used, closers: after.trim() === '' ? opens.map((at) => (isPunct(before[at], '{') ? '}' : ']')).reverse().join('') : '', isList: false, taken: [], isLast: /^[\s\]}]*$/.test(after), hasValue: false };
  const [name, colon, ...value] = item;
  const inner = opens.length - 1;
  if (!name || (item.length === 1 && name.kind === 'word' && name.end === col)) {
    const at = name?.value.indexOf(':') ?? -1;
    if (name && at > 0) return { ...common, key: name.value.slice(0, at), prefix: name.value.slice(at + 1), from: name.start + at + 1, to: wordEnd(raw, col, false) };
    const to = wordEnd(raw, col);
    return inner > 0 ? undefined : { ...common, prefix: name?.value ?? '', from: name?.start ?? col, to, hasValue: /^\s*:/.test(raw.slice(to)) };
  }
  if (!isPunct(colon, ':') || name.kind === 'punct') return undefined;
  if (inner === 0) {
    const written = valueAt(spot, value);
    return written && { ...common, key: name.value, ...written };
  }
  if (inner > 1 || !isPunct(value[0], '[')) return undefined;
  const parts = itemsOf(value.slice(1));
  const written = valueAt(spot, parts.at(-1) ?? []);
  const rest = tokenize(raw.slice(wordEnd(raw, col, false))).tokens;
  const later = itemsOf(rest).flat();
  const taken = [...parts.slice(0, -1).flat(), ...later].filter(({ kind }) => kind !== 'punct').map((tok) => tok.value);
  return written && { ...common, key: name.value, isList: true, taken, ...written };
}
